// Preparar el PC para jugar (solo Windows): qué hay abierto y cuánta memoria usa, y cerrarlo antes de abrir el juego.
// El trabajo con Windows lo hace procesos.cs (lo compila windows.js); aquí va lo que se decide: qué se ofrece, qué viene marcado y
// qué se recuerda. Nada sale del PC y nada se cierra sin que lo pidas en la tarjeta. Sin Electron: `node src/integrations/gameprep.js`.
const { execFile } = require("child_process");
const os = require("os");
const path = require("path");
const { ensureExe, appName } = require("./windows");

const SOURCE = path.join(__dirname, "procesos.cs");
const MIN_BG = 25 * 2 ** 20; // en segundo plano, lo que usa menos que esto no vale la pena ni mostrarlo
// Nunca se ofrecen: sin el antitrampas el juego no abre hasta reiniciar, y WebView2 es de varios programas a la vez (y vuelve solo).
const NEVER = /\\(riot vanguard|easyanticheat|easyanticheat_eos|battleye|faceit)\\|\\edgewebview\\/i;
// Lanzadores y juegos: vienen SIN marcar (vas a abrir uno). Lo que tú marques o desmarques se recuerda y manda sobre esto.
// ponytail: lista corta por carpeta; el que falte se desmarca una vez y queda recordado.
const GAMES = /\\(riot games|riot client|steam|steamapps|steamlibrary|epic games|rockstar games|ubisoft|ubisoft game launcher|battle\.net|ea desktop|electronic arts|origin|gog galaxy|roblox|xboxgames|microsoft\.gamingapp[^\\]*)\\/i;
const DOCKER = /\\docker\\/i; // al apagar Linux se cierra también: si queda abierto, se queja de que le apagaron la máquina

/** Lo que escribió procesos.exe → { vm, apps: [{ key, path, desc, mem, windows, procs, sys, locked }] } | { closed: Map clave → estado } | null */
function parse(out) {
  let o;
  try { o = JSON.parse(String(out).trim()); } catch { return null; }
  if (Array.isArray(o?.closed)) {
    return { closed: new Map(o.closed.filter((c) => typeof c?.k === "string" && ["closed", "open", "denied", "back"].includes(c.st)).map((c) => [c.k, c.st])) };
  }
  if (!Array.isArray(o?.apps)) return null;
  const num = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  return {
    vm: num(o.vm),
    apps: o.apps.filter((a) => typeof a?.k === "string" && a.k && a.k.length <= 600 && typeof a.p === "string")
      .map((a) => ({ key: a.k, path: a.p, desc: String(a.d ?? "").slice(0, 80), mem: num(a.m), windows: num(a.w), procs: num(a.n), sys: a.s === true, locked: a.l === true })),
  };
}

/**
 * Las filas de la tarjeta: primero lo que tiene ventana, luego lo de segundo plano; cada parte de más a menos memoria.
 * picks: lo que marcaste o desmarcaste antes ({ clave: bool }). → [{ key, path, name, mem, kind: "open"|"bg", locked, on }]
 */
function plan(apps, picks = {}, minBg = MIN_BG) {
  return apps
    .filter((a) => !NEVER.test(a.key) && (a.windows > 0 || (!a.sys && !a.locked && a.mem >= minBg)))
    .map((a) => {
      const kind = a.windows > 0 ? "open" : "bg";
      const preset = kind === "open" && !GAMES.test(a.key); // de fábrica: lo abierto sí (menos juegos y lanzadores), lo de segundo plano no
      return { key: a.key, path: a.path, name: appName(a.desc) || path.win32.basename(a.path).replace(/\.exe$/i, ""), mem: a.mem, kind, locked: a.locked,
        on: !a.locked && (typeof picks[a.key] === "boolean" ? picks[a.key] : preset), preset };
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
  let shown = []; // las filas de la última lista (para saber qué venía de fábrica al recordar un cambio)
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
        if (on === row.preset) delete mine.picks[key]; else mine.picks[key] = on;
        const keys = Object.keys(mine.picks);
        for (const old of keys.slice(0, Math.max(0, keys.length - 200))) delete mine.picks[old]; // que no crezca para siempre
      }
      save(mine);
    },
    /**
     * Cierra lo pedido: { keys: [clave], wsl: bool, force: bool }. Solo lo que esté en una lista recién leída (no lo que la tarjeta
     * vio hace un rato). → { freed, results: [{ key, name, state }], wsl: "ok"|"error"|null, ram, rows, wsl… } | { error }
     */
    async close(req) {
      if (platform !== "win32") return null;
      if (busy) return { error: "busy" };
      busy = true;
      try {
        const d = await read();
        const offered = new Map(plan(d.apps, {}, 0).filter((r) => !r.locked).map((r) => [r.key, r]));
        const keys = new Set((Array.isArray(req?.keys) ? req.keys : []).map(String).filter((k) => offered.has(k)));
        const doWsl = req?.wsl === true && d.vm > 0;
        if (doWsl) for (const r of offered.values()) if (DOCKER.test(r.key)) keys.add(r.key);
        const before = freemem();
        let closed = new Map();
        if (keys.size) closed = parse(await run(["close", req?.force === true ? "force" : "soft"], [...keys].join("\n") + "\n"))?.closed ?? null;
        if (!closed) throw new Error("cierre");
        let wsl = null;
        if (doWsl) wsl = await shutdownWsl().then(() => "ok", () => "error");
        await new Promise((r) => setTimeout(r, settle)); // la memoria tarda un momento en aparecer libre
        const results = [...keys].map((k) => ({ key: k, name: offered.get(k).name, state: closed.get(k) ?? "closed" }));
        log(`preparar para jugar: ${keys.size} pedidos, ${results.filter((r) => r.state === "closed").length} cerrados${doWsl ? `, Linux ${wsl}` : ""}`); // sin nombres
        return { ...(await list()), freed: Math.max(0, freemem() - before), results, wslDone: wsl };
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
  const a = (k, m, w = 0, more = {}) => ({ k, p: k.toUpperCase(), d: "", m: m * MB, w, n: 1, s: false, l: false, ...more });
  const raw = JSON.stringify({ vm: 3000 * MB, apps: [
    a("c:\\apps\\brave\\brave.exe", 2000, 2, { d: "Brave Browser" }), a("c:\\riot games\\riot client\\riotclientux.exe", 300, 1), a("c:\\apps\\disc\\discord.exe", 400),
    a("c:\\apps\\tiny\\tiny.exe", 5), a("c:\\program files\\riot vanguard\\vgtray.exe", 60), a("c:\\windows\\explorer.exe", 90, 2, { s: true }),
    a("c:\\apps\\admin\\taskmgr2.exe", 80, 1, { l: true }), a("c:\\program files\\docker\\docker\\resources\\com.docker.backend.exe", 500),
    a("c:\\program files (x86)\\microsoft\\edgewebview\\application\\1\\msedgewebview2.exe", 90), { k: 7 }, a("c:\\apps\\steam\\steamapps\\common\\juego\\juego.exe", 900, 1)] });
  const d = parse(raw);
  assert.strictEqual(d.apps.length, 10); // la entrada rara se descarta
  assert.strictEqual(parse("basura"), null);
  assert.strictEqual(parse('{"closed":[{"k":"x","st":"open"},{"k":"y","st":"raro"}]}').closed.size, 1);
  let rows = plan(d.apps);
  // Con ventana primero (de más a menos memoria), luego lo de segundo plano; ni el antitrampas ni WebView2 ni lo diminuto
  assert.deepStrictEqual(rows.map((r) => [path.win32.basename(r.key), r.kind, r.on]), [["brave.exe", "open", true], ["juego.exe", "open", false], ["riotclientux.exe", "open", false],
    ["explorer.exe", "open", true], ["taskmgr2.exe", "open", false], ["com.docker.backend.exe", "bg", false], ["discord.exe", "bg", false]]);
  assert.strictEqual(rows[0].name, "Brave Browser"); assert.strictEqual(rows[2].name, "RIOTCLIENTUX"); assert.strictEqual(rows[4].locked, true);
  // Lo que marcaste manda sobre lo de fábrica (menos en lo que no se deja cerrar)
  rows = plan(d.apps, { "c:\\apps\\brave\\brave.exe": false, "c:\\apps\\disc\\discord.exe": true, "c:\\apps\\admin\\taskmgr2.exe": true });
  assert.deepStrictEqual([rows[0].on, rows[6].on, rows[4].on], [false, true, false]);

  // El módulo, con un procesos.exe de mentira
  const calls = []; let store = null, free = 4000 * MB, wslCalls = 0, now = raw;
  const fake = (over = {}) => createGamePrep({ binDir: "X:\\bin", platform: "win32", load: () => store, save: (s) => { store = JSON.parse(JSON.stringify(s)); }, iconOf: async (f) => "icono:" + f.length,
    settle: 0, freemem: () => free, totalmem: () => 16000 * MB, shutdownWsl: async () => { wslCalls++; },
    run: async (args, input) => { calls.push([args, input]); if (args[0] === "list") return now; free += 2500 * MB; return JSON.stringify({ closed: input.trim().split("\n").map((k) => ({ k, st: k.includes("brave") ? "open" : "closed" })) }); }, ...over });
  const g = fake();
  let l = await g.list();
  assert.deepStrictEqual([l.rows.length, l.rows[0].icon, l.rows[0].on, l.wsl, "path" in l.rows[0], l.battery], [7, "icono:" + "c:\\apps\\brave\\brave.exe".length, true, { mem: 3000 * MB, on: false }, false, false]);
  assert.strictEqual((await fake({ onBattery: () => true }).list()).battery, true);
  // Recordar: solo lo que cambia frente a lo de fábrica; volver a lo de fábrica lo olvida; lo que no está en la lista, nada
  g.pick("c:\\apps\\brave\\brave.exe", false); g.pick("c:\\apps\\disc\\discord.exe", true); g.pick("c:\\no\\existe.exe", true); g.pick("wsl", true); g.pick("c:\\apps\\admin\\taskmgr2.exe", true);
  assert.deepStrictEqual(store, { picks: { "c:\\apps\\brave\\brave.exe": false, "c:\\apps\\disc\\discord.exe": true }, wsl: true });
  g.pick("c:\\apps\\brave\\brave.exe", true);
  assert.deepStrictEqual(Object.keys(store.picks), ["c:\\apps\\disc\\discord.exe"]);
  l = await g.list();
  assert.deepStrictEqual([l.rows[0].on, l.rows.find((r) => r.key.includes("discord")).on, l.wsl.on], [true, true, true]);
  // Cerrar: solo lo que está en una lista recién leída y se deja; con Linux se va también Docker; se dice cuánto se liberó
  calls.length = 0;
  let r = await g.close({ keys: ["c:\\apps\\brave\\brave.exe", "c:\\apps\\tiny\\tiny.exe", "c:\\apps\\admin\\taskmgr2.exe", "c:\\program files\\riot vanguard\\vgtray.exe", "c:\\windows\\system32\\lsass.exe", 9], wsl: true });
  const sent = calls.find((c) => c[0][0] === "close");
  assert.deepStrictEqual(sent[0], ["close", "soft"]);
  assert.deepStrictEqual(sent[1].trim().split("\n"), ["c:\\apps\\brave\\brave.exe", "c:\\apps\\tiny\\tiny.exe", "c:\\program files\\docker\\docker\\resources\\com.docker.backend.exe"]);
  assert.deepStrictEqual(r.results.map((x) => [x.name, x.state]), [["Brave Browser", "open"], ["TINY", "closed"], ["COM.DOCKER.BACKEND", "closed"]]);
  assert.deepStrictEqual([r.freed, r.wslDone, wslCalls, r.rows.length], [2500 * MB, "ok", 1, 7]);
  // «Forzar» pasa tal cual; sin nada que cerrar no se llama al programa; sin la máquina de Linux no se apaga nada
  calls.length = 0; now = JSON.stringify({ vm: 0, apps: JSON.parse(raw).apps });
  r = await g.close({ keys: ["c:\\apps\\brave\\brave.exe"], force: true, wsl: true });
  assert.deepStrictEqual([calls.find((c) => c[0][0] === "close")[0][1], r.wslDone, wslCalls, r.wsl], ["force", null, 1, null]);
  calls.length = 0;
  r = await g.close({ keys: [] });
  assert.deepStrictEqual([calls.some((c) => c[0][0] === "close"), r.results, r.freed], [false, [], 0]);
  // Dos a la vez no; y si el programa falla, se dice (y no queda trabado)
  const slow = fake({ run: async (args) => { if (args[0] === "list") return raw; await new Promise((res) => setTimeout(res, 30)); return '{"closed":[]}'; } });
  const first = slow.close({ keys: ["c:\\apps\\brave\\brave.exe"] });
  await new Promise((res) => setTimeout(res, 5));
  assert.deepStrictEqual(await slow.close({ keys: [] }), { error: "busy" });
  await first;
  assert.strictEqual(slow.busy(), false);
  const broken = fake({ run: async (args) => (args[0] === "list" ? raw : "basura") });
  await assert.rejects(broken.close({ keys: ["c:\\apps\\brave\\brave.exe"] }));
  assert.strictEqual(broken.busy(), false);
  assert.strictEqual(await fake({ platform: "linux" }).list(), null);
  assert.strictEqual(await fake({ platform: "darwin" }).close({ keys: ["x"] }), null);
  // Las listas de fábrica: lanzadores y juegos sin marcar; el antitrampas ni se ofrece
  for (const p of ["c:\\riot games\\league of legends\\leagueclient.exe", "d:\\steamlibrary\\steamapps\\common\\x\\x.exe", "c:\\program files\\epic games\\launcher\\portal\\binaries\\win64\\epicgameslauncher.exe",
    "c:\\program files\\windowsapps\\microsoft.gamingapp_2512.1001.21.0_x64__8wekyb3d8bbwe\\xboxpcapp.exe", "c:\\program files (x86)\\steam\\steam.exe"]) assert.ok(GAMES.test(p), p);
  for (const p of ["c:\\program files\\bravesoftware\\brave-browser\\application\\brave.exe", "c:\\users\\x\\appdata\\local\\programs\\local\\local.exe", "c:\\program files\\steamy\\app.exe"]) assert.ok(!GAMES.test(p), p);
  assert.ok(NEVER.test("c:\\program files\\riot vanguard\\vgtray.exe") && !NEVER.test("c:\\riot games\\riot client\\riotclientservices.exe"));
  if (process.platform !== "win32") return console.log("gameprep.js ok (sin Windows: solo lo básico)");
  // De verdad: compila procesos.cs y lee los programas abiertos. No cierra nada.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "nimbo-procesos-"));
  const real = await createGamePrep({ binDir: bin }).list();
  assert.ok(real.rows.length > 0 && real.rows.every((x) => x.key && x.name && x.mem >= 0) && real.ram.total > real.ram.free);
  try { fs.rmSync(bin, { recursive: true, force: true }); } catch {}
  console.log(`gameprep.js ok (compilado; ${real.rows.filter((x) => x.kind === "open").length} programas con ventana y ${real.rows.filter((x) => x.kind === "bg").length} en segundo plano)`);
})().catch((e) => { console.error(e); process.exit(1); });
