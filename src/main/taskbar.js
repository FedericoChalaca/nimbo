// La barra de tareas de Nimbo (solo Windows): cuando Nimbo está abajo y «Nimbo como barra de tareas» está prendido, una barra de
// lado a lado como la de Windows: Nimbo mismo donde iría Inicio (abre todos tus programas, con buscador y sus pastillas), tus programas anclados
// y abiertos al tamaño de la barra de Windows, y a la derecha los ajustes rápidos y la hora. Su franja se le reserva a Windows
// (ventanas.cs: appbar), así las ventanas maximizadas no quedan debajo. Se quita sola con algo a pantalla completa y mientras la
// barra de Windows esté a la vista (con la tecla Windows o con la flecha ^ para llegar a los íconos del sistema).
const { BrowserWindow, screen, ipcMain, app } = require("electron");
const path = require("path");
const { walk, storeApps, mergeApps } = require("../integrations/startapps");

const BAR_H = 48; // la altura de la barra de Windows 11
const POP_W = 620, POP_H = 700;

/**
 * @param url      (view: "bar" | "start") => dirección de la página
 * @param helper   createWindows(): appBar, peek, key
 * @param display  () => la pantalla donde está Nimbo
 * @param active   () => ¿toca mostrar la barra? (modo barra de tareas + Nimbo abajo + no mini)
 * @param iconOf   (archivo) => data: URL del ícono
 * @param warmIcons (archivos) => deja listos de una vez los íconos de los accesos directos (iconOf ya los tiene)
 * @param launch   ({ lnk } | { aumid }) => abre el programa
 * @param onLayout () => la barra apareció o se fue (Nimbo se reacomoda y reparte la lista de programas)
 * @param onAction (name, id) => desde el menú de inicio: "pill" (abrir esa pastilla), "chat" (escribirle a Nimbo), "options"
 */
function createTaskbar({ url, helper, display, active, iconOf, warmIcons = async () => {}, launch, onLayout = () => {}, onShow = () => {}, onAction = () => {}, log = () => {} }) {
  let bar = null, pop = null, on = false;
  let pills = []; // las pastillas de Nimbo (app.js), para el menú de inicio
  let sysW = 170; // lo que ocupan la hora y los íconos del sistema a la derecha (lo mide la barra): Nimbo no entra ahí
  let hiddenAt = 0; // cuándo se cerró el menú al perder el foco: el clic en Nimbo que lo cerró no debe volver a abrirlo
  let slot = null; // dónde está Nimbo dentro de la barra: { x, w } desde su borde izquierdo
  let tasks = [], st = { tray: false, full: false };
  let apps = [], appsAt = 0, loading = null;
  const alive = (w) => w && !w.isDestroyed();
  const prefsFor = () => ({ preload: path.join(__dirname, "bar-preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false });
  const lock = (w) => {
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    // Lo que falle en la página queda en barra.log (solo texto técnico)
    w.webContents.on("console-message", (e) => { if (e.level === "error" || e.level === "warning") log(`barra (página): ${String(e.message).slice(0, 200)} · ${String(e.sourceId ?? "").split("/").pop()}:${e.lineNumber}`); });
    w.webContents.on("did-fail-load", (_e, code, desc, u) => log(`barra: no cargó (${code} ${desc}) ${String(u).slice(0, 80)}`));
    w.webContents.on("render-process-gone", (_e, d) => log(`barra: su página se cayó (${d?.reason})`));
  };

  const barRect = () => { const b = display().bounds; return { x: b.x, y: b.y + b.height - BAR_H, width: b.width, height: BAR_H }; };

  // La ventana de la barra queda SIEMPRE mostrada: para quitarla se vuelve transparente y deja pasar los clics. (0.9.58–0.9.60: con
  // hide() + showInactive() durante el arranque la página cargaba pero Windows no la volvía a pintar y la barra salía en blanco.)
  let ready = false, shown = null;
  function show() {
    if (!alive(bar)) return;
    const visible = on && !st.tray && !st.full;
    if (ready && visible !== shown) {
      shown = visible;
      bar.setOpacity(visible ? 1 : 0);
      bar.setIgnoreMouseEvents(!visible);
      if (visible) onShow();
    }
    if (!visible && alive(pop) && pop.isVisible()) pop.hide();
  }

  function open() {
    if (alive(bar)) return;
    bar = new BrowserWindow({
      ...barRect(), show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, skipTaskbar: true,
      focusable: false, alwaysOnTop: true, hasShadow: false, thickFrame: false, backgroundColor: "#000000", opacity: 0, title: "Nimbo · barra",
      webPreferences: { ...prefsFor(), backgroundThrottling: false },
    });
    ready = false; shown = null;
    lock(bar);
    bar.webContents.on("did-finish-load", () => { bar.webContents.send("bar-slot", slot); bar.webContents.send("bar-tasks", tasks); });
    // Al mostrarla Windows la corre hacia arriba (su franja ya está reservada y «no cabe»): se devuelve a su sitio, ahora y un momento después
    const settle = () => { if (alive(bar) && JSON.stringify(bar.getBounds()) !== JSON.stringify(barRect())) bar.setBounds(barRect()); };
    bar.once("ready-to-show", () => { bar.showInactive(); settle(); setTimeout(settle, 800); setTimeout(settle, 3000); ready = true; show(); });
    // Si la página no cargó (0.9.56: se pedía antes de que Nimbo sirviera sus archivos y la barra salía vacía), se reintenta
    bar.webContents.on("did-fail-load", (_e, code, _d, _u, mainFrame) => { if (mainFrame && code !== -3) setTimeout(() => { if (alive(bar)) bar.loadURL(url("bar")); }, 1000); });
    bar.on("closed", () => { bar = null; ready = false; shown = null; });
    bar.loadURL(url("bar"));
    loadApps(); // que el menú de inicio ya tenga la lista cuando lo abras
  }

  /** Todos tus programas con su ícono. Primero los accesos directos (rápido); las apps de la Tienda llegan unos segundos después. */
  function loadApps() {
    if (loading || Date.now() - appsAt < 10 * 60_000) return;
    const dirs = [path.join(process.env.ProgramData ?? "C:/ProgramData", "Microsoft", "Windows", "Start Menu", "Programs"), path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs")];
    const withIcons = async (list) => {
      await warmIcons(list.map((a) => a.lnk ?? a.file)).catch(() => {}); // los accesos directos, todos de una vez
      return Promise.all(list.map(async (a) => ({ ...a, icon: await iconOf(a.lnk ?? a.file).catch(() => "") })));
    };
    const lnks = dirs.flatMap((d) => walk(d));
    loading = (async () => {
      if (!apps.length) { apps = await withIcons(mergeApps(lnks, [])); sendApps(); }
      apps = await withIcons(mergeApps(lnks, await storeApps()));
      appsAt = Date.now();
      sendApps();
    })().catch(() => {}).finally(() => { loading = null; });
  }
  const sendApps = () => { if (alive(pop)) pop.webContents.send("bar-apps", apps.map((a) => ({ id: a.id, name: a.name, icon: a.icon }))); };

  function toggleStart() {
    if (alive(pop) && pop.isVisible()) return pop.hide();
    if (Date.now() - hiddenAt < 350) return; // el clic en Nimbo le quitó el foco y lo cerró: ese clic era para cerrarlo
    const d = display(), a = d.workArea;
    const h = Math.min(POP_H, a.height - 24), w = Math.min(POP_W, a.width - 24);
    // Sale encima de Nimbo (donde esté en la barra), como el Inicio de Windows
    const x = slot ? Math.min(a.x + a.width - w - 12, Math.max(a.x + 12, barRect().x + slot.x)) : a.x + (a.width - w) / 2;
    const rect = { x: Math.round(x), y: a.y + a.height - h - 12, width: w, height: h };
    loadApps();
    if (alive(pop)) { pop.setBounds(rect); pop.webContents.send("bar-open"); pop.show(); pop.focus(); return; }
    pop = new BrowserWindow({
      ...rect, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
      skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: "Nimbo · inicio", webPreferences: prefsFor(),
    });
    lock(pop);
    pop.webContents.on("did-finish-load", () => { pop.webContents.send("bar-tasks", tasks); pop.webContents.send("bar-pills", pills); sendApps(); });
    pop.once("ready-to-show", () => { pop.show(); pop.focus(); });
    pop.on("blur", () => { if (alive(pop) && pop.isVisible()) { hiddenAt = Date.now(); pop.hide(); } });
    pop.on("closed", () => { pop = null; });
    pop.loadURL(url("start"));
  }

  // Solo las dos ventanas de la barra pueden mandar estas órdenes
  const mine = (e) => [bar, pop].some((w) => alive(w) && w.webContents === e.sender);
  ipcMain.on("bar-start", (e) => { if (mine(e)) toggleStart(); });
  ipcMain.on("bar-close", (e) => { if (mine(e) && alive(pop)) pop.hide(); });
  ipcMain.on("bar-key", (e, name) => { if (!mine(e)) return; if (name === "peek") helper.peek(); else helper.key(String(name)); });
  ipcMain.on("bar-sys", (e, w) => {
    w = Math.round(Number(w));
    if (!mine(e) || !(w > 0 && w < 600) || w === sysW) return;
    sysW = w;
    onLayout(); // Nimbo se reacomoda si había quedado encima
  });
  ipcMain.on("bar-pill", (e, id) => { if (!mine(e)) return; if (pills.some((p) => p.id === String(id))) onAction("pill", String(id)); if (alive(pop)) pop.hide(); });
  ipcMain.on("bar-chat", (e) => { if (!mine(e)) return; if (alive(pop)) pop.hide(); onAction("chat"); });
  ipcMain.on("bar-options", (e) => { if (!mine(e)) return; if (alive(pop)) pop.hide(); onAction("options"); });
  ipcMain.on("bar-launch", (e, id) => {
    if (!mine(e)) return;
    const a = apps.find((x) => x.id === String(id)); // la página solo manda el id: la ruta sale de la lista de aquí
    if (a) launch(a);
    if (alive(pop)) pop.hide();
  });

  return {
    /** Llamar cuando cambie algo de lo que depende (modo, posición de Nimbo, mini, pantallas). */
    sync() {
      const want = !!active();
      if (want) {
        open();
        const r = barRect();
        if (JSON.stringify(bar.getBounds()) !== JSON.stringify(r)) bar.setBounds(r);
        helper.appBar(screen.dipToScreenRect(null, r));
      } else {
        helper.appBar(null);
        if (alive(pop)) pop.destroy();
        if (alive(bar)) bar.destroy();
      }
      if (want !== on) { on = want; if (!on) slot = null; show(); onLayout(); } else show();
    },
    on: () => on,
    sysW: () => (on ? sysW : 0),
    /** Abrir o cerrar el menú de inicio (clic en Nimbo, que vive en la barra). */
    start: () => { if (on) toggleStart(); },
    /** Llega algo que pide atención (permiso, recordatorio): el menú de inicio no lo tapa. */
    closeStart: () => { if (alive(pop) && pop.isVisible()) pop.hide(); },
    /** Las pastillas de Nimbo para el menú de inicio: [{ id, name, color, badge }]. */
    setPills(list) {
      pills = (Array.isArray(list) ? list : []).slice(0, 20).map((p) => ({ id: String(p?.id ?? "").slice(0, 24), name: String(p?.name ?? "").slice(0, 40),
        color: /^#[0-9a-f]{3,8}$/i.test(String(p?.color)) ? p.color : "", badge: String(p?.badge ?? "").slice(0, 6) })).filter((p) => p.id);
      if (alive(pop) && !pop.webContents.isLoading()) pop.webContents.send("bar-pills", pills);
    },
    /** La isla de Nimbo vive dentro de la barra: los íconos se reparten a sus lados. b = los bordes de su ventana. */
    setSlot(b) {
      const next = on && b ? { x: b.x - barRect().x, w: b.width } : null;
      if (JSON.stringify(next) === JSON.stringify(slot)) return;
      slot = next;
      if (alive(bar) && !bar.webContents.isLoading()) bar.webContents.send("bar-slot", slot);
    },
    setTasks(list) { tasks = list; for (const w of [bar, pop]) if (alive(w) && !w.webContents.isLoading()) w.webContents.send("bar-tasks", list); },
    /** Lo que avisa ventanas.cs: la barra de Windows a la vista o algo a pantalla completa → la de Nimbo se esconde. */
    setState(s) { st = { tray: !!s?.tray, full: !!s?.full }; show(); },
  };
}

module.exports = { createTaskbar, BAR_H };
