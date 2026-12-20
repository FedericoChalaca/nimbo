// Los widgets del escritorio (solo Windows): una ventana transparente del tamaño del área de trabajo, pegada al fondo —encima de los
// iconos del escritorio y debajo de tus programas— con las fichas que elijas (reloj, calendario, clima, tu PC, enfoque, nota, música…).
// Fuera de sus fichas la ventana no existe para el mouse (setShape): los iconos del escritorio se siguen pudiendo tocar. Nunca toma el
// teclado (focusable: false): lo que se escribe (la ciudad, la nota) se escribe en la tarjeta de la pastilla «Widgets».
// escritorio.cs la mantiene en el fondo y la sube con «Mostrar escritorio» (Win+D) y mientras organizas los widgets.
const { BrowserWindow, ipcMain, screen } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const { ensureExe } = require("../integrations/windows");

const KINDS = ["clock", "analog", "cal", "weather", "sys", "pomo", "note", "music", "day"];
const SIZES = 4; // 0 = pequeña … 3 = enorme
const NONE = [{ x: 0, y: 0, width: 1, height: 1 }]; // «sin fichas»: una lista vacía le devolvería a la ventana todo su rectángulo

/** Lo guardado (prefs.desk), saneado: { on, items }. items: [{ id, x, y, size, clear }] en px del área de trabajo; null = nadie los ha organizado (salen los de fábrica). */
function cleanDesk(raw) {
  const num = (n, max) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(max, Math.round(Number(n)))) : 0);
  const seen = new Set();
  const items = Array.isArray(raw?.items)
    ? raw.items.filter((i) => KINDS.includes(i?.id) && !seen.has(i.id) && seen.add(i.id)).map((i) => ({ id: i.id, x: num(i.x, 20_000), y: num(i.y, 20_000), size: num(i.size, SIZES - 1), clear: i.clear === true }))
    : null;
  return { on: raw?.on === true, items };
}
/**
 * Los rectángulos que manda la página (dónde están sus fichas), en px de la ventana y recortados a ella. Lo que no sirva, fuera.
 * zoom: la página comparte origen con la isla y por eso también su zoom (el tamaño que le diste a Nimbo); sus px no son los de la ventana.
 */
function cleanRects(list, width, height, zoom = 1) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 40).map((r) => {
    const x = Math.max(0, Math.floor(Number(r?.x) * zoom)), y = Math.max(0, Math.floor(Number(r?.y) * zoom));
    const w = Math.min(width - x, Math.ceil(Number(r?.width) * zoom)), h = Math.min(height - y, Math.ceil(Number(r?.height) * zoom));
    return [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 ? { x, y, width: w, height: h } : null;
  }).filter(Boolean);
}

/**
 * @param url      () => dirección de la página
 * @param binDir   dónde queda compilado escritorio.cs
 * @param display  () => la pantalla donde está Nimbo
 * @param load     () => lo guardado (prefs.desk) · save(desk) lo guarda
 * @param data     { widgets, sys, note, media, mediaDo, pomo, pomoSet }: lo mismo que ve la tarjeta «Widgets» de la isla
 * @param openCard () => abre esa tarjeta en la isla (para escribir la nota o la ciudad)
 * @param onChange () => se prendió, se apagó o cambió el modo de organizar (el menú se entera)
 */
function createDesk({ url, binDir, display, load, save, data, openCard = () => {}, onChange = () => {}, log = () => {}, platform = process.platform }) {
  let win = null, edit = false, placed = false, rects = [];
  let keeper = null, keeperFails = 0;
  let state = cleanDesk(load());
  const alive = () => !!win && !win.isDestroyed();
  const mine = (e) => alive() && e.sender === win.webContents;
  const tell = () => { if (alive()) win.webContents.send("desk-state", { items: state.items, edit }); };

  // --- escritorio.cs: el que la deja en el fondo (y arriba mientras se organiza) ---
  function keep() {
    if (!alive()) return;
    try {
      if (!keeper) {
        const exe = ensureExe(binDir, path.join(__dirname, "..", "integrations", "escritorio.cs"), "escritorio");
        const child = spawn(exe, [String(process.pid)], { windowsHide: true });
        child.stdin.on("error", () => {});
        // Si se cae con los widgets puestos se relanza (pocas veces: en bucle sería peor). Sin él nada la deja en el fondo: se quitan.
        // Si ni siquiera arranca (un antivirus lo borró o lo bloqueó) llega `error` y nunca `exit`: es lo mismo.
        const gone = (why) => {
          if (keeper !== child) return;
          keeper = null;
          if (why) log("escritorio: " + why);
          if (!alive()) return;
          if (++keeperFails <= 5) setTimeout(keep, 3000); else { log("escritorio: el ayudante se cae; quito los widgets del escritorio hasta el próximo arranque"); close(); }
        };
        child.on("error", (e) => gone(e.message));
        child.on("exit", () => gone());
        // Responde a cada orden cuando la ventana ya quedó en su sitio. Recién abierta está encima de todo: sus fichas solo se muestran
        // cuando él ya la mandó al fondo (si nunca responde no se muestran: mejor eso que unas fichas encima de tus ventanas).
        child.stdout.on("data", () => { if (keeper === child && alive() && !placed) { placed = true; applyShape(); } });
        keeper = child;
      }
      keeper.stdin.write(`desk ${win.getNativeWindowHandle().readUInt32LE(0)} ${edit ? 1 : 0}\n`);
    } catch (e) { log("escritorio: no pude lanzar el ayudante (" + e.message + "); sin él los widgets quedarían encima de tus ventanas, así que no se muestran"); close(); }
  }
  function release() { const k = keeper; keeper = null; try { k?.stdin.end(); } catch {} }

  function applyShape() {
    if (!alive()) return;
    const { width, height } = win.getBounds();
    // Organizando, toda la ventana es suya (se arrastra por cualquier parte); si no, solo sus fichas
    win.setShape(edit ? [{ x: 0, y: 0, width, height }] : placed && rects.length ? rects : NONE);
  }

  function open() {
    if (alive() || platform !== "win32") return;
    placed = false; rects = [];
    win = new BrowserWindow({
      ...display().workArea, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: "Nimbo · escritorio",
      webPreferences: { preload: path.join(__dirname, "desk-preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    const me = win;
    me.webContents.on("will-navigate", (e) => e.preventDefault());
    me.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    me.webContents.on("console-message", (e) => { if (e.level === "error") log(`escritorio (página): ${String(e.message).slice(0, 200)} · ${String(e.sourceId ?? "").split("/").pop()}:${e.lineNumber}`); });
    me.webContents.on("render-process-gone", (_e, d) => { log(`escritorio: su página se cayó (${d?.reason})`); if (win === me) close(); });
    me.setShape(NONE); // hasta que esté en el fondo no tapa nada
    me.once("ready-to-show", () => {
      me.showInactive();
      applyShape(); // organizando, de una vez toda la ventana; si no, nada hasta que el ayudante responda (keep)
      keep();
      setTimeout(() => { if (win === me && alive() && !placed && !edit) log("escritorio: el ayudante no respondió; los widgets no se muestran"); }, 6000);
    });
    // Si algo la cierra desde fuera, que el siguiente «Mostrarlos» no herede el modo de organizar ni un ayudante pendiente de esta ventana
    me.on("closed", () => { if (win !== me) return; win = null; edit = false; placed = false; release(); onChange(); });
    me.loadURL(url());
  }
  function close() {
    edit = false; placed = false;
    release();
    const w = win;
    win = null;
    if (w && !w.isDestroyed()) w.destroy();
  }

  function setEdit(on) {
    on = on === true;
    if (!alive() || edit === on) return;
    edit = on;
    applyShape();
    keep();
    tell();
    onChange();
  }
  function toggle(on) {
    state = { ...state, on: on === true && platform === "win32" };
    save(state);
    if (state.on) open(); else close();
    onChange();
  }

  ipcMain.handle("desk-state", (e) => (mine(e) ? { items: state.items, edit } : null));
  ipcMain.on("desk-save", (e, items) => { if (!mine(e)) return; state = cleanDesk({ on: true, items }); save(state); });
  ipcMain.on("desk-shape", (e, list) => { if (!mine(e)) return; const b = win.getBounds(); rects = cleanRects(list, b.width, b.height, win.webContents.getZoomFactor()); applyShape(); });
  // Si la página pide el modo en el que main ya está, se le repite el estado: así vuelven a coincidir si alguna vez se descuadran
  ipcMain.on("desk-edit", (e, on) => { if (!mine(e)) return; if (edit === (on === true)) tell(); else setEdit(on); });
  ipcMain.on("desk-off", (e) => { if (mine(e)) toggle(false); });
  ipcMain.on("desk-card", (e) => { if (!mine(e)) return; setEdit(false); openCard(); });
  ipcMain.handle("desk-widgets", (e) => (mine(e) ? data.widgets() : null));
  ipcMain.handle("desk-sys", (e) => (mine(e) ? data.sys() : null));
  ipcMain.handle("desk-note", (e) => (mine(e) ? data.note() : ""));
  ipcMain.handle("desk-pomo", (e) => (mine(e) ? data.pomo() : null));
  ipcMain.on("desk-pomo-set", (e, raw) => { if (mine(e)) data.pomoSet(String(raw ?? "").slice(0, 400)); });
  ipcMain.handle("desk-media", (e) => (mine(e) ? data.media() : null));
  ipcMain.on("desk-media-do", (e, order) => { if (mine(e) && ["prev", "toggle", "next"].includes(order)) data.mediaDo(order); });

  // La pantalla cambió (otra resolución, la barra de Nimbo apareció o se fue): la ventana vuelve a medir el área de trabajo
  function sync() {
    if (!alive()) return;
    const a = display().workArea, b = win.getBounds();
    if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) { win.setBounds(a); applyShape(); }
  }

  return {
    on: () => state.on,
    editing: () => edit,
    /** Al arrancar Nimbo: si los dejaste prendidos, salen. */
    start() { if (state.on) open(); },
    toggle,
    /** Organizar (los prende si estaban apagados). */
    organize() { if (!alive()) { edit = true; toggle(true); } else setEdit(true); },
    sync,
    note(text) { if (alive()) win.webContents.send("desk-note", String(text ?? "")); },
    media(m) { if (alive()) win.webContents.send("desk-media", m); },
    pomo(raw) { if (alive()) win.webContents.send("desk-pomo", raw); },
    /** Cambió la ciudad del clima: que lo vuelva a pedir. */
    refresh() { if (alive()) win.webContents.send("desk-data"); },
    stop() { release(); },
  };
}

module.exports = { createDesk, cleanDesk, cleanRects, KINDS };

// Autoprueba: `node src/main/desk.js`
if (require.main === module) {
  const assert = require("assert");
  assert.deepStrictEqual(cleanDesk(undefined), { on: false, items: null });
  assert.deepStrictEqual(cleanDesk({ on: "sí", items: "x" }), { on: false, items: null });
  assert.deepStrictEqual(cleanDesk({ on: true, items: [] }), { on: true, items: [] }); // los quitó todos: no vuelven los de fábrica
  assert.deepStrictEqual(cleanDesk({ on: true, items: [{ id: "clock", x: 12.6, y: -5, size: 9, clear: 1 }, { id: "clock", x: 1, y: 1 }, { id: "virus", x: 1, y: 1 }, null, { id: "note", x: "40", y: 1e9, size: 2, clear: true }] }),
    { on: true, items: [{ id: "clock", x: 13, y: 0, size: 3, clear: false }, { id: "note", x: 40, y: 20_000, size: 2, clear: true }] });
  assert.deepStrictEqual(cleanRects([{ x: 10.4, y: 20, width: 100, height: 50 }, { x: -5, y: 0, width: 30, height: 9999 }, { x: 900, y: 0, width: 10, height: 10 }, { x: "a" }, null], 800, 600),
    [{ x: 10, y: 20, width: 100, height: 50 }, { x: 0, y: 0, width: 30, height: 600 }]);
  assert.deepStrictEqual(cleanRects("no", 800, 600), []);
  assert.deepStrictEqual(cleanRects([{ x: 100, y: 50, width: 201, height: 100 }], 800, 600, 0.93), [{ x: 93, y: 46, width: 187, height: 93 }]); // la página al 93 %
  console.log("desk.js ok");
}
