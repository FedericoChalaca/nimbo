// Los widgets del escritorio (solo Windows): una ventana transparente del tamaño del área de trabajo, pegada al fondo —encima de los
// iconos del escritorio y debajo de tus programas— con las fichas que elijas (reloj, calendario, clima, tu PC, enfoque, nota, música…).
// Fuera de sus fichas la ventana no existe para el mouse (setShape): los iconos del escritorio se siguen pudiendo tocar. Nunca toma el
// teclado (focusable: false): lo que se escribe (la ciudad, la nota, el nombre de una carpeta) se escribe en la tarjeta de la pastilla «Widgets».
// escritorio.cs la mantiene en el fondo y la sube con «Mostrar escritorio» (Win+D) y mientras organizas los widgets.
// Además de los widgets hay carpetas: fichas que agrupan lo que tienes en el escritorio de Windows (accesos directos, archivos) y lo
// abren con un clic. No mueven ni borran nada: solo guardan qué rutas van en cada una.
// «Despejar el escritorio» (bare) esconde los iconos de Windows mientras los widgets estén puestos: solo se ve lo de tus carpetas.
// El fondo animado (wall) es otra ventana, justo debajo de la de los widgets: la dibuja renderer/wall-page.js con los estilos de
// shared/walls.js, deja pasar todos los clics al escritorio y tapa el fondo de Windows sin cambiarlo. Como también taparía los iconos,
// mientras esté puesto quedan escondidos (si no, se podrían abrir sin verlos).
const { BrowserWindow, ipcMain, screen } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { ensureExe } = require("../integrations/windows");
const { shellIcons } = require("../integrations/startapps");
const { wallOf } = require("../shared/walls");

const KINDS = ["clock", "analog", "cal", "weather", "sys", "pomo", "note", "music", "day"];
const SIZES = 4; // 0 = pequeña … 3 = enorme
const NONE = [{ x: 0, y: 0, width: 1, height: 1 }]; // «sin fichas»: una lista vacía le devolvería a la ventana todo su rectángulo
const FOLDER = /^folder-[a-z0-9]{1,12}$/; // una carpeta (puede haber varias, cada una con su id)
const MAX_FOLDERS = 12, MAX_APPS = 60, MAX_LISTED = 300;

const cleanName = (s) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 40);
/** Las rutas de una carpeta: completas, sin repetir y sin caracteres de control. Que existan y sean del escritorio lo decide quien las abre. */
const cleanApps = (list) => [...new Set((Array.isArray(list) ? list : []).filter((p) => typeof p === "string" && p.length <= 400 && path.isAbsolute(p) && !/[\u0000-\u001f]/.test(p)))].slice(0, MAX_APPS);
/**
 * Lo guardado (prefs.desk), saneado: { on, items, bare }. items: [{ id, x, y, size, clear }] en px del área de trabajo; null = nadie los ha
 * organizado (salen los de fábrica). Una carpeta lleva además { name, apps: [rutas] }. bare: los iconos de Windows escondidos.
 * wall: el estilo del fondo animado ("" = el de Windows) · still: sin movimiento.
 */
function cleanDesk(raw) {
  const num = (n, max) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(max, Math.round(Number(n)))) : 0);
  const seen = new Set();
  let folders = 0;
  const mine = (i) => {
    const id = i?.id;
    if (typeof id !== "string" || seen.has(id) || !(KINDS.includes(id) || (FOLDER.test(id) && folders++ < MAX_FOLDERS))) return false;
    seen.add(id);
    return true;
  };
  const items = Array.isArray(raw?.items)
    ? raw.items.filter(mine).map((i) => ({ id: i.id, x: num(i.x, 20_000), y: num(i.y, 20_000), size: num(i.size, SIZES - 1), clear: i.clear === true,
      ...(FOLDER.test(i.id) ? { name: cleanName(i.name), apps: cleanApps(i.apps) } : {}) }))
    : null;
  return { on: raw?.on === true, items, bare: raw?.bare === true, wall: wallOf(raw?.wall)?.id ?? "", still: raw?.still === true };
}
/**
 * Lo que hay en tu escritorio (solo el primer nivel de cada carpeta de `dirs`): { list: [{ path, name }] por nombre, whole }.
 * whole = se pudieron leer todas y cupo todo: solo entonces se puede decir que algo «ya no está».
 */
async function listDesktop(dirs) {
  const list = [], seen = new Set();
  let whole = true;
  for (const dir of dirs) {
    let names;
    try { names = await fs.promises.readdir(dir); } catch { whole = false; continue; }
    for (const n of names) {
      // lo que Windows esconde y los archivos a medio guardar
      // ponytail: por nombre; algo con el atributo «oculto» sí sale en la lista (no estorba: no se marca). Si molesta, que lo diga iconos.cs
      if (/^(desktop\.ini|thumbs\.db)$|^[.~]|\.tmp$/i.test(n)) continue;
      const file = path.join(dir, n), key = file.toLowerCase();
      if (!seen.has(key) && seen.add(key)) list.push({ path: file, name: n.replace(/\.(lnk|url|exe|appref-ms)$/i, "") || n });
    }
  }
  list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  return { list: list.slice(0, MAX_LISTED), whole: whole && list.length <= MAX_LISTED };
}
/**
 * Los iconos que faltan por pedirle a Windows, en tandas: primero los de tus carpetas (se ven ya); el resto solo hace falta para
 * elegir qué va en una (all = organizando). have: los que ya se tienen.
 */
function iconBatches(paths, have, inFolders, all) {
  const missing = paths.filter((p) => !have.has(p));
  return [missing.filter((p) => inFolders.has(p)), all ? missing.filter((p) => !inFolders.has(p)) : []].filter((b) => b.length);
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

/** Las fichas que llevan vidrio, con su esquina redonda: el fondo se desenfoca detrás de ellas. */
const cleanGlass = (list, width, height, zoom = 1) => (Array.isArray(list) ? list.slice(0, 40) : []).filter((r) => r?.glass === true).flatMap((r) =>
  cleanRects([r], width, height, zoom).map((c) => ({ x: c.x + 1, y: c.y + 1, width: Math.max(1, c.width - 2), height: Math.max(1, c.height - 2), r: Math.max(0, Math.min(60, Math.round((Number(r.r) || 0) * zoom))) })));

/**
 * @param url      () => dirección de la página · wallUrl() la del fondo animado
 * @param onBattery () => sin cargador: el fondo animado va a menos cuadros por segundo
 * @param binDir   dónde queda compilado escritorio.cs
 * @param display  () => la pantalla donde está Nimbo
 * @param load     () => lo guardado (prefs.desk) · save(desk) lo guarda
 * @param data     { widgets, sys, note, media, mediaDo, pomo, pomoSet }: lo mismo que ve la tarjeta «Widgets» de la isla
 * @param openCard () => abre esa tarjeta en la isla (para escribir la nota, la ciudad o el nombre de una carpeta)
 * @param onChange () => se prendió, se apagó o cambió el modo de organizar (el menú se entera)
 * @param desktopDirs () => las carpetas del escritorio de Windows (la tuya y la pública) · openPath(ruta) la abre como un doble clic
 */
function createDesk({ url, wallUrl = () => "", onBattery = () => false, binDir, display, load, save, data, openCard = () => {}, onChange = () => {}, log = () => {}, platform = process.platform,
  desktopDirs = () => [], openPath = async () => "", icons = (files) => shellIcons(files, binDir) }) {
  let win = null, edit = false, placed = false, rects = [];
  let wallWin = null, glass = []; // la ventana del fondo animado y dónde van los vidrios de las fichas
  let keeper = null, keeperFails = 0;
  let state = cleanDesk(load());
  const alive = () => !!win && !win.isDestroyed();
  const mine = (e) => alive() && e.sender === win.webContents;
  const wallAlive = () => !!wallWin && !wallWin.isDestroyed();
  const said = () => ({ items: state.items, edit, bare: state.bare, wall: state.wall, still: state.still });
  const tell = () => { if (alive()) win.webContents.send("desk-state", said()); };
  const wallState = () => ({ id: state.wall, still: state.still, fps: onBattery() ? 15 : 30 });
  const tellWall = () => { if (wallAlive()) wallWin.webContents.send("wall-state", wallState()); };
  const tellGlass = () => { if (wallAlive()) wallWin.webContents.send("wall-glass", alive() && !edit ? glass : []); };

  // --- escritorio.cs: el que la deja en el fondo (y arriba mientras se organiza) ---
  function keep() {
    if (!alive() && !wallAlive()) return;
    try {
      if (!keeper) {
        const exe = ensureExe(binDir, path.join(__dirname, "..", "integrations", "escritorio.cs"), "escritorio");
        // detached: suelto, sobrevive a Nimbo si lo cierran de golpe; nota que ya no está (se le cierra la entrada), devuelve los
        // iconos de Windows que tuviera escondidos y se va. Sin eso Node lo mataría junto con Nimbo y quedarían escondidos.
        const child = spawn(exe, [String(process.pid)], { windowsHide: true, detached: true });
        child.stdin.on("error", () => {});
        // Si se cae con los widgets puestos se relanza (pocas veces: en bucle sería peor). Sin él nada la deja en el fondo: se quitan.
        // Si ni siquiera arranca (un antivirus lo borró o lo bloqueó) llega `error` y nunca `exit`: es lo mismo.
        const gone = (why) => {
          if (keeper !== child) return;
          keeper = null;
          if (why) log("escritorio: " + why);
          if (!alive() && !wallAlive()) return;
          if (++keeperFails <= 5) setTimeout(keep, 3000); else { log("escritorio: el ayudante se cae; quito los widgets y el fondo del escritorio hasta el próximo arranque"); close(); closeWall(); }
        };
        child.on("error", (e) => gone(e.message));
        child.on("exit", () => gone());
        // Responde a cada orden cuando la ventana ya quedó en su sitio. Recién abierta está encima de todo: sus fichas solo se muestran
        // cuando él ya la mandó al fondo (si nunca responde no se muestran: mejor eso que unas fichas encima de tus ventanas).
        child.stdout.on("data", () => { if (keeper !== child) return; if (alive() && !placed) { placed = true; applyShape(); } if (wallAlive() && wallWin.waiting && wallWin.isVisible()) { wallWin.waiting = false; wallWin.setShape([]); } });
        keeper = child;
      }
      const id = (w) => w.getNativeWindowHandle().readUInt32LE(0);
      keeper.stdin.write(`wall ${wallAlive() ? id(wallWin) : 0}\ndesk ${alive() ? id(win) : 0} ${edit ? 1 : 0} ${state.bare || wallAlive() ? 1 : 0}\n`);
    } catch (e) { log("escritorio: no pude lanzar el ayudante (" + e.message + "); sin él los widgets quedarían encima de tus ventanas, así que no se muestran"); close(); closeWall(); }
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
    me.on("closed", () => { if (win !== me) return; win = null; edit = false; placed = false; settle(); onChange(); });
    me.loadURL(url());
  }
  function close() {
    edit = false; placed = false;
    const w = win;
    win = null;
    settle();
    if (w && !w.isDestroyed()) w.destroy();
  }
  /** Se fue una de las dos ventanas: el ayudante sigue con la otra; sin ninguna, se va (y devuelve los iconos de Windows). */
  function settle() { tellGlass(); if (alive() || wallAlive()) keep(); else release(); }

  // --- El fondo animado ---
  // ponytail: cubre el área de trabajo, no lo que hay detrás de la barra: así un programa maximizado la tapa entera y Chromium la pone
  // en pausa solo. Con la barra de Windows (algo transparente) se adivina ahí tu fondo de siempre. Si molesta: toda la pantalla y que
  // el ayudante avise cuándo está tapada.
  function openWall() {
    if (wallAlive() || !state.wall || platform !== "win32") return;
    const me = (wallWin = new BrowserWindow({
      ...display().workArea, show: false, frame: false, thickFrame: false, roundedCorners: false, resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: "Nimbo · fondo", backgroundColor: "#05070d",
      webPreferences: { preload: path.join(__dirname, "wall-preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
    }));
    me.waiting = true; // recién abierta está encima de todo: no se ve hasta que el ayudante la mande al fondo
    me.setIgnoreMouseEvents(true); // los clics siguen al escritorio de Windows
    me.setShape(NONE);
    me.webContents.on("will-navigate", (e) => e.preventDefault());
    me.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    me.webContents.on("console-message", (e) => { if (e.level === "error") log(`fondo (página): ${String(e.message).slice(0, 200)}`); });
    me.webContents.on("render-process-gone", (_e, d) => { log(`fondo: su página se cayó (${d?.reason})`); if (wallWin === me) closeWall(); });
    me.once("ready-to-show", () => { me.showInactive(); keep(); });
    me.on("closed", () => { if (wallWin !== me) return; wallWin = null; settle(); onChange(); });
    me.loadURL(wallUrl());
  }
  function closeWall() {
    const w = wallWin;
    wallWin = null;
    settle();
    if (w && !w.isDestroyed()) w.destroy();
  }
  /** Cambiar el fondo: el id de un estilo, o "" para volver al de Windows. */
  function setWall(id) {
    id = wallOf(id)?.id ?? "";
    if (state.wall === id) return;
    state = { ...state, wall: id };
    save(state);
    if (!id) closeWall(); else if (wallAlive()) tellWall(); else openWall();
    tell();
    onChange();
  }
  function setStill(on) {
    if (state.still === (on === true)) return;
    state = { ...state, still: on === true };
    save(state);
    tellWall(); tell();
    onChange();
  }

  function setEdit(on) {
    on = on === true;
    if (!alive() || edit === on) return;
    edit = on;
    applyShape();
    keep();
    tell(); tellGlass();
    onChange();
  }
  function toggle(on) {
    state = { ...state, on: on === true && platform === "win32" };
    save(state);
    if (state.on) open(); else close();
    onChange();
  }
  /** Despejar el escritorio: esconder (o devolver) los iconos de Windows. Con los widgets apagados solo queda anotado: no hay quien los esconda. */
  function setBare(on) {
    on = on === true;
    if (state.bare === on) return;
    state = { ...state, bare: on };
    save(state);
    keep(); // el ayudante se entera con la misma orden que lo deja en su sitio
    tell();
    onChange();
  }

  ipcMain.handle("desk-state", (e) => (mine(e) ? said() : null));
  ipcMain.handle("wall-state", (e) => (wallAlive() && e.sender === wallWin.webContents ? { ...wallState(), glass: alive() && !edit ? glass : [] } : null));
  ipcMain.on("desk-wall", (e, id) => { if (mine(e)) setWall(id); });
  ipcMain.on("desk-still", (e, on) => { if (mine(e)) setStill(on); });
  ipcMain.on("desk-save", (e, items) => { if (!mine(e)) return; state = cleanDesk({ ...state, on: true, items }); save(state); });
  ipcMain.on("desk-bare", (e, on) => { if (mine(e)) setBare(on === true); });
  ipcMain.on("desk-shape", (e, list) => { if (!mine(e)) return; const b = win.getBounds(); const zoom = win.webContents.getZoomFactor();
    rects = cleanRects(list, b.width, b.height, zoom); applyShape();
    glass = cleanGlass(list, b.width, b.height, zoom); tellGlass(); });
  // Si la página pide el modo en el que main ya está, se le repite el estado: así vuelven a coincidir si alguna vez se descuadran
  ipcMain.on("desk-edit", (e, on) => { if (!mine(e)) return; if (edit === (on === true)) tell(); else setEdit(on); });
  ipcMain.on("desk-off", (e) => { if (mine(e)) toggle(false); });
  // --- Carpetas: lo que hay en tu escritorio de Windows, y abrir lo que pusiste en una ---
  let known = new Set(); // lo último que se listó del escritorio (lo único que se abre desde aquí)
  let naming = null; // { id, at }: la carpeta que pidió nombre desde el escritorio
  const iconOf = new Map(); // ruta → su ícono (data:), o "" si Windows no dio uno
  let fetching = false;
  // Con el id de una carpeta: se le va a escribir el nombre (la tarjeta lo pregunta con folders() y lleva ahí)
  ipcMain.on("desk-card", (e, id) => { if (!mine(e)) return; naming = FOLDER.test(String(id ?? "")) ? { id: String(id), at: Date.now() } : null; setEdit(false); openCard(); });
  // La lista sale de una vez (leer dos carpetas es un instante); los iconos que falten llegan después, y entonces se le avisa a la
  // página para que la vuelva a pedir. Windows puede tardar segundos en darlos recién prendido el PC.
  async function desktop() {
    const { list, whole } = await listDesktop(desktopDirs());
    known = new Set(list.map((f) => f.path));
    fetchIcons([...known]).catch(() => {});
    return { whole, list: list.map((f) => ({ ...f, icon: iconOf.get(f.path) ?? "" })) };
  }
  async function fetchIcons(paths) {
    if (fetching) return;
    fetching = true;
    try {
      for (const batch of iconBatches(paths, iconOf, new Set((state.items ?? []).flatMap((i) => i.apps ?? [])), edit)) {
        const got = await icons(batch).catch(() => new Map());
        if (!got.size) continue; // no respondió: no se anota nada y se vuelve a intentar la próxima vez que se pida la lista
        for (const p of batch) iconOf.set(p, got.get(p) ?? "");
        if (alive()) win.webContents.send("desk-desktop");
      }
    } finally { fetching = false; }
  }
  ipcMain.handle("desk-desktop", (e) => (mine(e) ? desktop().catch(() => null) : null));
  // Solo se abre lo que está en tu escritorio Y tú pusiste en una carpeta: la página no puede pedir que se abra otra cosa
  ipcMain.on("desk-open", (e, file) => {
    if (!mine(e) || edit || typeof file !== "string" || !known.has(file) || !state.items?.some((i) => i.apps?.includes(file))) return;
    Promise.resolve(openPath(file)).then((err) => { if (err) log("escritorio: Windows no pudo abrir algo de una carpeta"); }, () => {});
  });
  ipcMain.handle("desk-widgets", (e) => (mine(e) ? data.widgets() : null));
  ipcMain.handle("desk-sys", (e) => (mine(e) ? data.sys() : null));
  ipcMain.handle("desk-note", (e) => (mine(e) ? data.note() : ""));
  ipcMain.handle("desk-pomo", (e) => (mine(e) ? data.pomo() : null));
  ipcMain.on("desk-pomo-set", (e, raw) => { if (mine(e)) data.pomoSet(String(raw ?? "").slice(0, 400)); });
  ipcMain.handle("desk-media", (e) => (mine(e) ? data.media() : null));
  ipcMain.on("desk-media-do", (e, order) => { if (mine(e) && ["prev", "toggle", "next"].includes(order)) data.mediaDo(order); });

  // La pantalla cambió (otra resolución, la barra de Nimbo apareció o se fue): la ventana vuelve a medir el área de trabajo
  function sync() {
    for (const w of [win, wallWin]) {
      if (!w || w.isDestroyed()) continue;
      const a = display().workArea, b = w.getBounds();
      if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) { w.setBounds(a); if (w === win) applyShape(); }
    }
  }

  return {
    on: () => state.on,
    editing: () => edit,
    bare: () => state.bare,
    setBare,
    /** Al arrancar Nimbo: si los dejaste prendidos, salen. */
    start() { openWall(); if (state.on) open(); },
    wall: () => state.wall, setWall,
    still: () => state.still, setStill,
    /** Se conectó o se desconectó el cargador. */
    power: tellWall,
    toggle,
    /** Organizar (los prende si estaban apagados). */
    organize() { if (!alive()) { edit = true; toggle(true); } else setEdit(true); },
    sync,
    note(text) { if (alive()) win.webContents.send("desk-note", String(text ?? "")); },
    media(m) { if (alive()) win.webContents.send("desk-media", m); },
    pomo(raw) { if (alive()) win.webContents.send("desk-pomo", raw); },
    /** Cambió la ciudad del clima: que lo vuelva a pedir. */
    refresh() { if (alive()) win.webContents.send("desk-data"); },
    /** Las carpetas que hay, para escribirles el nombre en la tarjeta «Widgets». focus: la que pidió nombre desde el escritorio (se dice una vez). */
    folders() {
      const focus = naming && Date.now() - naming.at < 15_000 ? naming.id : null; // si la tarjeta no se abrió a tiempo, ya no lleva a ninguna
      naming = null;
      return { list: state.on ? (state.items ?? []).filter((i) => FOLDER.test(i.id)).map((i) => ({ id: i.id, name: i.name })) : [], focus };
    },
    rename(id, name) {
      const item = state.items?.find((i) => i.id === id && FOLDER.test(i.id));
      if (!item) return;
      item.name = cleanName(name);
      save(state);
      if (alive()) win.webContents.send("desk-names", [{ id: item.id, name: item.name }]); // la página lo pinta y lo guarda con lo suyo
    },
    stop() { release(); },
  };
}

module.exports = { createDesk, cleanDesk, cleanRects, cleanGlass, listDesktop, iconBatches, KINDS };

// Autoprueba: `node src/main/desk.js`
if (require.main === module) {
  const assert = require("assert");
  const plain = { wall: "", still: false };
  assert.deepStrictEqual(cleanDesk(undefined), { on: false, items: null, bare: false, ...plain });
  assert.deepStrictEqual(cleanDesk({ on: "sí", items: "x", bare: "sí", wall: "../otro", still: 1 }), { on: false, items: null, bare: false, ...plain });
  assert.deepStrictEqual(cleanDesk({ wall: "aurora", still: true }), { on: false, items: null, bare: false, wall: "aurora", still: true });
  assert.deepStrictEqual(cleanGlass([{ x: 9, y: 19, width: 102, height: 52, glass: true, r: 18 }, { x: 0, y: 0, width: 5, height: 5 }, null], 800, 600), [{ x: 10, y: 20, width: 100, height: 50, r: 18 }]);
  assert.deepStrictEqual(cleanDesk({ on: true, items: [], bare: true }), { on: true, items: [], bare: true, ...plain }); // los quitó todos: no vuelven los de fábrica
  assert.deepStrictEqual(cleanDesk({ on: true, items: [{ id: "clock", x: 12.6, y: -5, size: 9, clear: 1 }, { id: "clock", x: 1, y: 1 }, { id: "virus", x: 1, y: 1 }, null, { id: "note", x: "40", y: 1e9, size: 2, clear: true }] }),
    { on: true, items: [{ id: "clock", x: 13, y: 0, size: 3, clear: false }, { id: "note", x: 40, y: 20_000, size: 2, clear: true }], bare: false, ...plain });
  assert.deepStrictEqual(cleanRects([{ x: 10.4, y: 20, width: 100, height: 50 }, { x: -5, y: 0, width: 30, height: 9999 }, { x: 900, y: 0, width: 10, height: 10 }, { x: "a" }, null], 800, 600),
    [{ x: 10, y: 20, width: 100, height: 50 }, { x: 0, y: 0, width: 30, height: 600 }]);
  assert.deepStrictEqual(cleanRects("no", 800, 600), []);
  assert.deepStrictEqual(cleanRects([{ x: 100, y: 50, width: 201, height: 100 }], 800, 600, 0.93), [{ x: 93, y: 46, width: 187, height: 93 }]); // la página al 93 %
  // Carpetas: varias, cada una con su nombre y sus rutas (completas, sin repetir); un id raro o repetido no entra y hay un tope
  const A = path.resolve("a.lnk"), B = path.resolve("b.url");
  const f = cleanDesk({ on: true, items: [{ id: "folder-a1", x: 5, y: 6, size: 1, name: "  Jue\ngos " + "x".repeat(60), apps: [A, A, "relativa.lnk", 7, B, A + "\u0000", "C:\\" + "y".repeat(400)] },
    { id: "folder-a1", x: 1, y: 1 }, { id: "folder-", x: 1, y: 1 }, { id: "folder-A", x: 1, y: 1 }, { id: "carpeta-1", x: 1, y: 1 }, { id: "folder-b2", x: 0, y: 0, apps: "no" }, { id: "clock", x: 1, y: 1, name: "n", apps: [A] }] }).items;
  assert.deepStrictEqual(f, [{ id: "folder-a1", x: 5, y: 6, size: 1, clear: false, name: ("Jue gos " + "x".repeat(60)).slice(0, 40), apps: [A, B] },
    { id: "folder-b2", x: 0, y: 0, size: 0, clear: false, name: "", apps: [] }, { id: "clock", x: 1, y: 1, size: 0, clear: false }]);
  assert.strictEqual(cleanDesk({ items: Array.from({ length: 20 }, (_, i) => ({ id: "folder-" + i })) }).items.length, MAX_FOLDERS);
  assert.strictEqual(cleanDesk({ items: [{ id: "folder-z", apps: Array.from({ length: 90 }, (_, i) => path.resolve("f" + i)) }] }).items[0].apps.length, MAX_APPS);
  // Iconos: primero los de las carpetas; el resto solo organizando; lo que ya se tiene no se vuelve a pedir
  const have = new Map([["c", ""]]);
  assert.deepStrictEqual(iconBatches(["a", "b", "c", "d"], have, new Set(["b", "c"]), false), [["b"]]);
  assert.deepStrictEqual(iconBatches(["a", "b", "c", "d"], have, new Set(["b", "c"]), true), [["b"], ["a", "d"]]);
  assert.deepStrictEqual(iconBatches(["a", "c"], have, new Set(), true), [["a"]]);
  assert.deepStrictEqual(iconBatches(["c"], have, new Set(["c"]), true), []);
  // El escritorio: primer nivel de cada carpeta, por nombre, sin lo escondido; una carpeta que no se deja leer = «no está entero»
  (async () => {
    const os = require("os"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "nimbo-desk-")), pub = path.join(dir, "publico");
    fs.mkdirSync(pub); fs.mkdirSync(path.join(dir, "Fotos"));
    for (const n of ["zeta.lnk", "Alfa.url", "desktop.ini", "~$borrador.docx", ".oculto", "a medias.tmp", "informe 10.pdf", "informe 2.pdf", "juego.exe"]) fs.writeFileSync(path.join(dir, n), "");
    fs.writeFileSync(path.join(pub, "Beta.lnk"), "");
    try {
      const both = await listDesktop([dir, pub]);
      assert.deepStrictEqual(both.list.map((x) => x.name), ["Alfa", "Beta", "Fotos", "informe 2.pdf", "informe 10.pdf", "juego", "publico", "zeta"]);
      assert.deepStrictEqual([both.whole, both.list[1].path, both.list[0].path], [true, path.join(pub, "Beta.lnk"), path.join(dir, "Alfa.url")]);
      const half = await listDesktop([dir, path.join(dir, "no-existe")]);
      assert.deepStrictEqual([half.whole, half.list.length], [false, 7]);
      assert.deepStrictEqual(await listDesktop([]), { list: [], whole: true });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    console.log("desk.js ok");
  })();
}
