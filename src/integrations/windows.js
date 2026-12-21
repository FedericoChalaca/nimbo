// Nimbo como barra de tareas (solo Windows): las ventanas abiertas en la isla, cambiar entre ellas y la barra de Windows en
// auto-ocultar. El trabajo con Windows lo hace ventanas.cs, que se compila una vez con el csc.exe que trae Windows (sin instalar nada)
// en la carpeta de datos de Nimbo; un programa de ~10 KB gasta mucho menos que otro PowerShell abierto.
// Sin Electron, para poder probarlo: `node src/integrations/windows.js`.
const { spawn, execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const SOURCE = path.join(__dirname, "ventanas.cs");
const CSC = path.join(process.env.SystemRoot ?? "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");

/** Compila ventanas.cs si hace falta (el nombre lleva el hash del código: una versión nueva se recompila sola). → ruta del .exe */
// También compila otros ayudantes (volumen.cs): source y prefix cambian; el nombre lleva el hash del código, así un cambio recompila.
function ensureExe(binDir, source = SOURCE, prefix = "ventanas") {
  const src = fs.readFileSync(source);
  const exe = path.join(binDir, `${prefix}-${crypto.createHash("sha1").update(src).digest("hex").slice(0, 10)}.exe`);
  if (fs.existsSync(exe)) return exe;
  if (!fs.existsSync(CSC)) throw new Error("csc");
  fs.mkdirSync(binDir, { recursive: true });
  execFileSync(CSC, ["-nologo", "-optimize", `-out:${exe}`, source], { windowsHide: true, timeout: 60_000 });
  // Las versiones viejas se borran; si una sigue abierta (otro Nimbo), Windows no deja: queda para la próxima vez.
  for (const old of fs.readdirSync(binDir)) if (old.startsWith(prefix + "-") && old.endsWith(".exe") && path.join(binDir, old) !== exe) try { fs.rmSync(path.join(binDir, old), { force: true }); } catch {}
  return exe;
}

// Identificador de una app de la Tienda (Paquete_editor!App): lo único que se le pasa a shell:AppsFolder para abrirla.
const AUMID = /^[\w.-]{1,200}![\w.-]{1,100}$/;

/** Una línea del programa → { windows: [...] } | { autohide: 0|1 } | null. Las ventanas se validan: el resto de Nimbo confía en esto. */
function parseLine(line) {
  let o;
  try { o = JSON.parse(String(line).trim()); } catch { return null; }
  if (Array.isArray(o?.windows)) {
    return { windows: o.windows.filter((w) => /^\d{1,20}$/.test(w?.h)).map((w) => ({ h: w.h, title: String(w.t ?? "").slice(0, 200), path: String(w.p ?? ""), desc: String(w.d ?? "").slice(0, 80), min: w.m === true, fg: w.f === true, aumid: AUMID.test(w.a ?? "") ? w.a : "", attn: w.x === true })) };
  }
  if (o && (o.autohide === 0 || o.autohide === 1)) return { autohide: o.autohide };
  if (o?.lb === 0) return { leftUp: true }; // soltaron el botón izquierdo del mouse (lo avisa el programa mientras se arrastra a Nimbo)
  if (o?.hello === 1) return { hello: true };
  if (o?.press === "esc" || o?.press === "mouse") return { press: o.press }; // con una pastilla abierta en la barra: tocaron Escape o hicieron clic
  if (Number.isInteger(o?.barst) && o.barst >= 0 && o.barst <= 3) return { bar: { tray: !!(o.barst & 1), full: !!(o.barst & 2) } }; // la barra de Nimbo: ¿se ve la de Windows? ¿hay pantalla completa?
  return null;
}

/** Nombre para mostrar: la descripción del .exe, sin colas técnicas ("Steam Client WebHelper" → "Steam", "WhatsApp.Root" → "WhatsApp"). */
const appName = (desc) => String(desc ?? "").replace(/\s+(Client\s+)?(Web)?Helper$/i, "").replace(/^(\w+)(\.\w+)+$/, "$1").trim();

/**
 * Agrupa las ventanas por programa, en el orden en que aparecieron (como la barra de Windows: los íconos no saltan de lugar).
 * order: Map programa → orden de llegada (se actualiza aquí). → [{ key, name, path, windows, fg, min }]
 */
function groupApps(windows, order) {
  const groups = new Map();
  for (const w of windows) {
    const key = (w.path || w.title).toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, name: appName(w.desc) || path.basename(w.path || "", ".exe") || w.title, path: w.path, aumid: "", windows: [] });
    if (w.aumid) groups.get(key).aumid = w.aumid;
    groups.get(key).windows.push({ h: w.h, title: w.title, min: w.min, fg: w.fg, attn: !!w.attn });
  }
  for (const key of groups.keys()) if (!order.has(key)) order.set(key, order.size ? Math.max(...order.values()) + 1 : 0);
  for (const key of [...order.keys()]) if (!groups.has(key)) order.delete(key);
  return [...groups.values()].sort((a, b) => order.get(a.key) - order.get(b.key))
    .map((g) => ({ ...g, fg: g.windows.some((w) => w.fg), min: g.windows.every((w) => w.min), attn: g.windows.some((w) => w.attn) })); // attn: alguna pide atención
}

/**
 * @param binDir   dónde guardar el .exe compilado
 * @param onApps   (apps) => cada vez que cambian las ventanas
 * @param onAutoHide (0|1) => estado de la barra de Windows
 * @param hide     esconder la barra de Windows mientras el programa corre (vuelve sola al apagarlo, aunque Nimbo se cierre de golpe)
 */
function createWindows({ binDir, onApps, onAutoHide = () => {}, onError = () => {}, onLeftUp = () => {}, onBar = () => {}, onPress = () => {}, log = () => {}, hide = false, platform = process.platform }) {
  let bar = null; // la franja reservada para la barra de Nimbo (píxeles reales); se vuelve a pedir si el programa se relanza
  let child = null;
  let want = false;
  let restart = 0;
  let fails = 0;
  let last = [];
  let everListed = false;
  const order = new Map();
  const later = (ms) => { clearTimeout(restart); restart = setTimeout(launch, ms); };

  function launch() {
    if (!want || child || platform !== "win32") return;
    let exe;
    try { exe = ensureExe(binDir); } catch (e) { log("ensureExe falló: " + e.message); if (e.message === "csc") { want = false; return onError("csc"); } fails++; return later(Math.min(15_000, 1000 * 2 ** fails)); } // compilar puede fallar al arrancar Windows: se reintenta
    // detached: si no, Node lo mete en un "job" de Windows que lo mata junto con Nimbo, y si Nimbo se cierra de golpe la barra no
    // alcanza a volver. Suelto, nota que Nimbo ya no está (se le cierra la entrada), devuelve la barra y se va.
    try { child = spawn(exe, hide ? [String(process.pid), "hide"] : [String(process.pid)], { windowsHide: true, detached: true }); }
    catch (e) { log("spawn falló: " + e.message); child = null; fails++; return later(Math.min(15_000, 1000 * 2 ** fails)); } // un fallo al lanzar NO puede dejar a Nimbo sin barra
    log(`lector lanzado (pid ${child.pid})`);
    if (bar) child.stdin.write(`appbar ${bar.join(" ")}
`);
    let buf = "";
    child.stdout.on("data", (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const ev = parseLine(buf.slice(0, nl));
        buf = buf.slice(nl + 1);
        if (ev?.windows) { fails = 0; everListed = true; last = ev.windows; onApps(groupApps(ev.windows, order)); }
        if (ev && "autohide" in ev) onAutoHide(ev.autohide);
        if (ev?.leftUp) onLeftUp();
        if (ev?.press) onPress(ev.press);
        if (ev?.bar) onBar(ev.bar);
      }
    });
    child.stdin.on("error", () => {});
    const me = child;
    // Al encender el PC Windows puede tardar en dejar correr el programa: si en 40 s no manda ni su saludo, se reinicia (como mucho 3 veces
    // seguidas: matarlo en bucle sería peor que esperarlo).
    let first = false;
    const watchdog = setTimeout(() => { if (!first && child === me && fails < 3) { log("el lector no respondió en 40 s: se reinicia"); me.kill(); } }, 40_000);
    me.stdout.once("data", () => { first = true; clearTimeout(watchdog); });
    me.on("exit", (code, signal) => { clearTimeout(watchdog); log(`lector terminó (código ${code}, señal ${signal})`); });
    // Si no arranca (pasó al prender el PC: Windows todavía revisaba el programa) o se cae, se vuelve a intentar cada vez más espaciado.
    const again = (e) => { if (e instanceof Error) log("lector con error: " + e.message); if (child !== me) return; child = null; if (want) later(Math.min(15_000, 1000 * 2 ** fails++)); };
    me.on("error", again);
    me.on("exit", () => again());
  }
  // Red de seguridad: cada 20 s, si debería estar corriendo y no lo está (y nada lo va a relanzar), se lanza. Y si nunca llegó una lista, se avisa en el registro.
  setInterval(() => { if (want && !child) { log("el lector no estaba corriendo: se relanza"); launch(); } else if (want && child && !everListed) log("todavía sin primera lista"); }, 20_000).unref?.();

  const send = (line) => { if (child && child.exitCode === null) child.stdin.write(line + "\n"); };
  return {
    /** ¿El lector de ventanas está corriendo? (la revisión del arranque lo mira) */
    running: () => !!child && child.exitCode === null,
    set(on) {
      want = !!on && platform === "win32";
      if (want) return launch();
      clearTimeout(restart);
      const c = child;
      child = null;
      // Cerrarle la entrada lo hace terminar solo y devolver la barra; matarlo de una la dejaría escondida.
      c?.stdin.end();
      if (c) setTimeout(() => { if (c.exitCode === null) c.kill(); }, 1500).unref();
      onApps([]);
    },
    /** focus / min / close de una ventana que esté en la última lista (la página nunca manda otra cosa). */
    act(action, h) {
      if (!["focus", "min", "close"].includes(action) || !last.some((w) => w.h === String(h))) return false;
      send(`${action} ${h}`);
      return true;
    },
    autoHide(on) { send(`autohide ${on ? 1 : 0}`); },
    /** Reserva (o devuelve, con null) la franja de la barra de Nimbo: { x, y, width, height } en píxeles reales de la pantalla. */
    appBar(r) {
      const next = r ? [r.x, r.y, r.x + r.width, r.y + r.height].map((n) => Math.round(Number(n))) : null;
      if (next && !next.every(Number.isFinite)) return;
      if (String(next) === String(bar)) return;
      bar = next;
      send(`appbar ${(bar ?? [0, 0, 0, 0]).join(" ")}`);
    },
    /** Muestra unos segundos la barra de Windows (para llegar a los íconos del sistema). */
    peek() { send("peek"); },
    /** Órdenes del sistema, de una lista fija: volumen, los paneles de Windows (ajustes rápidos, calendario) y mostrar el escritorio. */
    key(name) { const k = { mute: "vk 173", voldown: "vk 174", volup: "vk 175", quick: "win 65", calendar: "win 78", desktop: "desktop" }[name]; if (k) send(k); },
    state() { send("state"); },
    /** Mientras se arrastra a Nimbo: el programa avisa cuando sueltan el botón izquierdo (por si la página no se entera). */
    watchLeft() { send("watchlb"); },
    /** Con una pastilla abierta en la barra: avisa una vez el próximo clic o Escape (onPress). noPress() lo cancela. */
    watchPress() { send("watchpress"); },
    noPress() { send("nopress"); },
    stop() { this.set(false); },
  };
}

module.exports = { createWindows, parseLine, groupApps, ensureExe, appName, AUMID };

// Autoprueba: node src/integrations/windows.js  (en Windows también compila el programa y lee las ventanas de verdad)
if (require.main === module) (async () => {
  const assert = require("assert");
  const os = require("os");
  assert.deepStrictEqual(parseLine('{"barst":3}'), { bar: { tray: true, full: true } });
  assert.strictEqual(parseLine('{"barst":9}'), null);
  assert.strictEqual(parseLine("basura"), null);
  assert.deepStrictEqual(parseLine('{"press":"esc"}'), { press: "esc" });
  assert.strictEqual(parseLine('{"press":"otra"}'), null);
  assert.deepStrictEqual(parseLine('{"autohide":1}'), { autohide: 1 });
  const p = parseLine('{"windows":[{"h":"12","t":"Doc \\"uno\\"","p":"C:\\\\x\\\\code.exe","d":"Visual Studio Code","m":false,"f":true},{"h":"abc","t":"mala"}]}');
  assert.deepStrictEqual(p.windows, [{ h: "12", title: 'Doc "uno"', path: "C:\\x\\code.exe", desc: "Visual Studio Code", min: false, fg: true, aumid: "", attn: false }]); // un id raro se descarta
  assert.strictEqual(parseLine('{"windows":[{"h":"1","a":"5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App"}]}').windows[0].aumid, "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App");
  assert.strictEqual(parseLine('{"windows":[{"h":"1","a":"x & calc!App"}]}').windows[0].aumid, ""); // nada raro llega a shell:AppsFolder
  // Agrupar: por programa, en orden de llegada, estable aunque cambie el orden de Windows.
  const order = new Map();
  const w = (h, path, fg = false, min = false) => ({ h, title: "t" + h, path, desc: "", min, fg });
  let g = groupApps([w("1", "C:\\a\\code.exe"), w("2", "C:\\b\\brave.exe", true), w("3", "C:\\a\\code.exe", false, true)], order);
  assert.deepStrictEqual(g.map((x) => [x.name, x.windows.length, x.fg]), [["code", 2, false], ["brave", 1, true]]);
  g = groupApps([w("2", "C:\\b\\brave.exe"), w("1", "C:\\a\\code.exe"), w("9", "C:\\c\\spotify.exe")], order);
  assert.deepStrictEqual(g.map((x) => x.name), ["code", "brave", "spotify"]); // el nuevo va al final; los demás no se mueven
  assert.deepStrictEqual(["Steam Client WebHelper", "WhatsApp.Root", "Visual Studio Code", "Brave Browser"].map(appName), ["Steam", "WhatsApp", "Visual Studio Code", "Brave Browser"]);
  assert.strictEqual(groupApps([w("5", "C:\\c\\x.exe", false, true)], new Map())[0].min, true);
  // Pide atención (el botón naranja de la barra de Windows): llega por "x" y el programa queda marcado si alguna de sus ventanas lo pide
  assert.strictEqual(parseLine('{"windows":[{"h":"7","x":true}]}').windows[0].attn, true);
  const ga = groupApps([{ ...w("7", "C:\\c\\consent.exe"), attn: true }, w("8", "C:\\c\\consent.exe")], new Map())[0];
  assert.deepStrictEqual([ga.attn, ga.windows.map((x) => x.attn)], [true, [true, false]]);
  if (process.platform !== "win32") return console.log("windows.js ok (sin Windows: solo lo básico)");
  // De verdad: compila, arranca, recibe la lista y no acepta ventanas que no estén en ella.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "nimbo-ventanas-"));
  let apps = null;
  const win = createWindows({ binDir: bin, onApps: (a) => { if (a.length) apps = a; } });
  win.set(true);
  for (let i = 0; i < 50 && !apps; i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(Array.isArray(apps) && apps.length > 0, "no llegó la lista de ventanas");
  assert.strictEqual(win.act("focus", "999999999999"), false);
  assert.strictEqual(win.act("borrar", apps[0].windows[0].h), false);
  win.stop();
  await new Promise((r) => setTimeout(r, 800)); // que el programa termine de cerrarse antes de borrar su carpeta
  try { fs.rmSync(bin, { recursive: true, force: true }); } catch {}
  console.log(`windows.js ok (compilado y leyó ${apps.length} programas abiertos)`);
})();
