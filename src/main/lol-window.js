// Ventana aparte de LoL: una nube translúcida que aparece al entrar a selección de campeones
// y sigue en la partida con la build. Nunca toma el foco (tus teclas siguen yendo al juego);
// se arrastra por la barra de arriba y recuerda dónde la dejaste. Se esconde al volver al cliente.
const { BrowserWindow, screen } = require("electron");
const path = require("path");

function createLolWindow({ page, getBounds, saveBounds }) {
  let win = null, last = null, closed = false;
  const W = 340, H = 420;

  function place() {
    const saved = getBounds();
    const wa = screen.getPrimaryDisplay().workArea;
    // Guardada y todavía dentro de alguna pantalla, o a la derecha, a media altura (lejos del minimapa y de los ítems)
    const ok = saved && screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      return saved.x >= a.x - 40 && saved.y >= a.y - 10 && saved.x + 80 <= a.x + a.width && saved.y + 40 <= a.y + a.height;
    });
    return ok ? { x: saved.x, y: saved.y, width: W, height: H } : { x: wa.x + wa.width - W - 16, y: wa.y + Math.round(wa.height * 0.18), width: W, height: H };
  }

  function open() {
    if (win && !win.isDestroyed()) { if (!win.isVisible()) win.showInactive(); return; }
    win = new BrowserWindow({
      ...place(), show: false, frame: false, transparent: true, resizable: false, skipTaskbar: true,
      focusable: false, alwaysOnTop: true, hasShadow: false, title: "Nimbo · LoL",
      webPreferences: { preload: path.join(__dirname, "lol-preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    win.setAlwaysOnTop(true, "screen-saver");
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("did-finish-load", () => { if (last) win.webContents.send("lol", last); });
    win.once("ready-to-show", () => win.showInactive());
    win.on("moved", () => { const b = win.getBounds(); saveBounds({ x: b.x, y: b.y }); });
    win.on("closed", () => { win = null; });
    win.loadURL(page());
  }

  function hide() { if (win && !win.isDestroyed()) win.hide(); }

  return {
    /** Estado de lol.js: select / game abren la ventana; client / off la esconden. */
    update(s) {
      const show = s?.phase === "select" || s?.phase === "game";
      if (!show) { last = null; closed = false; return hide(); }
      // Si la cerraste en selección, vuelve a salir cuando empieza la partida (y en la próxima selección)
      if (s.phase !== last?.phase) closed = false;
      last = s;
      if (closed) return;
      open();
      if (win && !win.webContents.isLoading()) win.webContents.send("lol", s);
    },
    close() { closed = true; hide(); },
  };
}

module.exports = { createLolWindow };
