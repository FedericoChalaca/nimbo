// Preparar el PC para jugar (solo Windows): qué hay abierto y cuánta memoria usa, y cerrarlo antes de abrir el juego.
// El trabajo con Windows lo hace procesos.cs (lo compila windows.js); aquí va lo que se decide: qué se ofrece, qué viene marcado y
// qué se recuerda. Nada sale del PC y nada se cierra sin que lo pidas en la tarjeta. Sin Electron: `node src/integrations/gameprep.js`.
const { execFile } = require("child_process");
const os = require("os");
const path = require("path");
const { ensureExe, appName } = require("./windows");

const SOURCE = path.join(__dirname, "procesos.cs");
const MIN_BG = 25 * 2 ** 20; // en segundo plano, lo que usa menos que esto no vale la pena ni mostrarlo
// Nunca se ofrecen: sin el antitrampas el juego no abre hasta reiniciar (las mismas carpetas que procesos.cs nunca termina), y
// WebView2 es de varios programas a la vez (y vuelve solo).
const NEVER = /\\riot vanguard\\|\\easyanticheat|\\battleye\\|\\faceit|\\edgewebview\\/i;
// Lanzadores y juegos: vienen SIN marcar (vas a abrir uno). Lo que tú marques o desmarques se recuerda y manda sobre esto.
// ponytail: lista corta por carpeta (más cualquier carpeta «Games» o «Juegos»); a eso se suma que lo que ocupa la pantalla entera
// tampoco viene marcado. El que falte se desmarca una vez y queda recordado.
const GAMES = /\\(riot games|riot client|steam|steamapps|steamlibrary|epic games|rockstar games|ubisoft|ubisoft game launcher|battle\.net|ea desktop|ea games|electronic arts|origin|origin games|gog galaxy|gog games|roblox|xboxgames|games|juegos|microsoft\.gamingapp[^\\]*)\\/i;
const DOCKER = /\\docker\\docker\\/i; // Docker Desktop: al apagar Linux se cierra también (si queda abierto, se queja de que le apagaron la máquina)
const STATES = ["closed", "open", "hidden", "denied", "back"];

/**
 * Lo que escribió procesos.exe → { vm, apps: [{ key, path, desc, mem, windows, ui, full, procs, sys, locked }] }
 * | { closed: Map clave → { st, ids } } (ids: los procesos que quedaron vivos, tal cual, para pedir después que se terminen ESOS) | null
 */
function parse(out) {
  let o;
  try { o = JSON.parse(String(out).trim()); } catch { return null; }
  if (Array.isArray(o?.closed)) {
    return { closed: new Map(o.closed.filter((c) => typeof c?.k === "string" && STATES.includes(c.st))
      .map((c) => [c.k, { st: c.st, ids: typeof c.ids === "string" && /^\d{1,10}:\d{1,20}(,\d{1,10}:\d{1,20}){0,63}$/.test(c.ids) ? c.ids : "" }])) };
  }
  if (!Array.isArray(o?.apps)) return null;
  const num = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  return {
    vm: num(o.vm),
    apps: o.apps.filter((a) => typeof a?.k === "string" && a.k && a.k.length <= 600 && typeof a.p === "string")
      .map((a) => ({ key: a.k, path: a.p, desc: String(a.d ?? "").slice(0, 80), mem: num(a.m), windows: num(a.w), ui: num(a.u), full: a.f === true, procs: num(a.n), sys: a.s === true, locked: a.l === true })),
  };
}

/**
 * Las filas de la tarjeta: primero lo que tiene algo a la vista, luego lo de segundo plano; cada parte de más a menos memoria.
 * picks: lo que marcaste o desmarcaste antes ({ clave: bool }). → [{ key, path, name, mem, kind: "open"|"bg", locked, on }]
 * «open» = tiene una ventana (o solo un aviso, un «¿guardar?»): se le pide cerrar y nunca se le termina. «bg» = nada a la vista: se
 * termina sin preguntar, y por eso NUNCA viene marcado, ni de fábrica ni por recordado: eso lo decides cada vez.
 */
function plan(apps, picks = {}, minBg = MIN_BG) {
  return apps
    .filter((a) => !NEVER.test(a.key) && (a.windows > 0 || (!a.sys && !a.locked && a.mem >= minBg)))
    .map((a) => {
      const kind = a.windows > 0 || a.ui > 0 ? "open" : "bg";
      // De fábrica: lo que tiene ventana sí, menos juegos y lanzadores y lo que ocupa la pantalla entera (seguramente es el juego)
      const preset = a.windows > 0 && !GAMES.test(a.key) && !a.full;
      return { key: a.key, path: a.path, name: appName(a.desc) || path.win32.basename(a.path).replace(/\.exe$/i, ""), mem: a.mem, kind, locked: a.locked,
        on: !a.locked && kind === "open" && (typeof picks[a.key] === "boolean" ? picks[a.key] : preset), preset };
    })
    .sort((a, b) => (a.kind === b.kind ? b.mem - a.mem : a.kind === "open" ? -1 : 1));
}

/**
 * @param binDir  dónde guardar el .exe compilado
 * @param load    () => lo recordado ({ picks, wsl }) · save (eso mismo)
 * @param iconOf  (ruta) => data: URL del ícono
 * @param run     (args, entrada) => lo que escribe procesos.exe (para las pruebas)
 * @param shutdownWsl () => apaga la máquina de Linux
 * @param onBattery () => true si el portátil está sin cargador (para avisarlo: así el juego va más lento)
 */
function createGamePrep({ binDir, ownPid = process.pid, load = () => null, save = () => {}, iconOf = async () => "", log = () => {},
  run, shutdownWsl, onBattery = () => false, freemem = os.freemem, totalmem = os.totalmem, settle = 1500, platform = process.platform }) {
  run ??= (args, input = "") => new Promise((resolve, reject) => {
    let exe;
    try { exe = ensureExe(binDir, SOURCE, "procesos"); } catch (e) { return reject(e); }
    const child = execFile(exe, [args[0], String(ownPid), binDir, ...args.slice(1)], { windowsHide: true, timeout: 40_000, maxBuffer: 4 << 20, encoding: "utf8" },
      (err, out) => (err ? reject(err) : resolve(out)));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
  shutdownWsl ??= () => new Promise((resolve, reject) => {
    execFile(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "wsl.exe"), ["--shutdown"], { windowsHide: true, timeout: 60_000 }, (err) => (err ? reject(err) : resolve()));
  });
  let busy = false;
  let shown = []; // las filas de la última lista: lo único que se puede pedir cerrar, y qué venía de fábrica al recordar un cambio
  // Lo que el último cierre dejó abierto o escondido, con sus procesos: lo único que «Forzar» puede terminar. Vive aquí, no en la tarjeta.
  const pending = new Map(); // clave → { name, ids }
  const saved = () => { const s = load(); return { picks: s?.picks && typeof s.picks === "object" ? s.picks : {}, wsl: s?.wsl === true }; };

  async function read() {
    const d = parse(await run(["list"]));
    if (!d?.apps) throw new Error("lista");
    return d;
  }
  async function list() {
    if (platform !== "win32") return null;
    const d = await read(), mine = saved();
    shown = plan(d.apps, mine.picks);
    const rows = await Promise.all(shown.map(async ({ preset, path: file, ...r }) => ({ ...r, icon: await Promise.resolve(iconOf(file)).catch(() => "") })));
    return { ram: { free: freemem(), total: totalmem() }, rows, wsl: d.vm > 0 ? { mem: d.vm, on: mine.wsl } : null, battery: onBattery() === true };
  }

  return {
    list,
    busy: () => busy,
    /** Recuerda lo que marcaste o desmarcaste (solo lo que cambia frente a lo de fábrica). key "wsl" = apagar Linux. */
    pick(key, on) {
      if (typeof on !== "boolean") return;
      const mine = saved();
      if (key === "wsl") mine.wsl = on;
      else {
        const row = shown.find((r) => r.key === key);
        if (!row || row.locked) return;
        // Lo de segundo plano no se recuerda (se termina sin preguntar: una marca vieja no debe cerrar nada mañana)
        if (row.kind === "bg" || on === row.preset) delete mine.picks[key]; else mine.picks[key] = on;
        const keys = Object.keys(mine.picks);
        for (const old of keys.slice(0, Math.max(0, keys.length - 200))) delete mine.picks[old]; // que no crezca para siempre
      }
      save(mine);
    },
    /**
     * Cierra lo pedido: { keys: [clave], wsl: bool, force: bool }. Solo lo que se te mostró en la última lista y sigue ahí: a lo que
     * viste como abierto se le pide (procesos.exe nunca lo termina), lo de segundo plano se termina. Con `force`, solo lo que el cierre
     * anterior dejó abierto o escondido, y solo ESOS procesos.
     * → { freed, results: [{ key, name, state }], wslDone: "ok"|"error"|null, failed, ram, rows, wsl… } | { error }
     */
    async close(req) {
      if (platform !== "win32") return null;
      if (busy) return { error: "busy" };
      busy = true;
      try {
        const d = await read();
        const fresh = new Map(plan(d.apps, {}, 0).filter((r) => !r.locked).map((r) => [r.key, r]));
        const asked = [...new Set((Array.isArray(req?.keys) ? req.keys : []).map(String))];
        const force = req?.force === true;
        const lines = new Map(); // clave → { verb, ids, name }
        for (const k of asked) {
          if (force) { const p = pending.get(k); if (p) lines.set(k, { verb: "kill", ids: p.ids, name: p.name }); continue; }
          const row = shown.find((r) => r.key === k);
          if (row && !row.locked && fresh.has(k)) lines.set(k, { verb: row.kind === "open" ? "ask" : "end", ids: "", name: row.name });
        }
        const doWsl = !force && req?.wsl === true && d.vm > 0;
        if (doWsl) for (const r of fresh.values()) if (DOCKER.test(r.key)) lines.set(r.key, { verb: "kill", ids: "", name: r.name });
        const before = freemem();
        let closed = new Map(), failed = false;
        if (lines.size) {
          // Si el programa falla a medias, puede que algunos ya se hayan cerrado: se dice, y se vuelve a mirar qué quedó
          closed = await run(["close"], [...lines].map(([k, l]) => [l.verb, k, ...(l.ids ? [l.ids] : [])].join("\t")).join("\n") + "\n")
            .then((out) => parse(out)?.closed ?? null, (e) => { log("preparar para jugar: " + e.message); return null; });
          if (!closed) { failed = true; closed = new Map(); }
        }
        let wsl = null;
        if (doWsl && !failed) wsl = await shutdownWsl().then(() => "ok", () => "error");
        await new Promise((r) => setTimeout(r, settle)); // la memoria tarda un momento en aparecer libre
        // Lo que el programa no nombró no se da por cerrado
        const results = failed ? [] : [...lines].map(([k, l]) => ({ key: k, name: l.name, state: closed.get(k)?.st ?? "open" }));
        if (!failed) {
          if (!force) pending.clear();
          for (const r of results) {
            if (r.state === "open" || r.state === "hidden") pending.set(r.key, { name: r.name, ids: closed.get(r.key)?.ids ?? "" }); else pending.delete(r.key);
          }
        }
        log(`preparar para jugar: ${lines.size} pedidos, ${results.filter((r) => r.state === "closed").length} cerrados${failed ? ", falló" : ""}${doWsl ? `, Linux ${wsl}` : ""}`); // sin nombres
        return { ...(await list()), freed: Math.max(0, freemem() - before), results, wslDone: wsl, failed };
      } finally { busy = false; }
    },
  };
}

module.exports = { createGamePrep, parse, plan, NEVER, GAMES, MIN_BG };

// Autoprueba: node src/integrations/gameprep.js  (en Windows también compila el programa y lee los programas de verdad; no cierra nada)
if (require.main === module) (async () => {
  const assert = require("assert");
  const fs = require("fs");
  const MB = 2 ** 20;
  const a = (k, m, w = 0, more = {}) => ({ k, p: k.toUpperCase(), d: "", m: m * MB, w, u: 0, f: false, n: 1, s: false, l: false, ...more });
  const BRAVE = "c:\\apps\\brave\\brave.exe", SPOT = "c:\\apps\\spot\\spotify.exe", DISC = "c:\\apps\\disc\\discord.exe", JUEGO = "c:\\apps\\steam\\steamapps\\common\\juego\\juego.exe",
    ADMIN = "c:\\apps\\admin\\taskmgr2.exe", DOCK = "c:\\program files\\docker\\docker\\resources\\com.docker.backend.exe", TINY = "c:\\apps\\tiny\\tiny.exe";
  const raw = JSON.stringify({ vm: 3000 * MB, apps: [
    a(BRAVE, 2000, 2, { d: "Brave Browser" }), a("c:\\riot games\\riot client\\riotclientux.exe", 300, 1), a(DISC, 400), a(SPOT, 350, 1),
    a(TINY, 5), a("c:\\program files\\riot vanguard\\vgtray.exe", 60), a("c:\\windows\\explorer.exe", 90, 2, { s: true }),
    a(ADMIN, 80, 1, { l: true }), a(DOCK, 500), a("c:\\users\\x\\docker\\proyecto\\herramienta.exe", 100),
    a("c:\\program files (x86)\\microsoft\\edgewebview\\application\\1\\msedgewebview2.exe", 90), { k: 7 }, a(JUEGO, 900, 1),
    a("c:\\apps\\otrojuego\\otro.exe", 700, 1, { f: true }), a("c:\\apps\\aviso\\aviso.exe", 40, 0, { u: 1 })] });
  const d = parse(raw);
  assert.strictEqual(d.apps.length, 14); // la entrada rara se descarta
  assert.strictEqual(parse("basura"), null);
  const pc = parse('{"closed":[{"k":"x","st":"open","ids":"1:2,3:4"},{"k":"y","st":"raro"},{"k":"z","st":"hidden","ids":"1:2;calc"},{"k":"w","st":"closed"}]}').closed;
  assert.deepStrictEqual([...pc], [["x", { st: "open", ids: "1:2,3:4" }], ["z", { st: "hidden", ids: "" }], ["w", { st: "closed", ids: "" }]]);
  let rows = plan(d.apps);
  // Con algo a la vista primero (de más a menos memoria), luego lo de segundo plano; ni el antitrampas ni WebView2 ni lo diminuto.
  // Marcado de fábrica: lo que tiene ventana, menos juegos, lanzadores y lo que ocupa la pantalla; lo que solo muestra un aviso, no.
  assert.deepStrictEqual(rows.map((r) => [path.win32.basename(r.key), r.kind, r.on]), [["brave.exe", "open", true], ["juego.exe", "open", false], ["otro.exe", "open", false],
    ["spotify.exe", "open", true], ["riotclientux.exe", "open", false], ["explorer.exe", "open", true], ["taskmgr2.exe", "open", false], ["aviso.exe", "open", false],
    ["com.docker.backend.exe", "bg", false], ["discord.exe", "bg", false], ["herramienta.exe", "bg", false]]);
  assert.strictEqual(rows[0].name, "Brave Browser"); assert.strictEqual(rows[4].name, "RIOTCLIENTUX"); assert.strictEqual(rows[6].locked, true);
  // Lo que marcaste manda sobre lo de fábrica… menos en lo que no se deja cerrar y en lo de segundo plano (nunca viene marcado)
  rows = plan(d.apps, { [BRAVE]: false, [JUEGO]: true, [DISC]: true, [ADMIN]: true });
  assert.deepStrictEqual([rows[0].on, rows[1].on, rows[9].on, rows[6].on], [false, true, false, false]);

  // El módulo, con un procesos.exe de mentira: Brave pregunta algo, Spotify se esconde junto al reloj y lo demás cierra
  const calls = []; let store = null, free = 4000 * MB, wslCalls = 0, now = raw;
  const answer = (input) => JSON.stringify({ closed: input.trim().split("\n").map((line) => {
    const [verb, k] = line.split("\t");
    const st = verb === "kill" ? "closed" : k === BRAVE ? "open" : k === SPOT ? "hidden" : "closed";
    return { k, st, ...(st === "closed" ? {} : { ids: k === BRAVE ? "111:222" : "333:444,555:666" }) };
  }) });
  const fake = (over = {}) => createGamePrep({ binDir: "X:\\bin", platform: "win32", load: () => store, save: (s) => { store = JSON.parse(JSON.stringify(s)); }, iconOf: async (f) => "icono:" + f.length,
    settle: 0, freemem: () => free, totalmem: () => 16000 * MB, shutdownWsl: async () => { wslCalls++; },
    run: async (args, input) => { calls.push([args, input]); if (args[0] === "list") return now; free += 2500 * MB; return answer(input); }, ...over });
  const sent = () => { const c = calls.find((x) => x[0][0] === "close"); return c ? c[1].trim().split("\n") : null; };
  const g = fake();
  let l = await g.list();
  assert.deepStrictEqual([l.rows.length, l.rows[0].icon, l.rows[0].on, l.wsl, "path" in l.rows[0], l.battery], [11, "icono:" + BRAVE.length, true, { mem: 3000 * MB, on: false }, false, false]);
  assert.strictEqual((await fake({ onBattery: () => true }).list()).battery, true);
  // Recordar: solo lo que cambia frente a lo de fábrica; volver a lo de fábrica lo olvida; lo que no está en la lista, nada; y lo de
  // segundo plano no se recuerda (una marca vieja suya se borra)
  store = { picks: { [DISC]: true } };
  assert.strictEqual((await g.list()).rows.find((r) => r.key === DISC).on, false);
  g.pick(BRAVE, false); g.pick(DISC, true); g.pick("c:\\no\\existe.exe", true); g.pick("wsl", true); g.pick(ADMIN, true); g.pick(JUEGO, true);
  assert.deepStrictEqual(store, { picks: { [BRAVE]: false, [JUEGO]: true }, wsl: true });
  g.pick(BRAVE, true);
  assert.deepStrictEqual(Object.keys(store.picks), [JUEGO]);
  l = await g.list();
  assert.deepStrictEqual([l.rows[0].on, l.rows.find((r) => r.key === JUEGO).on, l.wsl.on], [true, true, true]);
  // Cerrar: solo lo que se mostró y se deja; a lo abierto se le pide (ask), lo de segundo plano se termina (end); con Linux se va
  // también Docker Desktop (y no «cualquier cosa en una carpeta docker»); se dice cuánto se liberó y cómo quedó cada uno
  calls.length = 0;
  let r = await g.close({ keys: [BRAVE, SPOT, DISC, BRAVE, TINY, ADMIN, "c:\\program files\\riot vanguard\\vgtray.exe", "c:\\windows\\system32\\lsass.exe", 9], wsl: true });
  assert.deepStrictEqual(calls.find((c) => c[0][0] === "close")[0], ["close"]);
  assert.deepStrictEqual(sent(), [`ask\t${BRAVE}`, `ask\t${SPOT}`, `end\t${DISC}`, `kill\t${DOCK}`]);
  assert.deepStrictEqual(r.results.map((x) => [x.name, x.state]), [["Brave Browser", "open"], ["SPOTIFY", "hidden"], ["DISCORD", "closed"], ["COM.DOCKER.BACKEND", "closed"]]);
  assert.deepStrictEqual([r.freed, r.wslDone, wslCalls, r.rows.length, r.failed], [2500 * MB, "ok", 1, 11, false]);
  // «Forzar»: solo lo que ese cierre dejó abierto o escondido, con SUS procesos; nunca apaga Linux; y una vez cerrado ya no se puede repetir
  calls.length = 0;
  r = await g.close({ keys: [BRAVE, SPOT, DISC, "c:\\no\\pendiente.exe"], force: true, wsl: true });
  assert.deepStrictEqual(sent(), [`kill\t${BRAVE}\t111:222`, `kill\t${SPOT}\t333:444,555:666`]);
  assert.deepStrictEqual([r.results.map((x) => x.state), r.wslDone, wslCalls], [["closed", "closed"], null, 1]);
  calls.length = 0;
  r = await g.close({ keys: [BRAVE], force: true });
  assert.deepStrictEqual([sent(), r.results], [null, []]);
  // Sin nada que cerrar no se llama al programa; sin la máquina de Linux no se apaga nada
  calls.length = 0;
  r = await g.close({ keys: [] });
  assert.deepStrictEqual([sent(), r.results, r.freed], [null, [], 0]);
  now = JSON.stringify({ vm: 0, apps: JSON.parse(raw).apps });
  r = await g.close({ keys: [DISC], wsl: true });
  assert.deepStrictEqual([sent(), r.wslDone, wslCalls, r.wsl], [[`end\t${DISC}`], null, 1, null]);
  now = raw;
  // Lo que el programa no nombra no se da por cerrado
  const mute = fake({ run: async (args) => (args[0] === "list" ? raw : '{"closed":[]}') });
  await mute.list();
  assert.deepStrictEqual((await mute.close({ keys: [BRAVE] })).results.map((x) => x.state), ["open"]);
  // Dos a la vez no; y si el programa falla a medias, se dice, no se apaga Linux y no queda trabado
  const slow = fake({ run: async (args) => { if (args[0] === "list") return raw; await new Promise((res) => setTimeout(res, 30)); return '{"closed":[]}'; } });
  await slow.list();
  const first = slow.close({ keys: [BRAVE] });
  await new Promise((res) => setTimeout(res, 5));
  assert.deepStrictEqual(await slow.close({ keys: [] }), { error: "busy" });
  await first;
  assert.strictEqual(slow.busy(), false);
  for (const bad of [async () => "basura", async () => { throw new Error("se cayó"); }]) {
    const broken = fake({ run: async (args, input) => (args[0] === "list" ? raw : bad(input)) });
    await broken.list();
    r = await broken.close({ keys: [BRAVE], wsl: true });
    assert.deepStrictEqual([r.failed, r.results, r.wslDone, wslCalls, r.rows.length, broken.busy()], [true, [], null, 1, 11, false]);
  }
  const blind = fake({ run: async () => "basura" }); // ni siquiera se puede mirar: eso sí es un error
  await assert.rejects(blind.close({ keys: [BRAVE] }));
  assert.strictEqual(blind.busy(), false);
  assert.strictEqual(await fake({ platform: "linux" }).list(), null);
  assert.strictEqual(await fake({ platform: "darwin" }).close({ keys: ["x"] }), null);
  // Las listas de fábrica: lanzadores y juegos sin marcar; el antitrampas ni se ofrece
  for (const p of ["c:\\riot games\\league of legends\\leagueclient.exe", "d:\\steamlibrary\\steamapps\\common\\x\\x.exe", "c:\\program files\\epic games\\launcher\\portal\\binaries\\win64\\epicgameslauncher.exe",
    "c:\\program files\\windowsapps\\microsoft.gamingapp_2512.1001.21.0_x64__8wekyb3d8bbwe\\xboxpcapp.exe", "c:\\program files (x86)\\steam\\steam.exe", "d:\\games\\algo\\algo.exe",
    "c:\\program files\\ea games\\x\\x.exe", "e:\\juegos\\y\\y.exe"]) assert.ok(GAMES.test(p), p);
  for (const p of ["c:\\program files\\bravesoftware\\brave-browser\\application\\brave.exe", "c:\\users\\x\\appdata\\local\\programs\\local\\local.exe", "c:\\program files\\steamy\\app.exe",
    "c:\\program files\\gamesense\\app.exe"]) assert.ok(!GAMES.test(p), p);
  for (const p of ["c:\\program files\\riot vanguard\\vgtray.exe", "c:\\program files\\faceit ac\\faceitclient.exe", "c:\\program files (x86)\\easyanticheat_eos\\easyanticheat_eos.exe"]) assert.ok(NEVER.test(p), p);
  assert.ok(!NEVER.test("c:\\riot games\\riot client\\riotclientservices.exe"));
  if (process.platform !== "win32") return console.log("gameprep.js ok (sin Windows: solo lo básico)");
  // De verdad: compila procesos.cs y lee los programas abiertos. No cierra nada.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "nimbo-procesos-"));
  const real = await createGamePrep({ binDir: bin }).list();
  assert.ok(real.rows.length > 0 && real.rows.every((x) => x.key && x.name && x.mem >= 0) && real.ram.total > real.ram.free);
  assert.ok(real.rows.every((x) => x.kind === "open" || x.on === false), "lo de segundo plano nunca viene marcado");
  try { fs.rmSync(bin, { recursive: true, force: true }); } catch {}
  console.log(`gameprep.js ok (compilado; ${real.rows.filter((x) => x.kind === "open").length} programas con algo a la vista y ${real.rows.filter((x) => x.kind === "bg").length} en segundo plano)`);
})().catch((e) => { console.error(e); process.exit(1); });
