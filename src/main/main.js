// Nimbo: ventana transparente arriba de la pantalla + servidor local que recibe
// los hooks de Claude Code y se los pasa al personaje.
// Rastro desde la PRIMERA línea de main.js: así se ve hasta dónde llegó cada proceso aunque falle muy temprano. 2026-11-01: gracias a esto se
// descubrió que lo lanzado desde la app de Claude ve una carpeta AppData VIRTUAL (ver CLAUDE.md, "Carpeta de datos virtual").
const trace = (m) => { try { require("fs").appendFileSync(require("path").join(process.env.APPDATA || ".", "nimbo", "arranque.log"), `${new Date().toISOString()} [pid ${process.pid}] ${m}\n`); } catch {} };
trace("proceso empieza");
const { app, BrowserWindow, powerMonitor, screen, ipcMain, Menu, globalShortcut, session, protocol, net, shell, Notification, clipboard, desktopCapturer, Tray, nativeImage, safeStorage, dialog, systemPreferences } = require("electron");
const { execFile, execFileSync } = require("child_process");
const { pathToFileURL } = require("url");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { createOrchestrator, sessionTitle, sessionContext, claudeFound, listSessions, runClaude } = require("./orchestrator");
const { createLol } = require("../integrations/lol");
const { createLolWindow } = require("./lol-window");
const { createTaskbar, BAR_H: TASKBAR_H } = require("./taskbar");
const { createDesk } = require("./desk");
const { WALLS } = require("../shared/walls");
const { createVillage } = require("./village");
const { createWake, createLive } = require("../integrations/wake");
const { createWindows, AUMID } = require("../integrations/windows");
const { shellIcons } = require("../integrations/startapps");
const { createVitals, createMeter } = require("./vitals");
const { findCity, fetchWeather } = require("../integrations/weather");
const { createGamePrep } = require("../integrations/gameprep");
const { createAttention } = require("./attention");
const { createHealth, googleBootIssue } = require("./health");
const hooks = require("./install-hooks");
const { translator } = require("../shared/i18n");
const { createReminders } = require("./reminders");
const { createTrello } = require("../integrations/trello");
const { searchSpotify, TRACK_URI } = require("../integrations/spotify");
const { watchMedia } = require("../integrations/media");
const { fetchLyrics } = require("../integrations/lyrics");
const { createVolume } = require("../integrations/volume");
const { createPlatino } = require("../integrations/platino");
const { askInterview } = require("./interview");
const { createOptions } = require("./options");
const { extraBinDirs, findInPath, ollamaLocations, userDataDir } = require("./platform");
const { createAlerts } = require("./alerts");
const { createMail, threadUrl } = require("../integrations/mail");
const { createAi, pullModel, RECOMMENDED, KEYED, KEY_FORMAT } = require("../integrations/ai");
const { createClaudeApi, HAIKU, SONNET } = require("../integrations/claude-api");
const updates = require("./updates");
const { foreground, isWatching } = require("./foreground");
const { cleanDelegates, imageFileName, insideDir } = require("./delegate");
const { createTelegram, parseInbox } = require("../integrations/telegram");
const { createSpotifyApi, CLIENT_ID } = require("../integrations/spotify-api");
const { createGoogle, CLIENT_ID: GOOGLE_ID, SECRET: GOOGLE_SECRET } = require("../integrations/google");
const { createInstinct } = require("../integrations/instinct");
const { createRemoteNeo } = require("./remote-neo");
const { createWhatsapp } = require("../integrations/whatsapp");
const { fetchSpeech, speechUrl } = require("./tts");
const { readPlan, planSpeech } = require("./plan");
const { createRemoteApi } = require("./remote-api");

// La carpeta de Nimbo (donde están package.json, hook.js, node_modules y assets). Este archivo vive en src/main.
const ROOT = path.resolve(__dirname, "..", "..");
// macOS y Linux: una app gráfica arranca con un PATH mínimo; se le suman las carpetas donde viven `claude`, `gh`, `ollama`, `playerctl`.
if (process.platform !== "win32") process.env.PATH = [...new Set([...extraBinDirs(), ...String(process.env.PATH ?? "").split(path.delimiter)])].join(path.delimiter);
// En un AppImage el sandbox de Chromium no puede usar su ayudante con permisos especiales (Ubuntu 24.04 lo bloquea): sin esto no abre.
if (process.env.APPIMAGE) app.commandLine.appendSwitch("no-sandbox");
const PORT = 47823;
// Ancho de la ventana (transparente: fuera de la isla no atrapa el mouse). En modo barra es más ancha: caben el texto, Nimbo y tus programas.
let W = 440; // se ajusta al leer prefs (setWinWidth)
const H = 560; // 2026-11-01: 480 cortaba la última fila de pastillas con la barra de programas abierta (#content llega a 466)
// Alto real de la ventana: la página lo pide según lo que muestra (isla compacta ≈ 130 px, abierta = H). La ventana es
// transparente y Windows copia la ventana ENTERA en cada cuadro animado: cuanto más chica, menos gasta.
let winH = H;
const MINI_SHORTCUT = "Control+Alt+N";
// Acceso rápido (como el de la app de Claude): abre el chat de Nimbo desde cualquier programa.
const ASK_SHORTCUT = "Control+Alt+Space";
// Si nadie decide en este tiempo, la pregunta vuelve a la terminal.
const DECISION_TIMEOUT = 60_000;

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
if (!app.requestSingleInstanceLock()) {
  trace("ya hay otro Nimbo abierto: este se cierra");
  app.quit();
  process.exit(0); // sin esto el resto del archivo corría y pisaba el token de la instancia viva
}

// La app se sirve como nimbo://app/ y no como file://: con file:// Chromium bloquea los
// workers de tipo módulo (Whisper) y la caché del modelo. Los encabezados COOP/COEP
// activan SharedArrayBuffer, que deja a Whisper usar varios hilos.
protocol.registerSchemesAsPrivileged([
  { scheme: "nimbo", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
function serveAppFiles() {
  protocol.handle("nimbo", async (req) => {
    const file = path.resolve(ROOT, "." + decodeURIComponent(new URL(req.url).pathname));
    // Solo archivos de la carpeta de Nimbo: nada de ../ para salir de ahí.
    if (!file.startsWith(ROOT + path.sep)) return new Response("", { status: 403 });
    const res = await net.fetch(pathToFileURL(file).href).catch(() => null);
    if (!res) return new Response("", { status: 404 }); // el archivo no existe
    const headers = new Headers(res.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "credentialless");
    headers.set("Cache-Control", "no-cache"); // archivos locales: siempre la versión actual
    return new Response(res.body, { status: res.status, headers });
  });
}

// Secreto compartido con hook.js. Vive en %APPDATA%\nimbo, que solo puede leer tu
// usuario, y cambia en cada arranque. Nunca viaja por la red: solo firmas HMAC.
const TOKEN = crypto.randomBytes(32).toString("hex");
const tokenFile = path.join(app.getPath("userData"), "token");
fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
fs.writeFileSync(tokenFile, TOKEN, { mode: 0o600 });
trace("tiene el candado y escribió el token");
const mac = (msg) => crypto.createHmac("sha256", TOKEN).update(msg).digest("hex");
const sameMac = (a, b) => {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

let win;
let tray; // se guarda aquí para que no lo recoja el recolector de basura
let muted = false;

function createWindow() {
  const start = dockBounds();
  win = new BrowserWindow({
    ...start,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false, // con el chat abierto (ahí sí acepta foco) «Mostrar escritorio» la minimizaba, y sin botón en la barra no hay cómo traerla
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  if (process.platform === "darwin") win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); // la isla sigue al usuario entre escritorios
  // Los clics atraviesan la ventana salvo sobre la nube y las cajas (ver más abajo).
  win.setIgnoreMouseEvents(true);
  win.loadURL(pageUrl());
  // Soltar un archivo en la ventana no debe abrirlo como página: lo maneja index.html.
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("did-finish-load", () => {
    win.webContents.setZoomFactor(scale); // el tamaño que le dejaste (Options y la aldea van en otro host: este zoom no les llega)
    win.webContents.send("size", size); // y el ancho/alto extra
    win.webContents.send("theme", prefs.theme);
    win.webContents.send("wake-on", prefs.wakeWord === true && !mini);
    win.webContents.send("dock", dockState().edge);
    win.webContents.send("anchor", dockState().pos);
    win.webContents.send("in-bar", inBarH());
    if (mini) win.webContents.send("mini", true); // tras recargar (cambio de idioma)
    if (plan) win.webContents.send("plan", planView(false)); // idem: la página recargada vuelve a tener el plan
    win.webContents.send("name", String(prefs.name ?? ""));
    // Primera vez: se abre solo el panel de conexiones para dejar todo andando.
    if (!prefs.onboarded) setTimeout(() => { if (!mini && !win.isDestroyed()) win.webContents.send("setup-open"); }, 4500);
    if (whatsapp) win.webContents.send("whatsapp", whatsapp);
    if (lastTasks) win.webContents.send("tasks", lastTasks);
  });

  // Cada 33 ms: los ojos siguen al cursor por toda la pantalla, y si el cursor está
  // sobre una parte tocable la ventana deja de ser "transparente" a los clics.
  // No se usa { forward: true }: el reenvío de mouse de Electron en Windows dejaba
  // de funcionar y Nimbo no se podía tocar.
  let last = "";
  let over = false;
  setInterval(() => {
    if (win.isDestroyed()) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    // Ningún arrastre dura medio minuto: si la página no avisó que terminó, se corta aquí
    // para que Nimbo nunca quede pegado al cursor.
    if (drag && Date.now() - drag.since > 30_000) {
      drag = null;
      savePrefs();
      win.webContents.send("drag-abort");
    }
    if (resizing) return; // lo lleva su propio reloj (stepResize, cada 16 ms)
    if (drag?.slide) {
      // Paseándolo por la barra de Nimbo: solo de lado, sin salirse de la pantalla; los íconos de la barra le van haciendo campo
      const s = displayOf(dockState()).bounds;
      const wx = Math.round(Math.min(s.x + s.width - taskbar.sysW() - drag.iw - drag.il, Math.max(s.x - drag.il, p.x - drag.gx)));
      if (wx !== b.x) { win.setBounds({ x: wx, y: drag.y, width: drag.w, height: drag.h }); taskbar.setSlot(slotOf(win.getBounds())); }
      return;
    }
    if (drag) {
      // Arrastrando, la ventana entera (la isla con sus franjas) viaja pegada al cursor, en cualquier pantalla, sin cambiar de forma;
      // cerca de un borde, la página muestra que se va a pegar ahí. Solo al soltar se decide dónde queda.
      drag.gx += (drag.tx - drag.gx) * 0.3; // cada 33 ms se acerca un 30 %: en ~0,3 s queda en el punto del clic
      drag.gy += (drag.ty - drag.gy) * 0.3;
      const wx = Math.round(p.x - drag.gx), wy = Math.round(p.y - drag.gy);
      if (wx !== b.x || wy !== b.y) win.setBounds({ x: wx, y: wy, width: drag.w, height: drag.h });
      const snap = snapEdge(p);
      if (snap !== drag.snap) { drag.snap = snap; win.webContents.send("drag-snap", snap); }
      return;
    }
    // En px de la página (con Nimbo agrandado, la ventana mide `scale` veces más que lo que la página cree).
    const x = Math.round((p.x - b.x) / scale);
    const y = Math.round((p.y - b.y) / scale);
    const inside = !ghostTimer && hitRects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    cursorOver = inside;
    if (inside !== over) {
      over = inside;
      win.setIgnoreMouseEvents(!inside);
      win.webContents.send("hover", inside);
    }
    const key = `${x},${y}`;
    if (key === last) return;
    last = key;
    win.webContents.send("cursor", { x, y });
  }, 33);
}

// Arrastrar a Nimbo por el borde superior: la página avisa cuándo empieza (con el ancho de
// la isla y el punto de agarre) y cuándo termina; el bucle del cursor mueve la ventana.
let drag = null;
// Dentro de la barra de Nimbo se pasea de lado sin despegarse (la página manda dónde está la isla dentro de la ventana y cuánto mide,
// en sus px); jalándolo hacia arriba la página pide el arrastre de siempre (drag-start) y se despega.
// La parte de la barra que es de Nimbo: su fila (él y sus pastillas), no toda su ventana. barRow en px de la página desde el borde de la ventana.
let barRow = null;
const slotOf = (b) => (barRow ? { x: b.x + px(barRow.x), y: b.y, width: px(barRow.w), height: b.height } : b);
const inBarH = () => (taskbar.on() ? TASKBAR_H / scale : 0); // el alto de la barra en px de la página (0 = Nimbo no está en ella)
const fromIsland = (e) => win && !win.isDestroyed() && e.sender === win.webContents; // solo la página de la isla manda esto
ipcMain.on("bar-row", (e, r) => {
  if (!fromIsland(e)) return;
  barRow = Number.isFinite(r?.x) && Number.isFinite(r?.w) && r.w > 0 ? { x: r.x, w: r.w } : null;
  if (win && !win.isDestroyed() && !mini && !drag) taskbar.setSlot(slotOf(win.getBounds()));
});
ipcMain.on("start-menu", (e) => { if (fromIsland(e)) taskbar.start(); });
ipcMain.on("bar-pills", (e, list) => { if (fromIsland(e)) taskbar.setPills(list); });
ipcMain.on("slide-start", (_e, d) => {
  if (mini || drag || !taskbar.on() || dockState().edge !== "bottom" || ![d?.left, d?.width].every(Number.isFinite)) return;
  const wb = win.getBounds(), cur = screen.getCursorScreenPoint();
  windows.watchLeft();
  drag = { since: Date.now(), slide: true, snap: "bottom", gx: cur.x - wb.x, gy: cur.y - wb.y, w: wb.width, h: wb.height, y: wb.y, il: px(d.left), iw: px(d.width) };
  win.setIgnoreMouseEvents(false);
});
ipcMain.on("drag-start", (_e, d) => {
  if (mini) return;
  const wb = win.getBounds(), cur = screen.getCursorScreenPoint();
  if (drag?.slide) d = null; // venía paseándose: queda agarrado de donde lo llevas (el punto del clic ya no está bajo el mouse)
  windows.watchLeft(); // red de seguridad: el botón izquierdo de verdad (si la página pierde el "soltar", igual se suelta)
  // gx/gy = dónde va el mouse dentro de la ventana. Arranca donde está ahora (pasada la resistencia) y se va acercando (tx/ty) al punto donde
  // hiciste clic: así Nimbo vuelve a quedar agarrado justo de ahí, con un tirón suave y no de golpe.
  const ok = (v) => Number.isFinite(v) && Math.abs(v) < 100_000;
  const tx = ok(d?.x) ? d.x - wb.x : cur.x - wb.x, ty = ok(d?.y) ? d.y - wb.y : cur.y - wb.y;
  drag = { since: Date.now(), snap: dockState().edge === "float" ? "" : dockState().edge, gx: cur.x - wb.x, gy: cur.y - wb.y, tx, ty, w: wb.width, h: wb.height };
  win.setIgnoreMouseEvents(false); // mientras se arrastra, la ventana no suelta el mouse
});
// Al soltar: cerca de un borde (de la pantalla donde está el cursor) se pega a ese borde en ese punto; lejos, queda flotando ahí.
ipcMain.on("drag-end", () => finishDrag(false));
function finishDrag(fromHelper) {
  if (!drag) return;
  if (drag.slide) {
    // Se queda donde lo soltaste: la posición a lo largo de la barra (0…1) con la que la isla cae justo ahí
    const b = win.getBounds(), a = displayOf(dockState()).workArea, { il, iw } = drag;
    drag = null;
    const f = (b.x + il - a.x - px(14)) / Math.max(1, a.width - taskbar.sysW() - px(28) - iw);
    prefs.dock = { ...dockState(), pos: f < 0.03 ? 0 : f > 0.97 ? 1 : f };
    savePrefs();
    placeWindow();
    win.webContents.send("anchor", dockState().pos);
    if (fromHelper) win.webContents.send("drag-abort");
    return;
  }
  drag = null;
  const p = screen.getCursorScreenPoint();
  const disp = screen.getDisplayNearestPoint(p);
  const a = disp.workArea;
  const edge = snapEdge(p) || "float";
  const frac = (v, from, len, size) => Math.min(1, Math.max(0, (v - from - size / 2) / Math.max(1, len - size)));
  prefs.dock = edge === "float" ? { edge, display: disp.id, x: Math.round(p.x), y: Math.round(p.y - px(34)) }
    : { edge, display: disp.id, pos: edge === "top" || edge === "bottom" ? frac(p.x, a.x, a.width, px(W + extraW())) : frac(p.y, a.y, a.height, px(SIDE_H + extraH())) };
  savePrefs();
  taskbar.sync();
  desk.sync(); // por si Nimbo cambió de pantalla
  placeWindow();
  win.webContents.send("dock", edge);
  win.webContents.send("anchor", dockState().pos);
  if (fromHelper) win.webContents.send("drag-abort"); // la página termina su arrastre (si no lo había hecho ya)
}

ipcMain.on("win-height", (_e, h) => {
  h = Math.round(Number(h));
  if (!Number.isFinite(h)) return;
  winH = Math.min(H + extraH(), Math.max(taskbar.on() ? 30 : 100, h)); // en la barra, cerrada mide lo que la barra
  if (mini || drag || !win || win.isDestroyed()) return;
  const edge = dockState().edge;
  if (edge !== "top" && edge !== "bottom") return; // a los lados y flotando la ventana tiene tamaño fijo
  const b = win.getBounds();
  if (b.height !== px(winH)) win.setBounds(dockBounds());
});

// Zonas tocables (la nube y las cajas visibles), en coordenadas de la ventana.
let hitRects = [];
let cursorOver = false; // ¿el cursor está sobre una parte tocable de Nimbo? (lo actualiza el bucle del cursor)
ipcMain.on("hit-rects", (_e, rects) => {
  if (Array.isArray(rects)) hitRects = rects.filter((r) => [r?.x, r?.y, r?.w, r?.h].every(Number.isFinite));
});

// Modo fantasma: doble clic en Nimbo → queda al 30 % y los clics pasan a lo que hay debajo (la X de una pestaña que tapaba), por 30 s
// o hasta que toques su icono junto al reloj. El bucle del cursor ve `ghostTimer` y deja la ventana transparente a los clics.
let ghostTimer = null;
function ghost(on) {
  clearTimeout(ghostTimer);
  ghostTimer = on ? setTimeout(() => ghost(false), 30_000) : null;
  if (win && !win.isDestroyed()) win.webContents.send("ghost", on);
}
ipcMain.on("ghost", () => ghost(true));

// Cambiar el tamaño desde la esquina de la isla (el agarre #grip), como una ventana: a lo ancho (X) y a lo alto (Y) por separado
// (`size`: xw = px de la página que se suman al ancho de la isla abierta y de la barra; ph = alto del panel abierto, 0 = según su contenido). Con Ctrl: todo parejo (`scale`, zoom).
// La esquina sigue al mouse: la isla crece hacia ambos lados según dónde esté anclada, por eso X se multiplica por `kx`.
let resizing = null; // { since, timer, zoom, kx, sx, s0, xw0, ph0, hc, x, y }
function setScale(v) {
  v = clampScale(v);
  if (v === scale || !win || win.isDestroyed()) return;
  scale = v;
  win.webContents.setZoomFactor(scale);
  win.webContents.send("in-bar", inBarH()); // el alto de la barra en px de la página cambia con el zoom
  placeWindow();
}
function setSize(next) {
  next = clampSize({ ...size, ...next });
  if (next.xw === size.xw && next.bw === size.bw && next.ph === size.ph) return;
  size = next;
  if (!win || win.isDestroyed()) return;
  win.webContents.send("size", size);
  placeWindow();
}
function stepResize() {
  const r = resizing;
  if (!r || !win || win.isDestroyed()) return;
  if (Date.now() - r.since > 30_000) return endResize(); // ningún arrastre dura medio minuto (si se perdió el "soltar")
  const p = screen.getCursorScreenPoint();
  const dx = (p.x - r.x) * r.sx, dy = (p.y - r.y) * (dockState().edge === "bottom" ? -1 : 1); // + = hacia afuera de la isla
  if (r.zoom) return setScale(r.s0 * (1 + (Math.abs(dx) > Math.abs(dy) ? dx : dy) / 160));
  // Abierto: ancho (xw) y alto (ph) del panel. Cerrado: el largo de la barra (bw: más programas y texto).
  if (r.ph0) setSize({ xw: r.xw0 + (dx * r.kx) / scale, ph: r.ph0 + dy / scale });
  else setSize({ bw: r.bw0 + (dx * r.kx) / scale });
  // Cerrado no hay panel que estirar: hacia abajo agranda a Nimbo entero (la esquina baja lo que crece la isla: alto × cambio de zoom).
  if (!r.ph0 && r.hc) setScale(r.s0 + dy / r.hc);
}
function endResize() {
  if (!resizing) return;
  clearInterval(resizing.timer);
  resizing = null;
  prefs.scale = scale;
  prefs.size = size;
  savePrefs();
  if (win && !win.isDestroyed()) win.webContents.send("resize-done");
}
ipcMain.on("resize-start", (_e, o) => {
  if (mini || drag || resizing || !win || win.isDestroyed()) return;
  const c = screen.getCursorScreenPoint();
  const d = dockState();
  // Cuánto se mueve la esquina por cada px que crece la isla: arriba/abajo la isla está anclada en `pos` (al centro se reparte a los dos
  // lados: la esquina avanza la mitad); flotando, siempre al centro; a los lados, pegada al borde.
  const f = d.edge === "float" ? 0.5 : d.edge === "top" || d.edge === "bottom" ? d.pos : o?.left ? 1 : 0; // a los lados: k = 1
  const kx = 1 / Math.max(0.5, o?.left ? f : 1 - f);
  resizing = { since: Date.now(), zoom: o?.ctrl === true, kx, sx: o?.left ? -1 : 1, s0: scale, xw0: size.xw, bw0: size.bw, ph0: Number(o?.h0) || 0, hc: Number(o?.hc) || 0, x: c.x, y: c.y }; // h0: alto del panel abierto al empezar (0 = cerrado)
  resizing.timer = setInterval(stepResize, 16);
  windows.watchLeft(); // si la página pierde el "soltar", el botón izquierdo de verdad lo termina
  win.setIgnoreMouseEvents(false);
});
ipcMain.on("resize-end", endResize);
ipcMain.on("scale-reset", () => { // doble clic en el agarre: tamaño normal
  endResize();
  setScale(1);
  setSize({ xw: 0, bw: 0, ph: 0 });
  prefs.scale = 1;
  prefs.size = size;
  savePrefs();
});

// Modo mini (para jugar): Nimbo se encoge en una esquina y sigue reaccionando,
// pero sin sonidos ni tarjetas; los permisos se preguntan en la terminal.
let mini = false;
const prefsFile = path.join(app.getPath("userData"), "prefs.json");
// name: cómo te saluda · vault: carpeta de notas que el orquestador puede leer (opcional) ·
// whatsappRead: leer y resumir notificaciones de WhatsApp (apagado hasta que lo actives).
let prefs = { corner: "top-right", theme: "jarvis", pos: 0.5, name: "", vault: "", whatsappRead: false, waModel: "", onboarded: false,
  // Voz: "speak" es el interruptor; "ttsUrl", el servicio de texto a voz (ver tts.js). Sin dirección no hay voz.
  speak: false, ttsUrl: "",
  // Spotify con Premium (opcional): el Client ID de TU app de developer.spotify.com (ver spotify-api.js).
  spotifyClientId: "",
  // Entrenador de entrevistas: modelo de tu claude ("" = haiku, el más barato; "sonnet" para un entrenador más exigente).
  interviewModel: "sonnet",
  // Correo (mail.js): Nimbo revisa tu Gmail con el conector de tu claude. Apagado hasta que lo actives en Conexiones.
  mailRead: false,
  // Avisos al celular por Telegram (alerts.js): qué categorías mandan aviso y si solo cuando estás lejos del PC.
  telegramAlerts: { claude: true, reminders: true, mail: true, whatsapp: false, onlyAway: true },
  // Otras IAs en el chat (ai.js): cuál se usa ("claude", "ollama", "gemini", "openai") y, si quieres, el modelo de cada una.
  chatProvider: "claude", aiModels: {},
  // Modelo del chat de Nimbo, en la isla y en Telegram ("sonnet" por defecto; "" = el que use tu claude, normalmente el más caro; "haiku" gasta aún menos).
  chatModel: "sonnet",
  // Telegram (opcional): la cuenta vinculada (0 = ninguna). El token del bot NO va aquí: va cifrado en telegram.bin.
  telegramChat: 0,
  // Plan del día (ver plan.js): dónde está, y la fecha del último plan que ya te mostró.
  planRepo: "", planBranch: "", planFile: "", planSeen: "" };
// Tus ajustes nunca se pierden por un archivo dañado (el 2026-10-26 un prefs.json guardado con BOM no se pudo leer, Nimbo arrancó de fábrica y al
// guardar borró el modo barra, las ancladas y «Oye Nimbo»): se tolera el BOM, cada arranque bueno deja una copia (prefs.json.bak) y, si el archivo
// no se puede leer, se aparta como prefs.json.roto-<hora> y se usa la copia.
const readPrefs = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^﻿/, ""));
// Al encender el PC, el archivo puede estar ocupado un momento (antivirus, indexador, OneDrive): se reintenta hasta ~3 s antes de
// usar la copia. Antes, un fallo aquí dejaba a Nimbo con los ajustes de fábrica SIN avisar (pasó: sin barra de tareas al encender).
let prefsFrom = "fábrica";
for (let i = 0; i < 12 && prefsFrom === "fábrica"; i++) {
  try { prefs = { ...prefs, ...readPrefs(prefsFile) }; prefsFrom = "prefs.json"; } catch (e) {
    if (e.code === "ENOENT") break; // no existe: primera vez
    if (i < 11) { const until = Date.now() + 250; while (Date.now() < until); } // espera corta (es el arranque: no hay nada más corriendo)
  }
}
if (prefsFrom === "prefs.json") { try { fs.copyFileSync(prefsFile, prefsFile + ".bak"); } catch {} }
else {
  if (fs.existsSync(prefsFile)) try { fs.copyFileSync(prefsFile, `${prefsFile}.roto-${Date.now()}`); } catch {}
  try { prefs = { ...prefs, ...readPrefs(prefsFile + ".bak") }; prefsFrom = "prefs.json.bak"; } catch {}
}
// Registro del arranque (arranque.log, solo en tu PC): de dónde salieron los ajustes y cualquier error que tumbe algo. Para entender
// lo que pasa al encender el PC, cuando nadie está mirando.
const BOOT_LOG = path.join(app.getPath("userData"), "arranque.log");
function bootLog(line) {
  try {
    const old = fs.existsSync(BOOT_LOG) ? fs.readFileSync(BOOT_LOG, "utf8").split(/\r?\n/).filter(Boolean).slice(-299) : [];
    fs.writeFileSync(BOOT_LOG, [...old, `${new Date().toISOString()} ${line}`].join("\n") + "\n");
  } catch {}
}
bootLog(`arranque v${app.getVersion()} · ajustes de ${prefsFrom} · barra ${prefs.taskbarMode === true ? "sí" : "no"} · lleva ${Math.round(require("os").uptime())} s encendido el PC`);
process.on("uncaughtException", (e) => bootLog(`ERROR: ${String(e?.stack ?? e).split("\n").slice(0, 3).join(" | ")}`));
process.on("unhandledRejection", (e) => bootLog(`PROMESA RECHAZADA: ${String(e?.stack ?? e).split("\n").slice(0, 2).join(" | ")}`));
W = prefs.taskbarMode === true ? 640 : 440;
// Tamaño de Nimbo (prefs.scale): se agranda o achica arrastrando la esquina de la isla. Es el zoom de la página y la ventana crece igual;
// la página sigue midiendo todo en sus px de siempre (W, winH, hit-rects y el cursor van en esos px; aquí se multiplican por `scale`).
const SCALE_MIN = 0.7, SCALE_MAX = 1.6;
const clampScale = (v) => Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, Number(v) || 1)) * 100) / 100;
let scale = clampScale(prefs.scale);
const px = (v) => Math.round(v * scale);
// Lo que estiraste desde la esquina (px de la página): xw se suma al ancho de la isla abierta y de la barra; ph es el alto del panel abierto
// (0 = el de siempre, según lo que muestre). extraH = cuánto más alto que el máximo de siempre (550) puede quedar: la ventana crece eso.
const lim = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, Number(v) || 0)));
const clampSize = (s) => ({ xw: lim(s?.xw, -60, 420), bw: lim(s?.bw, -60, 600), ph: Number(s?.ph) > 0 ? lim(s.ph, 160, 900) : 0 });
const extraW = () => Math.max(size.xw, size.bw); // la ventana es tan ancha como lo más ancho (el panel o la barra)
const extraH = () => Math.max(0, size.ph - 550);
let size = clampSize(prefs.size);
let corner = prefs.corner;
// Se escribe en un archivo aparte y se cambia de nombre: si el PC se apaga a mitad, prefs.json queda entero (el viejo o el nuevo).
const savePrefs = () => {
  const data = JSON.stringify({ ...prefs, corner });
  try { fs.writeFileSync(prefsFile + ".tmp", data); fs.renameSync(prefsFile + ".tmp", prefsFile); } catch { fs.writeFileSync(prefsFile, data); }
};
// Idioma: el elegido en el menú (prefs.lang) o, si no, el de Windows. Los textos están en
// español en el código; i18n.js trae el inglés.
const lang = () => (["es", "en"].includes(prefs.lang) ? prefs.lang : app.getLocale().toLowerCase().startsWith("es") ? "es" : "en");
const t = (s, ...a) => translator(lang())(s, ...a);
const pageUrl = () => `nimbo://app/src/renderer/index.html?lang=${lang()}`;
const MINI_W = 100;
const MINI_H = 60;
const MARGIN = 8;

// --- Dónde vive Nimbo (prefs.dock): pegado a un borde (arriba, abajo, izquierda, derecha) de cualquier pantalla, o flotando ---
// { edge, display (id de la pantalla), pos (0…1 a lo largo del borde), x, y (flotando: el centro de arriba de la isla) }.
const EDGES = ["top", "bottom", "left", "right", "float"];
const SIDE_W = 440, SIDE_H = 640; // a los lados: la ventana es vertical
const FLOAT_W = 440, FLOAT_H = 580, BAR_H_FLOAT = 110; // BAR_H_FLOAT: la isla flotando cerrada (Nimbo + sus programas) // abierta mide hasta 550 + 14 de margen arriba
function dockState() {
  const d = prefs.dock ?? {};
  return { edge: EDGES.includes(d.edge) ? d.edge : "top", display: d.display, pos: Number.isFinite(d.pos) ? d.pos : Number(prefs.pos) || 0.5, x: d.x, y: d.y };
}
const displayOf = (d) => screen.getAllDisplays().find((s) => s.id === d.display) ?? screen.getPrimaryDisplay();
function dockBounds() {
  const d = dockState();
  const a = displayOf(d).workArea;
  const clampIn = (v, from, len, size) => Math.round(Math.min(from + len - size, Math.max(from, v)));
  // Contra una esquina la ventana se corre 14 px hacia afuera de la pantalla (esa franja es transparente: son las "orejas" de la isla),
  // así la isla queda pegada al borde de verdad.
  const w = px(W + extraW()), h = px(winH), sideW = px(SIDE_W + extraW()), floatW = px(FLOAT_W + extraW()), floatH = px(FLOAT_H + extraH());
  // En la barra de Nimbo, la hora y los íconos del sistema (a la derecha) no son de Nimbo: se mueve en lo que queda
  const aw = d.edge === "bottom" && taskbar.on() ? a.width - taskbar.sysW() : a.width;
  const rowX = () => Math.round(a.x + d.pos * (aw - w) + (d.pos <= 0.03 ? -px(14) : d.pos >= 0.97 && aw === a.width ? px(14) : 0));
  if (d.edge === "top") return { x: rowX(), y: a.y, width: w, height: h };
  // Con la barra de Nimbo puesta la isla vive DENTRO de ella: pegada al borde de la pantalla (la franja de la barra ya no es área de trabajo)
  if (d.edge === "bottom") { const s = taskbar.on() ? displayOf(d).bounds : a; return { x: rowX(), y: s.y + s.height - h, width: w, height: h }; }
  const sideH = Math.min(px(SIDE_H + extraH()), a.height);
  if (d.edge === "left") return { x: a.x, y: Math.round(a.y + d.pos * (a.height - sideH)), width: sideW, height: sideH };
  if (d.edge === "right") return { x: a.x + a.width - sideW, y: Math.round(a.y + d.pos * (a.height - sideH)), width: sideW, height: sideH };
  // Flotando solo la isla tiene que caber: la ventana (casi toda transparente) puede salirse por abajo. Si tenía que caber entera, agrandar a Nimbo lo subía.
  return { x: clampIn((d.x ?? a.x + a.width / 2) - floatW / 2, a.x, a.width, floatW), y: clampIn((d.y ?? a.y + 40) - px(14), a.y, a.height, px(BAR_H_FLOAT)), width: floatW, height: floatH };
}
function setDock(d) {
  prefs.dock = { edge: d.edge, display: displayOf(d).id, pos: Number.isFinite(d.pos) ? d.pos : 0.5, x: d.x, y: d.y };
  savePrefs();
  taskbar.sync();
  desk.sync();
  if (!win || win.isDestroyed() || mini) return;
  placeWindow();
  win.webContents.send("dock", d.edge);
  win.webContents.send("anchor", dockState().pos);
}
// ¿Cerca de qué borde está el cursor? (70 px; "" = lejos de todos: flotando)
function snapEdge(p) {
  // Como barra de tareas, la franja de abajo es de la barra de Nimbo: soltarlo ahí (también en las esquinas) lo deja dentro de ella.
  // (0.9.57: en la esquina ganaba el borde lateral, Nimbo quedaba «a la izquierda» y la barra desaparecía.)
  const full = screen.getDisplayNearestPoint(p).bounds;
  if (process.platform === "win32" && prefs.taskbarMode === true && full.y + full.height - p.y < 70) return "bottom";
  const a = screen.getDisplayNearestPoint(p).workArea;
  const near = [["top", p.y - a.y], ["bottom", a.y + a.height - p.y], ["left", p.x - a.x], ["right", a.x + a.width - p.x]].filter(([, dist]) => dist < 70).sort((x, y) => x[1] - y[1]);
  return near[0]?.[0] ?? "";
}
function placeWindow() {
  const { workArea: a } = screen.getPrimaryDisplay();
  if (!mini) {
    win.setBounds(dockBounds());
    taskbar.setSlot(slotOf(win.getBounds())); // los íconos de la barra le hacen campo a Nimbo
    return;
  }
  const [v, h] = corner.split("-");
  win.setBounds({
    x: h === "left" ? a.x + MARGIN : a.x + a.width - px(MINI_W) - MARGIN,
    y: v === "top" ? a.y + MARGIN : a.y + a.height - px(MINI_H) - MARGIN,
    width: px(MINI_W),
    height: px(MINI_H),
  });
}

function setMini(on) {
  mini = on;
  taskbar.sync();
  syncWake(); // jugando no escucha
  if (mini) pending?.finish("");
  else {
    if (prefs.whatsappRead === true) wa.poke(); // lo que llegó mientras jugabas
    checkPlan();
  }
  win.webContents.send("mini", mini);
  placeWindow();
}
ipcMain.on("toggle-mini", () => setMini(!mini));

// --- Chat + orquestador: usa tu Claude Code, sin API key aparte ---
const CHAT_DIR = path.join(app.getPath("userData"), "chat");
// La API de Claude (opcional, con tu clave de la Consola): motor alterno para el chat y los resúmenes de WhatsApp. La clave vive cifrada en ai-keys.bin (id "anthropic").
const claudeApi = createClaudeApi({ getKey: () => aiLoad().anthropic ?? "" });
const orchestrator = createOrchestrator(CHAT_DIR, { vault: prefs.vault, lang, plan: () => plan, model: () => prefs.chatModel, engine: () => prefs.engine, claudeApi });

// --- Plan del día: se lee al arrancar y cada 30 min; si trae fecha nueva, la isla lo anuncia ---
let plan = null; // el último plan leído (ya validado) o null
const planView = (fresh) => (plan ? { ...plan, say: planSpeech(plan, t), fresh } : null);
async function checkPlan() {
  if (!prefs.planRepo) return;
  plan = await readPlan(prefs);
  if (!win || win.isDestroyed()) return;
  // "Nuevo" = un plan con fecha que aún no te mostró. En modo mini no se anuncia (ni se da por
  // visto): se anuncia al salir de mini.
  const fresh = !!plan && plan.fecha !== prefs.planSeen && !mini;
  if (fresh) { prefs.planSeen = plan.fecha; savePrefs(); }
  win.webContents.send("plan", planView(fresh));
}
// A pedido ("dame el plan de hoy"): lo trae de nuevo por si salió uno más reciente.
ipcMain.handle("plan", async () => {
  if (prefs.planRepo) plan = await readPlan(prefs);
  return planView(false);
});
// --- Recordatorios: el orquestador los crea/cierra desde el chat; aquí se guardan y se avisan ---
const reminders = createReminders(path.join(app.getPath("userData"), "reminders.json"));
const remindersChanged = () => win?.webContents.send("reminders", reminders.pending());
ipcMain.handle("reminders", () => reminders.pending());
ipcMain.on("reminder-done", (_e, id) => { reminders.complete(String(id)); remindersChanged(); });
ipcMain.on("reminder-snooze", (_e, id, min) => { reminders.snooze(String(id), Math.min(Math.max(Number(min) || 10, 1), 1440)); remindersChanged(); });
// Cada 15 s: lo que venció avisa en la isla y con una notificación de Windows (se ve aunque
// Nimbo esté en mini o estés jugando).
function checkReminders() {
  for (const r of reminders.takeDue()) {
    taskbar?.closeStart?.();
    win?.webContents.send("reminder", r);
    alerts.notify("reminders", t("⏰ Recordatorio: {0}", r.text));
    if (Notification.isSupported()) new Notification({ title: t("Nimbo · recordatorio"), body: r.text, silent: mini }).show();
  }
}

// Un solo `ask` a la vez: la isla y Telegram hablan con la MISMA conversación, y dos a la vez la bifurcarían.
let askChain = Promise.resolve();
async function doAsk(msg) {
  const r = await orchestrator.ask(msg, { reminders: reminders.pending() });
  const added = (r.reminders ?? []).map((x) => reminders.add(x)).filter(Boolean);
  for (const id of r.complete ?? []) reminders.complete(String(id));
  if (added.length || r.complete?.length) remindersChanged();
  return { ...r, added };
}
const askNimbo = (msg) => (askChain = askChain.then(() => doAsk(msg), () => doAsk(msg)));
// --- Otras IAs (ai.js): Ollama local, Gemini, OpenAI. Solo conversación; los adjuntos y las herramientas son de Claude. ---
const aiKeysFile = path.join(app.getPath("userData"), "ai-keys.bin");
let aiKeys; // undefined = aún no se leyó del disco
const aiLoad = () => {
  if (aiKeys === undefined) { try { aiKeys = JSON.parse(safeStorage.decryptString(fs.readFileSync(aiKeysFile))); } catch { aiKeys = {}; } }
  return aiKeys;
};
const aiSave = () => {
  try {
    if (Object.keys(aiLoad()).length && safeStorage.isEncryptionAvailable()) fs.writeFileSync(aiKeysFile, safeStorage.encryptString(JSON.stringify(aiKeys)));
    else fs.rmSync(aiKeysFile, { force: true });
  } catch {}
};
const ai = createAi({ getKey: (id) => aiLoad()[id] ?? "", models: () => prefs.aiModels ?? {} });
const aiHistory = new Map(); // id → mensajes de la conversación con esa IA (solo en memoria)
// Ollama según el sistema: Windows (ollama app.exe), macOS (Ollama.app) o Linux (el comando `ollama`).
const ollamaWhere = () => ollamaLocations({ env: process.env });
const ollamaInstalled = () => { const o = ollamaWhere(); return !!o.path && (o.kind === "cli" ? true : fs.existsSync(o.path)); };
function openOllama() {
  const o = ollamaWhere();
  if (!ollamaInstalled()) return;
  if (o.kind === "file") shell.openPath(o.path);
  else if (o.kind === "app") execFile("open", ["-a", "Ollama"], () => {});
  else require("child_process").spawn(o.path, ["serve"], { detached: true, stdio: "ignore" }).unref();
}
let aiPull = null; // la descarga del modelo recomendado en curso: { percent, controller }
async function aiState() {
  const st = await ai.status();
  const providers = [{ id: "claude", label: "Claude" }, ...st.providers];
  return { installed: ollamaInstalled(), recommended: RECOMMENDED, pull: aiPull ? { percent: aiPull.percent } : null, providers, current: providers.some((p) => p.id === prefs.chatProvider) ? prefs.chatProvider : "claude", ollama: st.ollama, keyed: { ...st.keyed, anthropic: !!aiLoad().anthropic }, engine: prefs.engine === "api" ? "api" : "" };
}
const aiSystem = () => `Eres Nimbo, el compañero de escritorio del usuario (una nube pequeña arriba de su pantalla). Responde en el idioma del usuario, claro y breve (máximo 4 frases salvo que pidan más). No tienes acceso a sus archivos, recordatorios, chats ni a internet: si te lo piden, dilo en una frase y sugiere cambiar a Claude en el selector del chat. Hoy es ${new Date().toLocaleDateString(lang() === "es" ? "es-CO" : "en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`;
async function askOther(provider, text) {
  const history = aiHistory.get(provider.id) ?? [];
  const r = await ai.chat(provider.id, history, text, aiSystem());
  if (r.error) {
    const why = { key: "{0} no aceptó la clave. Pégala de nuevo en Conexiones → Otras IAs.", limit: "{0} dice que llegaste a su límite. Espera un rato o cambia de IA.",
      model: "{0} no tiene el modelo que se necesita. Instálalo o revisa su nombre.", offline: "No pude conectarme con {0}." }[r.error] ?? "{0} no pudo responder.";
    return { text: t(why, provider.label), dispatch: [], added: [] };
  }
  aiHistory.set(provider.id, [...history, { role: "user", content: text }, { role: "assistant", content: r.text }].slice(-24));
  return { text: r.text, dispatch: [], added: [] };
}
// Los adjuntos (imágenes y archivos) y todo lo que usa herramientas son de Claude: con una de estas IAs elegida,
// un mensaje con adjuntos igual va a Claude.
ipcMain.handle("ask", async (_e, msg) => {
  if (!msg?.images?.length && !msg?.files?.length && prefs.chatProvider && prefs.chatProvider !== "claude") {
    const st = await aiState();
    const provider = st.providers.find((p) => p.id === st.current);
    if (provider && provider.id !== "claude") return askOther(provider, String(msg?.text ?? ""));
  }
  return askNimbo(msg);
});
ipcMain.on("ask-cancel", () => orchestrator.cancel());
ipcMain.handle("ai-providers", () => aiState());
ipcMain.on("ai-select", async (_e, id) => {
  if ((await aiState()).providers.some((p) => p.id === String(id))) { prefs.chatProvider = String(id); savePrefs(); }
});
// --- Encargos a otra IA (delegate.js): Claude propone, tú decides en la tarjeta. "Abrir en Gemini" copia el encargo y abre su web
// (sirve con tu cuenta/licencia, sin clave); "Generar aquí" usa tu clave de Gemini y guarda las imágenes en Imágenes\Nimbo. ---
const imagesDir = () => path.join(app.getPath("pictures"), "Nimbo");
ipcMain.on("delegate-open", (_e, d) => {
  const [x] = cleanDelegates([d]);
  if (!x) return;
  clipboard.writeText(x.prompt);
  shell.openExternal("https://gemini.google.com/app");
});
ipcMain.handle("delegate-run", async (_e, d) => {
  const [x] = cleanDelegates([d]);
  if (!x) return { error: "fail" };
  if (x.kind === "text") {
    const r = await ai.chat("gemini", [], x.prompt, "Haz exactamente lo que se pide, en el idioma del encargo, sin preámbulos.");
    return r.error ? { error: r.error } : { kind: "text", text: r.text };
  }
  const r = await ai.image(x.prompt);
  if (r.error) return { error: r.error };
  try {
    fs.mkdirSync(imagesDir(), { recursive: true });
    const file = path.join(imagesDir(), imageFileName(r.mime));
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    return { kind: "image", mime: r.mime, data: r.data, file };
  } catch { return { error: "fail" }; }
});
ipcMain.on("delegate-show", (_e, file) => { if (insideDir(file, imagesDir())) shell.showItemInFolder(path.resolve(String(file))); });
// --- Correo (opcional, mail.js): tu Gmail por el conector de tu claude, solo lectura. SOLO cuando lo pides (botón ✉, chat o /correo). ---
const mail = createMail(path.join(app.getPath("userData"), "mail.json"));
async function refreshMail({ quiet = false } = {}) {
  win?.webContents.send("mail-busy", true);
  let r;
  try { r = await mail.refresh(); } finally { win?.webContents.send("mail-busy", false); }
  win?.webContents.send("mail", { on: prefs.mailRead === true, ...mail.cached() });
  // A tu celular solo llegan los importantes nuevos (la primera vez, al activar, no: ya los ves en la isla).
  if (r?.ok && !quiet) for (const e of r.fresh.slice(0, 3)) alerts.notify("mail", t("✉️ Correo de {0}: {1}", e.from, e.subject));
  return r;
}
ipcMain.handle("mail", () => ({ on: prefs.mailRead === true, ...mail.cached() }));
ipcMain.on("mail-refresh", () => { if (prefs.mailRead === true) refreshMail(); });
ipcMain.on("mail-open", (_e, id) => { const url = threadUrl(id); if (url) shell.openExternal(url); });
// --- Telegram (opcional, telegram.js): hablar con Nimbo desde el celular. El token del bot va cifrado por Windows. ---
const telegramTokenFile = path.join(app.getPath("userData"), "telegram.bin");
let telegramToken; // undefined = aún no se leyó del disco
const telegramSaveToken = (value) => {
  telegramToken = "";
  try {
    if (value && safeStorage.isEncryptionAvailable()) { fs.writeFileSync(telegramTokenFile, safeStorage.encryptString(value)); telegramToken = value; }
    else fs.rmSync(telegramTokenFile, { force: true });
  } catch {}
};
async function telegramReply(text) {
  if (/^\/(start|help|ayuda)\b/i.test(text)) return t("Soy Nimbo. Escríbeme como en el chat de la isla. /plan te da el plan de hoy. /pendiente <texto> anota un pendiente (aunque mi PC esté apagado, lo anoto al encender), /pendientes los lista /hecho <n> marca uno y /correo te dice qué correos importan.");
  if (/^\/correo\b/i.test(text)) {
    if (prefs.mailRead !== true) return t("El correo está apagado: actívalo en Conexiones de Nimbo.");
    if (!(Date.now() - Date.parse(mail.cached().at || 0) < 30 * 60_000)) await refreshMail({ quiet: true }); // la lista tiene más de 30 min: se revisa
    const list = mail.cached().emails;
    const important = list.filter((e) => e.important);
    return list.length ? `${t("✉ {0} sin leer ({1} importantes):", list.length, important.length)}\n${[...important, ...list.filter((e) => !e.important)].slice(0, 8).map((e) => `${e.important ? "★" : "•"} ${e.from}: ${e.summary || e.subject}`).join("\n")}` : t("No tienes correos sin leer. 📭");
  }
  const note = parseInbox(text);
  if (note !== null) {
    if (!note) return t("Escribe /pendiente seguido de lo que quieras anotar.");
    reminders.add({ text: note, due: "" });
    remindersChanged();
    return t("Anotado ✔ ({0} pendientes): {1}", reminders.pending().length, note);
  }
  if (/^\/pendientes\b/i.test(text)) {
    const list = reminders.pending();
    return list.length ? `${t("Tus pendientes:")}\n${list.map((r, i) => `${i + 1}. ${r.text}${r.due ? " ⏰" : ""}`).join("\n")}` : t("No tienes pendientes. 🎉");
  }
  const done = /^\/hecho\s+(\d{1,3})\b/i.exec(text);
  if (done) {
    const target = reminders.pending()[Number(done[1]) - 1];
    if (!target) return t("No encuentro el pendiente {0}.", done[1]);
    reminders.complete(target.id);
    remindersChanged();
    return t("Hecho ✔: {0}", target.text);
  }
  if (/^\/plan\b/i.test(text)) {
    if (prefs.planRepo) plan = await readPlan(prefs);
    return plan ? [planSpeech(plan, t), ...plan.proyectos.filter((p) => p.propuesta).slice(0, 8).map((p) => `• ${p.nombre}: ${p.propuesta.titulo}`)].join("\n") : t("No tengo el plan de hoy: no está configurado, no hay conexión o todavía no ha salido.");
  }
  const r = await askNimbo({ text });
  let out = r.text || t("(sin respuesta)");
  if (r.added?.length) out += `\n\n⏰ ${r.added.map((x) => x.text).join(" · ")}`;
  // Los encargos para otros chats NO se envían desde aquí: hay que confirmarlos en la isla.
  if (r.delegate?.length) out += `

${t("Propuse {0} encargo(s) para Gemini; ábrelos en Nimbo para decidir.", r.delegate.length)}`;
  if (r.dispatch?.length) out += `\n\n${t("Tengo {0} encargo(s) para otros chats; no se envían desde Telegram, confírmalos en Nimbo:", r.dispatch.length)}\n${r.dispatch.map((d) => `• ${d.title || d.project}`).join("\n")}`;
  return out;
}
const telegram = createTelegram({
  token: () => {
    if (telegramToken === undefined) { try { telegramToken = safeStorage.decryptString(fs.readFileSync(telegramTokenFile)); } catch { telegramToken = ""; } }
    return telegramToken;
  },
  chatId: () => Number(prefs.telegramChat) || 0,
  setChatId: (id) => { prefs.telegramChat = id; savePrefs(); },
  onMessage: telegramReply,
  // Las notas /pendiente que le mandaste con el PC apagado se anotan al encender (lo demás se descarta).
  onBacklog: async (notes) => {
    const added = notes.map((x) => parseInbox(x)).filter(Boolean).map((x) => reminders.add({ text: x, due: "" })).filter(Boolean);
    remindersChanged();
    return added.length ? `${t("Estaba apagado y anoté {0} pendiente(s) que me mandaste:", added.length)}\n${added.map((r) => `• ${r.text}`).join("\n")}` : "";
  },
  texts: () => ({ welcome: t("¡Listo! Ya estás vinculado con Nimbo. Escríbeme lo que quieras."), failed: t("No pude responder. Revisa Nimbo en tu PC."), backlog: t("Estaba apagado: ignoré tus mensajes anteriores. Reenvía lo que sea importante.") }),
  onChange: () => win?.webContents.send("telegram", telegram.status()),
});
app.on("before-quit", () => telegram.stop());
const alertCfg = () => ({ claude: true, reminders: true, mail: true, whatsapp: false, onlyAway: true, ...(prefs.telegramAlerts ?? {}) });
const alerts = createAlerts({ send: (text) => telegram.notify(text), enabled: (k) => alertCfg()[k] === true, idle: () => powerMonitor.getSystemIdleTime(), t });
ipcMain.handle("dispatch", (_e, id, prompt) => orchestrator.dispatch(String(id), String(prompt)));
// --- Celular (remote-api.js): Nimbo en el iPhone, por el puente del asistente. Solo 127.0.0.1 y con su token. ---
const remote = createRemoteApi({
  diag: () => ({ version: app.getVersion(), file: __filename, cwd: process.cwd(), userData: app.getPath("userData"), appData: process.env.APPDATA, exec: process.execPath, argv: process.argv, bootLog: BOOT_LOG, pid: process.pid, uptime: process.uptime(),
    lastLog: (() => { try { return fs.readFileSync(BOOT_LOG, "utf8").trim().split(/\r?\n/).pop(); } catch (e) { return "ERR " + e.code; } })() }),
  tokenFile: path.join(app.getPath("userData"), "remote-token"),
  ask: askNimbo,
  dispatch: (id, prompt) => orchestrator.dispatch(String(id), String(prompt)),
  reminders,
  remindersChanged,
  permission: () => pending && { id: pending.remoteId, payload: pending.payload },
  decide: (id, decision) => { if (pending?.remoteId === id) pending.finish(decision); },
  idle: () => powerMonitor.getSystemIdleTime(),
});

// --- GitHub: notificaciones con la sesión que ya tiene `gh` (Nimbo no guarda claves) ---
function pollGithub() {
  execFile("gh", ["api", "notifications", "--jq", "[.[] | {title: .subject.title, repo: .repository.full_name}]"],
    { windowsHide: true, timeout: 20_000 }, (err, out) => {
      if (err || !win || win.isDestroyed()) return; // sin gh o sin sesión: no se muestra nada
      try { win.webContents.send("github", JSON.parse(out)); } catch {}
    });
}
ipcMain.on("open-github", () => shell.openExternal("https://github.com/notifications"));
// Abre enlaces de tarjetas o notificaciones: solo https de trello.com y github.com.
ipcMain.on("open-url", (_e, url) => {
  try {
    const u = new URL(String(url));
    if (u.protocol === "https:" && ["trello.com", "github.com"].includes(u.hostname)) shell.openExternal(u.href);
  } catch {}
});

// --- WhatsApp de escritorio, solo lectura (ver whatsapp.js) ---
// Chats sin leer (título de la ventana) + quién escribió y qué es urgente (notificaciones de
// Windows clasificadas por tu claude, sin herramientas). No toca la sesión ni envía nada.
let whatsapp = null; // { running, access, count, chats, headline }
const wa = createWhatsapp({
  rulesFile: path.join(app.getPath("userData"), "whatsapp-reglas.txt"),
  seenFile: path.join(app.getPath("userData"), "whatsapp-vistos.json"), // solo números de notificación, sin texto
  lang,
  model: () => prefs.waModel, // "" automático · "claude" · o un modelo de Ollama
  api: { active: () => prefs.engine === "api" && claudeApi.has(), ask: ({ system, user, schema }) => claudeApi.structured({ model: HAIKU, system, schema, messages: [{ role: "user", content: user }], maxTokens: 3000 }) },
  onError: (code) => win?.webContents.send("ai-error", t(code === "key" ? "La clave de la API de Claude no sirve. Pégala de nuevo en Conexiones → Otras IAs."
    : code === "billing" ? "A la API de Claude se le acabaron los créditos. Cambia a «Suscripción» en el menú → Motor de Nimbo."
    : code === "limit" ? "La API de Claude dice que vas muy rápido o está saturada. Espera un momento y vuelve a intentar."
    : code === "offline" ? "No pude conectarme con la API de Claude." : "La API de Claude no pudo resumir los mensajes de WhatsApp.")),
  paused: () => mini,
  // Los resúmenes gastan: solo se hacen cuando abres WhatsApp en Nimbo (prefs.whatsappAuto = true vuelve a resumir cada mensaje al llegar).
  auto: () => prefs.whatsappAuto === true,
  onChange(state, alert) {
    whatsapp = state;
    if (!win || win.isDestroyed()) return;
    win.webContents.send("whatsapp", state, alert);
    // Lo urgente también sale como notificación de Windows: se ve en mini o jugando.
    if (alert) alerts.notify("whatsapp", t("WhatsApp urgente · {0}", alert.name)); // apagado por defecto; solo el nombre del chat
    if (alert && Notification.isSupported()) new Notification({ title: t("WhatsApp urgente · {0}", alert.name), body: alert.summary }).show();
  },
});
let waChild = null;
function watchWhatsapp() {
  waChild?.kill();
  waChild = wa.watch(prefs.whatsappRead === true);
}
app.on("before-quit", () => waChild?.kill());
// Tras una suspensión, el lector de notificaciones de Windows puede quedar sin respuesta: se vuelve a lanzar.
app.whenReady().then(() => powerMonitor.on("resume", () => setTimeout(watchWhatsapp, 3000)));
ipcMain.on("whatsapp-refresh", () => wa.refresh());
ipcMain.on("whatsapp-summarize", () => wa.summarize());
ipcMain.on("whatsapp-dismiss", () => wa.dismiss());
// Copiar la respuesta sugerida: Nimbo no escribe en WhatsApp, tú la pegas si te sirve.
ipcMain.on("copy", (_e, text) => clipboard.writeText(String(text ?? "").slice(0, 500)));

// --- Trello: a través de tu claude (conector de claude.ai), solo lectura; tableros 1 vez al día, tarjetas al tocar un tablero ---
const trello = createTrello(path.join(app.getPath("userData"), "trello.json"));
ipcMain.handle("trello", () => trello.cached());
// Lo que corre ahora: la lista de tableros (sola) y las tarjetas de UN tablero (al tocarlo). La página recibe
// qué consultas están en curso (`trello-busy`: lista de claves) y los datos nuevos al terminar cada una.
const trelloActive = new Set();
async function trelloJob(key, job) {
  if (trelloActive.has(key)) return;
  trelloActive.add(key);
  win?.webContents.send("trello-busy", [...trelloActive]);
  try { await job(); } finally {
    trelloActive.delete(key);
    win?.webContents.send("trello-busy", [...trelloActive]);
    win?.webContents.send("trello", trello.cached());
  }
}
const refreshTrello = () => trelloJob("boards", () => trello.refreshBoards());
ipcMain.on("trello-refresh", () => refreshTrello());
// La página solo puede pedir tableros de la lista que ya se conoce (nunca una dirección cualquiera).
ipcMain.on("trello-board", (_e, url) => { if (trello.hasBoard(String(url))) trelloJob(String(url), () => trello.refreshBoard(String(url))); });
// La lista de tableros corre sola una vez al día: si lo último que trajo tiene más de 20 h. "Actualizar"
// (botón o menú) la corre cuando quieras.
const TRELLO_MAX_AGE = 20 * 3600_000;
// Si falla (al encender Windows puede no haber red todavía: el 2026-10-13 la consulta del arranque no dejó nada),
// reintenta cada 15 min hasta 3 veces seguidas; después espera 6 h. Cada intento fallido casi no cuesta.
let trelloTried = 0;
let trelloTries = 0;
function refreshTrelloIfStale() {
  const at = Date.parse(trello.cached()?.at ?? "");
  if (Date.now() - (Number.isFinite(at) ? at : 0) < TRELLO_MAX_AGE) { trelloTries = 0; return; }
  const since = Date.now() - trelloTried;
  if (since < 10 * 60_000 || (trelloTries >= 3 && since < 6 * 3600_000)) return;
  if (since >= 6 * 3600_000) trelloTries = 0;
  trelloTried = Date.now();
  trelloTries++;
  refreshTrello();
}

// --- Spotify: busca tu claude (conector de claude.ai); la canción elegida se abre en tu app ---
// Con Premium y tu propia app de Spotify (opcional, spotify-api.js): la búsqueda es instantánea y la
// canción elegida suena. Lo único guardado es el token de renovación, cifrado por Windows (DPAPI,
// `safeStorage`): solo tu usuario de Windows en este equipo puede leerlo. Sin cifrado no se guarda.
// Tu Google (google.js): el ID de tu app va en prefs; su secreto y el token de renovación, cifrados por Windows en google.bin.
const googleFile = path.join(app.getPath("userData"), "google.bin");
let googleCreds; // { secret, refresh }
// Salud de las conexiones (health.js): Google, tu IA de WhatsApp. Antes un fallo aquí era invisible (Google estuvo 5 días caído, 2026-11).
const health = createHealth({ onChange: (c) => {
  if (win && !win.isDestroyed()) win.webContents.send("health", c);
  if (!c.ok && Notification.isSupported()) new Notification({ title: t("Nimbo perdió una conexión"), body: c.text, silent: mini }).show();
  bootLog(`conexión ${c.id}: ${c.ok ? "volvió" : "caída · " + c.text}`);
} });
const googleLost = () => health.set("google", false, t("Tu sesión de Google se cerró: vuelve a entrar en Opciones → Tu Google para que {0} y la agenda sigan funcionando.", neoName()));
let googleUnreadable = false; // google.bin existe pero no se pudo descifrar (pasó: la llave de Local State era otra)
const google = createGoogle({
  clientId: () => prefs.googleClientId,
  redirect: `http://127.0.0.1:${PORT}/google`,
  load() {
    if (googleCreds === undefined) {
      try { googleCreds = JSON.parse(safeStorage.decryptString(fs.readFileSync(googleFile))); }
      catch (e) { googleCreds = {}; if (e.code !== "ENOENT") { googleUnreadable = true; bootLog("google.bin no se pudo leer: " + String(e.message).slice(0, 80)); } }
    }
    return googleCreds;
  },
  save(v) {
    googleCreds = {};
    try {
      if ((v.secret || v.refresh) && safeStorage.isEncryptionAvailable()) { fs.writeFileSync(googleFile, safeStorage.encryptString(JSON.stringify(v))); googleCreds = v; }
      else fs.rmSync(googleFile, { force: true });
    } catch {}
  },
  open: (url) => { shell.openExternal(url); clipboard.writeText(url); },
  onLost: googleLost,
});
const neoName = () => String(prefs.instinctName || "").trim() || "Instinct"; // cómo le dices a tu IA de WhatsApp (ajuste)
// Instinct (instinct.js): Drive AVISA cuando Instinct escribe en «Para Nimbo» (por un tema de ntfy.sh con nombre aleatorio); nada revisa cada tanto.
const instinct = createInstinct({
  google, bridge: () => prefs.googleBridge, file: path.join(app.getPath("userData"), "instinct.json"),
  onHealth: (ok, why) => health.set("neo", ok, t("No puedo leer la carpeta de {0} en Drive ({1}). Lo sigo intentando cada minuto.", neoName(), why)),
  topic: () => { if (!/^nimbo-[a-f0-9]{32}$/.test(prefs.instinctTopic ?? "")) { prefs.instinctTopic = `nimbo-${require("crypto").randomBytes(16).toString("hex")}`; savePrefs(); } return prefs.instinctTopic; },
  onNew: async (pending, fresh) => {
    // Control remoto: las órdenes y las respuestas a sus códigos las atiende remote-neo (y salen de la pastilla)
    const mine = [];
    for (const f of fresh) {
      // Registro del control remoto (remoto.log, solo en tu PC): qué llegó y qué pasó, sin los textos.
      const handled = await remoteNeo.onItem(f).catch(async (e) => {
        remoteLog(`${f.tag}${f.ref ? " #" + f.ref : ""} → error: ${String(e?.message ?? e).slice(0, 160)}`);
        if (f.tag === "orden") await instinct.reply(t("No pude atender la orden por un error de Nimbo: {0}", String(e?.message ?? e).slice(0, 120))).catch(() => {});
        return f.tag === "orden"; // una orden con error no se queda en la pastilla como si nada
      });
      if (["orden", "respuesta"].includes(f.tag)) remoteLog(`${f.tag}${f.ref ? " #" + f.ref : ""} → ${handled ? "la atendió el control remoto" : prefs.remoteNeo === true ? "no era del control remoto" : "control remoto APAGADO"}`);
      if (handled) { instinct.done(f.id); mine.push(f.id); }
    }
    pending = instinct.pending();
    fresh = fresh.filter((f) => !mine.includes(f.id));
    if (!fresh.length) { if (win && !win.isDestroyed()) win.webContents.send("instinct", withQ(pending)); return; }
    if (win && !win.isDestroyed()) { win.webContents.send("instinct", withQ(pending)); win.webContents.send("instinct-new", fresh); }
    if (Notification.isSupported() && !mini) new Notification({ title: t("{0} anotó para Nimbo", neoName()), body: fresh.map((f) => `[${f.tag}] ${f.text}`).join("\n").slice(0, 200) }).show();
  },
});
// Cada [respuesta #pN] va con la pregunta que contesta (para verlas juntas)
const withQ = (list) => list.map((p) => (p.tag === "respuesta" ? { ...p, q: instinct.question(p.ref) } : p));
ipcMain.handle("instinct", () => withQ(instinct.pending()));
const REMOTE_LOG = path.join(app.getPath("userData"), "remoto.log");
function remoteLog(line) {
  try {
    const old = fs.existsSync(REMOTE_LOG) ? fs.readFileSync(REMOTE_LOG, "utf8").split(/\r?\n/).filter(Boolean).slice(-199) : [];
    fs.writeFileSync(REMOTE_LOG, [...old, `${new Date().toISOString()} ${line}`].join("\n") + "\n");
  } catch {}
}
// Control remoto por WhatsApp (remote-neo.js): apagado hasta que lo actives en Opciones → Avisos.
const remoteNeo = createRemoteNeo({
  enabled: () => prefs.remoteNeo === true && !!prefs.googleBridge?.para,
  ask: (text) => instinct.reply(text, true),
  say: (text) => instinct.reply(text, false),
  findChat: (name) => orchestrator.findChat(name),
  dispatch: (id, message) => orchestrator.dispatch(id, message),
  log: (line) => remoteLog(line),
});
ipcMain.handle("instinct-name", () => neoName());
ipcMain.handle("instinct-check", async () => withQ(await instinct.check(true)));
// Lo que haces con cada cosa: guardarla como pendiente, darla por vista, o escribirle a Instinct en «De Nimbo». Siempre con tu clic.
ipcMain.handle("instinct-do", async (_e, id, action, text) => {
  const item = instinct.pending().find((p) => p.id === String(id));
  // reply = un aviso para ti; ask = una pregunta que Instinct te hace por WhatsApp (tu respuesta vuelve a «Para Nimbo»)
  if (action === "reply" || action === "ask") {
    try { if (!(await instinct.reply(String(text ?? ""), action === "ask"))) return { error: t("falta la carpeta con {0} (Opciones → Tu Google)", neoName()) }; }
    catch (e) { if (!google.connected()) googleLost(); return { error: google.connected() ? String(e?.message ?? e).slice(0, 80) : t("tu sesión de Google se cerró") }; }
    return withQ(instinct.pending());
  }
  if (!item) return withQ(instinct.pending());
  if (action === "pending") { reminders.add({ text: item.text, due: "" }); remindersChanged(); }
  return withQ(instinct.done(item.id));
});
app.whenReady().then(() => {
  if (prefs.googleBridge?.para) instinct.start();
  // Al arrancar: carpeta con Neo creada pero sin sesión de Google (o el archivo de sesión ilegible) → se dice ya, no días después
  // (configured() va primero: es lo que lee google.bin y deja googleUnreadable al día)
  const configured = google.configured();
  const issue = googleBootIssue({ bridge: !!prefs.googleBridge?.para, unreadable: googleUnreadable, configured, connected: google.connected() });
  if (issue === "unreadable") setTimeout(() => health.set("google", false, t("No pude abrir tu sesión de Google guardada: vuelve a entrar en Opciones → Tu Google.")), 8000);
  if (issue === "lost") setTimeout(googleLost, 8000);
  powerMonitor.on("resume", () => { if (prefs.googleBridge?.para) setTimeout(() => instinct.restart(), 5000); }); // tras dormir el PC: conexión y aviso nuevos
});
app.on("before-quit", () => instinct.stop());

// Nimbo siente el PC (vitals.js): tarjeta de video muy caliente o procesador a tope → se sonroja y lo dice; en mini (jugando) avisa con una
// notificación silenciosa, que es cuando más importa y la isla no se ve.
const hotText = (v) => (v.gpuTemp ? t("La gráfica va a {0} °C: ojo con el calor", v.gpuTemp) : t("El procesador va al {0} %", v.cpu));
const vitals = createVitals({ onChange: (v) => {
  if (win && !win.isDestroyed()) win.webContents.send("vitals", v);
  if (v.say && mini && Notification.isSupported()) new Notification({ title: "Nimbo", body: hotText(v), silent: true }).show();
} });
app.whenReady().then(() => vitals.start());
app.on("before-quit", () => vitals.stop());
// --- Widgets (la pastilla «Widgets» de la isla): el clima de tu ciudad, los medidores del PC y una nota. Todo se lee solo cuando la
// tarjeta lo pide. El clima no existe hasta que escribes una ciudad (prefs.weatherCity = { label, lat, lon }); la nota vive en nota.txt.
const meter = createMeter();
const noteFile = path.join(app.getPath("userData"), "nota.txt");
let weatherCache = null; // { at, key, data }: Open-Meteo se consulta como mucho cada 20 min
async function weatherNow() {
  const c = prefs.weatherCity;
  if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lon)) return null;
  const key = `${c.lat},${c.lon}`;
  if (weatherCache?.key === key && Date.now() - weatherCache.at < 20 * 60_000) return weatherCache.data;
  const data = await fetchWeather(c).catch(() => null);
  if (data) weatherCache = { at: Date.now(), key, data };
  return data ?? (weatherCache?.key === key ? weatherCache.data : null); // sin internet: lo último que se supo
}
ipcMain.handle("widgets", async (e) => (fromIsland(e) ? { city: String(prefs.weatherCity?.label ?? ""), weather: await weatherNow(), sys: await meter() } : null));
ipcMain.handle("widgets-sys", (e) => (fromIsland(e) ? meter() : null));
// La ciudad del clima: "" la quita. → { city, weather } o { error: "notfound" | "offline" }
ipcMain.handle("widgets-city", async (e, name) => {
  if (!fromIsland(e)) return null;
  const q = String(name ?? "").trim();
  if (!q) { delete prefs.weatherCity; weatherCache = null; savePrefs(); desk.refresh(); return { city: "", weather: null }; }
  const c = await findCity(q, { lang: lang() }).catch(() => undefined);
  if (!c) return { error: c === null ? "notfound" : "offline" };
  prefs.weatherCity = c;
  savePrefs();
  desk.refresh();
  return { city: c.label, weather: await weatherNow() };
});
// "" = todavía no hay nota · null = la hay pero no se pudo leer (la tarjeta no deja escribir: guardaría encima)
const readNote = () => { try { return fs.readFileSync(noteFile, "utf8").slice(0, 20_000); } catch (e) { return e.code === "ENOENT" ? "" : null; } };
ipcMain.handle("note", (e) => (fromIsland(e) ? readNote() : ""));
ipcMain.on("note-set", (e, text) => {
  if (!fromIsland(e)) return;
  text = String(text ?? "").slice(0, 20_000);
  fs.promises.writeFile(noteFile, text, "utf8").catch(() => {});
  desk.note(text);
});
// Los widgets del escritorio (desk.js): las mismas piezas de la tarjeta «Widgets», sobre el fondo de pantalla. Su página va en otro
// host que la isla (así el tamaño que le des a Nimbo —su zoom— no los mueve); por eso el temporizador de enfoque, que vive en la
// isla, pasa por aquí: `pomoRaw` es como lo tiene ella.
let pomoRaw = null;
ipcMain.on("pomo", (e, raw) => { if (!fromIsland(e)) return; pomoRaw = String(raw ?? "").slice(0, 400); desk.pomo(pomoRaw); });
const desk = createDesk({
  url: () => `nimbo://escritorio/src/renderer/desk.html?lang=${lang()}`,
  wallUrl: () => "nimbo://fondo/src/renderer/wall.html",
  onBattery: () => powerMonitor.isOnBatteryPower(),
  binDir: path.join(app.getPath("userData"), "bin"),
  display: () => displayOf(dockState()),
  load: () => prefs.desk,
  save: (d) => { prefs.desk = d; savePrefs(); },
  data: {
    widgets: async () => ({ city: String(prefs.weatherCity?.label ?? ""), weather: await weatherNow(), sys: await meter() }),
    sys: () => meter(), note: readNote, media: () => media, mediaDo: (order) => player.send(order),
    pomo: () => pomoRaw, pomoSet: (raw) => { pomoRaw = raw; if (win && !win.isDestroyed()) win.webContents.send("pomo", raw); },
  },
  openCard: () => { if (win && !win.isDestroyed()) win.webContents.send("open-pill", "widgets"); },
  log: (line) => barraLog(line),
  // Las carpetas del escritorio agrupan lo que ya tienes en él (tu escritorio y el de todos los usuarios) y lo abren como un doble clic
  desktopDirs: () => [app.getPath("desktop"), path.join(process.env.PUBLIC || "C:\\Users\\Public", "Desktop")],
  openPath: (file) => shell.openPath(file),
});
ipcMain.on("desk-organize", (e) => { if (fromIsland(e)) desk.organize(); });
ipcMain.handle("desk-folders", (e) => (fromIsland(e) ? desk.folders() : { list: [], focus: null }));
ipcMain.on("desk-folder-name", (e, id, name) => { if (fromIsland(e)) desk.rename(String(id), name); });
// Preparar el PC para jugar (gameprep.js, solo Windows): la tarjeta lista lo abierto con su memoria y cierra lo que marques.
// Lo que marcas o desmarcas queda en prefs.gamePrep. Nada se cierra solo: siempre es el botón de la tarjeta.
const gamePrep = createGamePrep({
  binDir: path.join(app.getPath("userData"), "bin"),
  load: () => prefs.gamePrep,
  save: (g) => { prefs.gamePrep = g; savePrefs(); },
  iconOf: (file) => iconOf(file),
  onBattery: () => powerMonitor.isOnBatteryPower(),
  log: (line) => barraLog(line),
});
const openPrep = () => { if (win && !win.isDestroyed()) win.webContents.send("open-pill", "prep"); };
ipcMain.handle("prep-list", (e) => (fromIsland(e) ? gamePrep.list().catch((err) => { barraLog("preparar para jugar: " + err.message); return null; }) : null));
ipcMain.on("prep-pick", (e, key, on) => { if (fromIsland(e)) gamePrep.pick(String(key), on === true); });
ipcMain.handle("prep-close", (e, req) => (fromIsland(e) ? gamePrep.close(req).catch((err) => { barraLog("preparar para jugar: " + err.message); return null; }) : null));
app.on("before-quit", () => desk.stop());
app.whenReady().then(() => { for (const e of ["on-battery", "on-ac"]) powerMonitor.on(e, () => desk.power()); });
// La agenda (pastilla): tus próximos eventos de Google Calendar.
ipcMain.handle("agenda", async () => (google.connected() ? google.events(7).catch(() => null) : null));
ipcMain.on("agenda-open", (_e, link) => { if (/^https:\/\/www\.google\.com\/calendar\//.test(String(link))) shell.openExternal(String(link)); });
const spotifyTokenFile = path.join(app.getPath("userData"), "spotify.bin");
let spotifyToken; // undefined = todavía no se leyó del disco
const spotifyApi = createSpotifyApi({
  clientId: () => prefs.spotifyClientId,
  redirect: `http://127.0.0.1:${PORT}/spotify`,
  load() {
    if (spotifyToken === undefined) {
      try { spotifyToken = safeStorage.decryptString(fs.readFileSync(spotifyTokenFile)); } catch { spotifyToken = ""; }
    }
    return spotifyToken;
  },
  save(value) {
    spotifyToken = "";
    try {
      if (value && safeStorage.isEncryptionAvailable()) { fs.writeFileSync(spotifyTokenFile, safeStorage.encryptString(value)); spotifyToken = value; }
      else fs.rmSync(spotifyTokenFile, { force: true });
    } catch {}
  },
  // Se abre en el navegador por defecto, que puede no ser donde tienes tu sesión de Spotify (pasó: Edge por
  // defecto, sesión en otro): el enlace también queda copiado para pegarlo en el navegador que uses.
  open: (url) => { clipboard.writeText(url); shell.openExternal(url); },
});
// "plays" le dice a la página que la canción elegida va a sonar (y no solo abrirse).
// Entrenador de entrevistas (interview.js): un turno por llamada, sin guardar nada.
ipcMain.handle("interview", (_e, req) => askInterview(req, { lang: lang(), model: prefs.interviewModel }));
ipcMain.handle("spotify-search", async (_e, query) => (spotifyApi.connected() ? { ...(await spotifyApi.search(query)), plays: true } : searchSpotify(query)));
// Con Premium la canción suena; sin eso (o si Spotify está cerrado) se abre su página en la app.
ipcMain.handle("spotify-play", async (_e, uri) => {
  if (!TRACK_URI.test(String(uri))) return { error: "fail" };
  const r = spotifyApi.connected() ? await spotifyApi.play(String(uri)) : { opened: true };
  if (!r.ok) shell.openExternal(String(uri));
  return r;
});
// Lo que suena y sus botones: controles multimedia de Windows (media.js), sin cuenta ni claves.
let media = null;
let mediaTime = null; // { pos, dur, at }: en qué segundo va (para la barra de avance)
const player = watchMedia((m) => { media = m; if (win && !win.isDestroyed()) win.webContents.send("media", m); desk.media(m); },
  (tm) => { mediaTime = tm; if (win && !win.isDestroyed()) win.webContents.send("media-time", tm); });
app.on("before-quit", () => player.stop());
ipcMain.handle("media", () => media);
ipcMain.handle("media-time", () => mediaTime);
// Volumen de la app que suena (volume.js): main decide cuál (la del reproductor actual); la página solo manda el número.
const volume = createVolume(path.join(app.getPath("userData"), "bin"));
// Logros (Platino, solo lectura): la carpeta del proyecto Platino va en prefs.platinoDir (nada personal en el código).
// Lo que chuleas en Nimbo queda en logros-chulos.json (Nimbo no escribe en Platino: su contrato es solo lectura).
const platino = createPlatino({ dir: () => String(prefs.platinoDir || ""), marksFile: path.join(app.getPath("userData"), "logros-chulos.json") });
ipcMain.handle("logros-mark", (_e, appid, id, on) => { platino.mark(String(appid), String(id), on === true); return prefs.platinoDir ? platino.games() : []; });
ipcMain.handle("logros", () => (prefs.platinoDir ? platino.games() : []));
ipcMain.handle("logros-refresh", async (_e, appid) => { if (prefs.platinoDir) await platino.refresh(String(appid)); return prefs.platinoDir ? platino.games() : []; });
ipcMain.handle("volume-get", () => (media ? volume.get(media.app) : -1));
ipcMain.handle("volume-set", (_e, v) => (media ? volume.set(media.app, v) : -1));
// La letra de lo que suena AHORA (main decide qué canción: la página no puede pedir otra cosa). Caché por canción mientras Nimbo está abierto.
const lyricsCache = new Map();
ipcMain.handle("lyrics", async () => {
  if (!media) return null;
  const key = `${media.title}|${media.artist}`;
  if (!lyricsCache.has(key)) {
    const got = await fetchLyrics({ ...media, dur: mediaTime?.dur }).catch(() => ({ error: true }));
    if (got?.error) return got; // un error no se guarda: se puede reintentar
    if (lyricsCache.size > 50) lyricsCache.clear();
    lyricsCache.set(key, got);
  }
  return lyricsCache.get(key);
});
ipcMain.on("media-do", (_e, order) => player.send(String(order)));

// La ventana normalmente no roba el foco; solo lo toma mientras el chat está abierto.
// Comandos "/" del chat que tocan el proceso principal: conversación nueva y modelo del chat (los demás los resuelve la página).
ipcMain.handle("chat-cmd", (_e, action, value) => {
  if (action === "new") { orchestrator.reset(); aiHistory.clear(); return { ok: true }; }
  if (action === "model") {
    const model = ["haiku", "sonnet", "opus"].includes(value) ? value : null;
    if (!model) return { model: prefs.chatModel };
    prefs.chatModel = model;
    savePrefs();
    return { model, changed: true };
  }
  return null;
});
// La isla no roba el teclado: acepta foco solo mientras escribes en el chat. Al cambiar eso Windows puede bajarla de nivel y dejarla
// DEBAJO de la barra de Nimbo (desaparecía): se vuelve a poner encima.
ipcMain.on("chat-open", (e, open) => {
  if (!fromIsland(e)) return;
  win.setFocusable(!!open);
  if (open) win.focus();
  win.setAlwaysOnTop(true, "screen-saver");
  win.moveTop();
});
// Una pastilla abierta en la barra se cierra como los paneles de Windows: con un clic fuera de Nimbo, con Escape o al pasar a otra
// ventana. Sin darle el foco a la isla (eso la escondía): el lector de ventanas avisa el clic o la tecla (onPress) y qué ventana está
// al frente (onApps). Hasta la 0.9.64 se cerraba sola a los 0,7 s de sacar el mouse y un clic en la misma ventana no la cerraba.
const fgOf = (apps) => apps.flatMap((a) => a.windows ?? []).find((w) => w.fg)?.h ?? "";
let pillFg = null; // la ventana que estaba al frente cuando abriste la pastilla (null = no hay pastilla abierta)
ipcMain.on("pill-open", (e, open) => {
  if (!fromIsland(e)) return;
  pillFg = open ? fgOf(lastApps) : null;
  if (open) windows.watchPress(); else windows.noPress();
});

// --- "Oye Nimbo" (wake.js): el reconocedor de Windows escucha SOLO la frase de activación; al oírla, la isla abre el chat y dicta. ---
// Apagado hasta que lo actives (prefs.wakeWord). Mientras dictas y en modo mini no escucha (se apaga el proceso, no se ignora).
let wakeTimer = 0;
// Frases con las que Nimbo avisa que te está escuchando (se sortea una cada vez para que no suene siempre igual). Base chica y editable:
// %APPDATA%\nimbo\frases.json { "escuchando": [...] }. El audio se genera una vez con la voz de Windows (Helena en español) y queda en voz\.
const PHRASES_FILE = path.join(app.getPath("userData"), "frases.json");
const VOICE_DIR = path.join(app.getPath("userData"), "voz");
const DEFAULT_PHRASES = { es: { escuchando: ["Aquí estoy", "Te escucho", "Dime", "Dime, te escucho", "¿Sí? Dime", "Aquí estoy, dime", "Te estoy escuchando"] },
  en: { escuchando: ["I'm here", "I'm listening", "Go ahead", "Yes? Go ahead", "Listening"] } };
function pickPhrase(kind) {
  let db = {};
  try { db = JSON.parse(fs.readFileSync(PHRASES_FILE, "utf8")); } catch {}
  if (!fs.existsSync(PHRASES_FILE)) { try { fs.writeFileSync(PHRASES_FILE, JSON.stringify(DEFAULT_PHRASES, null, 2)); db = DEFAULT_PHRASES; } catch {} }
  const list = (db[lang()]?.[kind] ?? DEFAULT_PHRASES[lang()][kind]).filter((x) => typeof x === "string" && x.trim() && x.length <= 80);
  return list[Math.floor(Math.random() * list.length)] ?? "";
}
const SAY_PS = String.raw`
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$want = $env:NIMBO_VOICE
try { $s.SelectVoice($want) } catch { $first = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $env:NIMBO_LANG } | Select-Object -First 1; if ($first) { $s.SelectVoice($first.VoiceInfo.Name) } }
$s.SetOutputToWaveFile($env:NIMBO_OUT)
$s.Speak($env:NIMBO_TEXT)
$s.Dispose()
`;
// Voz amable (opcional): Piper, voz neuronal sin internet. Federico descargó piper.exe y una voz en español a D:\piper (2026-10-26); se usa
// SOLO si lo enciende en el menú (prefs.voiceEngine = "piper"). Texto por la entrada estándar, sin shell; solo frases de frases.json (≤ 80 letras).
const piperDir = () => String(prefs.piperDir || "D:\\piper");
const piperExe = () => path.join(piperDir(), "piper", "piper.exe");
const piperModel = () => { try { return fs.readdirSync(piperDir()).filter((f) => /\.onnx$/i.test(f)).map((f) => path.join(piperDir(), f))[0] ?? ""; } catch { return ""; } };
const havePiper = () => process.platform === "win32" && fs.existsSync(piperExe()) && !!piperModel();
const usePiper = () => prefs.voiceEngine === "piper" && havePiper();
function renderPiper(text, out) {
  return new Promise((res, rej) => {
    const c = require("child_process").spawn(piperExe(), ["--model", piperModel(), "--output_file", out], { windowsHide: true, cwd: path.dirname(piperExe()) });
    const timer = setTimeout(() => { c.kill(); rej(new Error("timeout")); }, 30_000);
    c.on("error", (e) => { clearTimeout(timer); rej(e); });
    c.on("exit", (code) => { clearTimeout(timer); code === 0 ? res() : rej(new Error("piper " + code)); });
    c.stdin.on("error", () => {});
    c.stdin.end(text + "\n");
  });
}
let lastPhrase = "";
// Archivo de audio de una frase (se genera la primera vez y queda guardado; la próxima es instantánea).
async function phraseFile(text) {
  const engine = usePiper() ? "piper:" + path.basename(piperModel()) : "sapi";
  const file = path.join(VOICE_DIR, require("crypto").createHash("sha1").update(engine + "|" + lang() + "|" + text).digest("hex").slice(0, 16) + ".wav");
  if (fs.existsSync(file)) return file;
  fs.mkdirSync(VOICE_DIR, { recursive: true });
  await renderLocal(text, file);
  return file;
}
/** Dice `text` con la voz de este PC (Piper si la encendiste; si no, la de Windows) y lo deja en `file` (.wav). */
async function renderLocal(text, file) {
  if (usePiper()) return renderPiper(text, file);
  const ps = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  await new Promise((res, rej) => execFile(ps, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(SAY_PS, "utf16le").toString("base64")],
    { windowsHide: true, timeout: 20_000, env: { ...process.env, NIMBO_TEXT: text, NIMBO_OUT: file, NIMBO_LANG: lang(), NIMBO_VOICE: lang() === "en" ? "Microsoft Zira Desktop" : "Microsoft Helena Desktop" } },
    (err) => (err ? rej(err) : res())));
}
// Lo que Neo te deja, leído en voz alta al llegar (prefs.neoAloud, prendido salvo que lo apagues), con la voz de este PC: nada sale del PC.
// No se guarda: el audio va a un archivo temporal que se borra apenas se lee. En silencio (mute) o jugando (mini) no suena.
async function localSpeech(text) {
  text = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (!text || muted || process.platform !== "win32") return null;
  const file = path.join(app.getPath("temp"), `nimbo-voz-${process.pid}-${Date.now()}.wav`);
  try { await renderLocal(text, file); return new Uint8Array(await fs.promises.readFile(file)); }
  catch { return null; }
  finally { fs.promises.unlink(file).catch(() => {}); }
}
ipcMain.handle("neo-aloud", (_e, text) => (prefs.neoAloud === false || mini ? null : localSpeech(text)));
// Los consejos de LoL sí suenan en modo mini: jugando a pantalla completa no ves a Nimbo, así que te los dice.
ipcMain.handle("lol-aloud", (_e, text) => (prefs.lolTips === false ? null : localSpeech(text)));

// --- League of Legends, estilo "profesor" (lol.js): solo las APIs locales oficiales de Riot y las estadísticas de OP.GG; Claude solo ajusta la build a la partida ---
const LOL_DIR = path.join(require("os").tmpdir(), "nimbo-lol");
const lol = createLol({
  ask: async ({ args, input, schema, system }) => {
    // Con tu clave de la API de Claude va directo (unos segundos más rápido: no arranca claude.exe); si falla o no hay clave, por `claude -p`
    if (aiLoad().anthropic) {
      const r = await claudeApi.structured({ model: SONNET, system, messages: [{ role: "user", content: input }], schema: JSON.parse(schema), maxTokens: 2500 });
      if (!r.error) return { structured_output: r.data };
      bootLog("lol: la API de Claude falló (" + r.error + "), voy por claude -p");
    }
    fs.mkdirSync(LOL_DIR, { recursive: true });
    return runClaude(args, { cwd: LOL_DIR, input, env: { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }, timeoutMs: 120_000 });
  },
  enabled: () => prefs.lolTips !== false,
  log: (l) => bootLog("lol: " + l),
  onState: (s) => {
    // A la isla, la selección solo cuando cambia tu campeón (la ventana de LoL recibe todo)
    // y de la partida solo la build del principio (lo que va saliendo después lo muestra y lo dice la ventana de LoL)
    const islandKey = s?.phase === "select" ? `${s.select?.champ}|${s.select?.pos}` : "";
    const later = s?.phase === "game" && (s.update || s.quiet || s.owned);
    if (win && !win.isDestroyed() && !later && (s?.phase !== "select" || islandKey !== lolIslandKey)) win.webContents.send("lol", s);
    lolIslandKey = islandKey;
    lolWin.update(s);
  },
});
let lolIslandKey = "";
ipcMain.on("lol-suggest", () => lol.suggest());
ipcMain.on("lol-build", () => lol.build());
// Ventana aparte (nube translúcida) desde la selección de campeones hasta que termina la partida
const lolWin = createLolWindow({
  page: () => `nimbo://lol/src/renderer/lol.html?lang=${lang()}`,
  getBounds: () => prefs.lolWin,
  saveBounds: (b) => { prefs.lolWin = b; savePrefs(); },
});
ipcMain.on("lol-close", () => lolWin.close());
app.whenReady().then(() => { if (process.platform === "win32") lol.start(); });
ipcMain.handle("say-phrase", async (_e, kind) => {
  if (prefs.cueVoice === false || process.platform !== "win32") return null;
  let text = pickPhrase("escuchando");
  if (text === lastPhrase) text = pickPhrase("escuchando") || text; // que no se repita seguido
  lastPhrase = text;
  if (!text) return null;
  try { return new Uint8Array(await fs.promises.readFile(await phraseFile(text))); } catch { return null; }
});
// Al arrancar (y al cambiar de voz) se generan TODAS las frases: así, cuando lo llamas, el "te escucho" sale al instante sin esperar a la voz.
let warming = false;
async function warmPhrases() {
  if (warming || prefs.cueVoice === false || process.platform !== "win32") return;
  warming = true;
  try {
    pickPhrase("escuchando"); // crea frases.json si no existe
    let db = {};
    try { db = JSON.parse(fs.readFileSync(PHRASES_FILE, "utf8")); } catch {}
    for (const text of (db[lang()]?.escuchando ?? DEFAULT_PHRASES[lang()].escuchando).filter((x) => typeof x === "string" && x.trim() && x.length <= 80)) {
      try { await phraseFile(text); } catch {}
    }
  } finally { warming = false; }
}
app.whenReady().then(() => setTimeout(warmPhrases, 4000));

// Historial de «Oye Nimbo» (menú → "Historial de «Oye Nimbo»"): cada posible llamada, qué oyó cada paso y qué se mandó después, para
// entender por qué se activa solo. Texto plano, SOLO en este PC, las últimas 400 líneas. Lleva pedacitos de lo que se oyó cerca del micrófono.
const WAKE_LOG = path.join(app.getPath("userData"), "oye-nimbo-historial.txt");
const pct = (n) => (Number(n) || 0).toFixed(2).replace(".", ",");
let wakeLogQueue = Promise.resolve();
function wakeLog(line) {
  const when = new Date().toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  // Privacidad: por defecto el historial NO guarda lo que se oyó ni lo que dijiste, solo qué pasó y con qué seguridad (prefs.wakeDebug = true lo activa).
  let clean = String(line).replace(/\s+/g, " ").slice(0, 400);
  if (prefs.wakeDebug !== true) clean = clean.replace(/«[^»]*»/g, "«…»");
  // En fila: dos anotaciones seguidas leerían el mismo archivo y una se perdería.
  wakeLogQueue = wakeLogQueue.then(async () => {
    const old = await fs.promises.readFile(WAKE_LOG, "utf8").catch(() => "");
    await fs.promises.writeFile(WAKE_LOG, [...old.split(/\r?\n/).filter(Boolean).slice(-399), `${when}  ${clean}`].join("\r\n") + "\r\n");
  }).catch(() => {});
}
// Los últimos 5 audios de llamadas aceptadas por Windows (oye-nimbo-clips, solo en este PC): para entender qué oyó Whisper si falla.
const CLIPS_DIR = path.join(app.getPath("userData"), "oye-nimbo-clips");
// Privacidad: los audios NO se guardan salvo con prefs.wakeDebug = true; al arrancar se borran los que hubiera.
fs.promises.rm(CLIPS_DIR, { recursive: true, force: true }).catch(() => {});
async function keepClip(bytes) {
  if (prefs.wakeDebug !== true) return;
  try {
    await fs.promises.mkdir(CLIPS_DIR, { recursive: true });
    const name = new Date().toISOString().replace(/[:.]/g, "-") + ".wav";
    await fs.promises.writeFile(path.join(CLIPS_DIR, name), bytes);
    const all = (await fs.promises.readdir(CLIPS_DIR)).filter((f) => f.endsWith(".wav")).sort();
    for (const old of all.slice(0, -5)) await fs.promises.rm(path.join(CLIPS_DIR, old), { force: true });
    wakeLog(`   audio guardado: oye-nimbo-clips\\${name}`);
  } catch {}
}
const WHY = { "otra-frase": "el dictado de Windows oyó otra frase", "poca-confianza": "poca seguridad" };
const wake = createWake({
  lang,
  // 0,4 y no 0,6: con la voz de Federico la revisión da 0,43–0,64 cuando de verdad lo llama (historial del 2026-10-25: casi todas sus
  // llamadas se perdían por "poca seguridad"). Lo que separa una llamada de otra frase es que en la revisión GANE la frase sobre el
  // dictado; la última palabra la tiene Whisper (voice.js checkWake).
  min: () => (Number(prefs.wakeMin) > 0 && Number(prefs.wakeMin) < 1 ? Number(prefs.wakeMin) : 0.4),
  onCand: (c) => {
    // Algo sonó parecido: que Whisper se vaya cargando, por si es una llamada (así no hay que esperarlo).
    if (win && !win.isDestroyed()) win.webContents.send("wake-warm");
    // Solo se anotan las posibles llamadas (en la revisión ganó la frase); lo demás era gente hablando y llenaba el historial.
    if (c.why === "otra-frase") return;
    wakeLog(c.ok ? `POSIBLE LLAMADA: Windows oyó «${c.step1}» (${pct(c.conf1)}) y en la revisión «${c.step2}» (${pct(c.conf2)})`
      : `descartado (${WHY[c.why] ?? c.why}): «${c.step1}» (${pct(c.conf1)}) · revisión: «${c.step2}» (${pct(c.conf2)})`);
  },
  onWake: async (ev) => {
    if (mini || !win || win.isDestroyed()) return;
    wake.set(false); // mientras te escucha el dictado, la palabra de activación descansa
    duckMusic(true); // con música sonando, se baja mientras te escucha (si no, Whisper oye la canción)
    // El pedacito de audio de la llamada: la página lo revisa con Whisper antes de despertarse (Windows solo se confundía con videos).
    let clip = null;
    if (ev.clip) { clip = await fs.promises.readFile(ev.clip).catch(() => null); fs.promises.rm(ev.clip, { force: true }).catch(() => {}); }
    if (clip) keepClip(clip);
    if (clip && clip.length > 2_000_000) clip = null;
    win.webContents.send("wake", clip ? new Uint8Array(clip) : null, { conf: Number(ev.conf) || 0 });
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(syncWake, 60_000); // por si la página nunca avisa que terminó
  },
  onError: (e) => { if (win && !win.isDestroyed()) win.webContents.send("ai-error", e === "no-recognizer" ? t("«Oye Nimbo» necesita el reconocedor de voz de Windows en tu idioma (Configuración → Hora e idioma → Voz).") : t("«Oye Nimbo» no pudo escuchar: {0}", e)); },
});
function syncWake() {
  clearTimeout(wakeTimer);
  duckMusic(false); // por si la página nunca avisó (el corte de 60 s)
  const on = prefs.wakeWord === true && !mini;
  wake.set(on);
  if (win && !win.isDestroyed()) win.webContents.send("wake-on", on); // la isla muestra un puntito mientras escucha la frase
}
// Mientras dictas, el dictado de Windows va mostrando lo que entiende (vista previa; el texto final es de Whisper).
const live = createLive({ lang, onPartial: (text) => { if (win && !win.isDestroyed()) win.webContents.send("dictation-partial", text); } });
ipcMain.on("live-dictation", (_e, on) => (on === true ? live.start() : live.stop()));
app.on("before-quit", () => live.stop());
// Bajar la música mientras Nimbo te escucha (como Alexa) y devolverla como estaba al terminar. Solo la app que suena.
let ducked = null; // { app, prev }
async function duckMusic(on) {
  if (on && !ducked && media?.playing) {
    const app = media.app, prev = await volume.get(app);
    if (prev > 25) { ducked = { app, prev }; volume.set(app, 25); }
  } else if (!on && ducked) { const d = ducked; ducked = null; volume.set(d.app, d.prev); }
}
ipcMain.on("wake-done", () => { duckMusic(false); syncWake(); });
// Lo que pasó después de una llamada (lo manda la página): qué oyó Whisper en ella y qué dijiste.
ipcMain.on("wake-log", (_e, kind, text, note) => {
  const q = String(text ?? "").slice(0, 200);
  const n = String(note ?? "");
  if (kind === "check") wakeLog(`   Whisper oyó en la llamada: «${q}» → ${n.startsWith("ok") ? `me desperté (${n === "ok:nimbo" ? "oyó nimbo" : "saludo + Windows seguro"})` : `falsa alarma, no me desperté (${n.slice(3, 30)})`}`);
  if (kind === "said") wakeLog(`   después dijiste: «${q}» → ${String(note ?? "").slice(0, 80)}`);
});
app.on("before-quit", () => wake.stop());
app.whenReady().then(() => { syncWake(); powerMonitor.on("resume", () => { if (prefs.wakeWord === true) setTimeout(() => wake.restart(), 3000); }); });

// --- Nimbo como barra de tareas (windows.js, solo Windows): tus programas abiertos en la isla y la barra de Windows en auto-ocultar. ---
// prefs.taskbarMode lo prende (menú). Al prenderlo se guarda cómo estaba la barra (prefs.taskbarPrevAutoHide) para dejarla igual al apagarlo.
const iconCache = new Map(); // ruta del programa → data: URL de su ícono (32 px)
async function iconOf(file) {
  if (!file) return "";
  // De una app de la Tienda solo sirve su logo: el «ícono» de su AppxManifest.xml es el de los archivos .xml (el de Edge)
  if (!iconCache.has(file)) iconCache.set(file, (async () => (await storeLogo(file)) || (/\\AppxManifest\.xml$/i.test(file) ? "" : app.getFileIcon(file, { size: "normal" }).then((i) => (i.isEmpty() ? "" : i.toDataURL())).catch(() => "")))());
  return iconCache.get(file);
}
// Los accesos directos del menú de inicio le piden su ícono a Windows, todos de una vez (iconos.cs): para un .lnk app.getFileIcon devuelve
// la hoja con flecha de «acceso directo», la misma para todos (hasta la 0.9.64 el menú de inicio salía con todos los programas iguales).
// El que Windows no reconozca queda sin ícono (la página pinta su inicial).
async function warmIcons(files) {
  const need = [...new Set(files.filter((f) => /\.lnk$/i.test(f ?? "") && !iconCache.has(f)))];
  if (!need.length) return;
  const got = await shellIcons(need, path.join(app.getPath("userData"), "bin"));
  for (const f of need) iconCache.set(f, Promise.resolve(got.get(f) ?? ""));
}
// Cuando una app de la Tienda se actualiza, su carpeta cambia (lleva la versión en el nombre) y la que Nimbo tenía guardada deja de existir
// (0.9.62: Apple Music, Xbox y Claude salían con el logo de Edge). Se le pregunta a Windows dónde quedó y se corrige el anclado.
const packageDirs = new Map(); // nombre del paquete → su carpeta de ahora
function packageDir(old) {
  const name = path.basename(old).split("_")[0];
  if (!/^[A-Za-z0-9.-]+$/.test(name)) return Promise.resolve("");
  if (!packageDirs.has(name)) packageDirs.set(name, new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `(Get-AppxPackage -Name '${name}' | Select-Object -First 1).InstallLocation`], { windowsHide: true, timeout: 30_000 }, (err, out) => {
      const dir = err ? "" : String(out ?? "").trim();
      if (!/\\WindowsApps\\[^\\]+$/i.test(dir)) return resolve("");
      let fixed = false;
      for (const p of Array.isArray(prefs.taskbarPins) ? prefs.taskbarPins : []) if (typeof p.path === "string" && p.path.toLowerCase().startsWith(old.toLowerCase() + "\\")) { p.path = path.join(dir, "AppxManifest.xml"); fixed = true; }
      if (fixed) savePrefs();
      resolve(dir);
    });
  }));
  return packageDirs.get(name);
}
// Apps de la Tienda (C:\Program Files\WindowsApps\<paquete>\…): el .exe suele traer un ícono genérico; su logo de verdad está en el
// AppxManifest.xml del paquete (Square44x44Logo), en varios tamaños: se usa el más cercano a 48 px.
async function storeLogo(file) {
  const m = /^(.*\\WindowsApps\\[^\\]+)\\/i.exec(file);
  if (!m) return "";
  try {
    if (!fs.existsSync(m[1])) m[1] = await packageDir(m[1]);
    if (!m[1]) return "";
    const manifest = await fs.promises.readFile(path.join(m[1], "AppxManifest.xml"), "utf8");
    const rel = /Square44x44Logo="([^"]+)"/.exec(manifest)?.[1] ?? /<Logo>([^<]+)<\/Logo>/.exec(manifest)?.[1];
    if (!rel) return "";
    const dir = path.join(m[1], path.dirname(rel));
    const stem = path.basename(rel, path.extname(rel)).toLowerCase();
    const files = (await fs.promises.readdir(dir)).filter((n) => n.toLowerCase().startsWith(stem) && /\.png$/i.test(n) && !/contrast|unplated/i.test(n));
    const size = (n) => { const tgt = /targetsize-(\d+)/i.exec(n); const sc = /scale-(\d+)/i.exec(n); return tgt ? Number(tgt[1]) : sc ? (44 * Number(sc[1])) / 100 : 44; };
    const best = files.sort((a, b) => Math.abs(size(a) - 48) - Math.abs(size(b) - 48))[0];
    if (!best) return "";
    const img = nativeImage.createFromPath(path.join(dir, best));
    return img.isEmpty() ? "" : img.resize({ width: 32, height: 32, quality: "best" }).toDataURL();
  } catch { return ""; }
}
let lastTasks = null; // la última lista: se reenvía cuando la página carga (el ayudante solo avisa cuando algo cambia)
let taskbarArming = false; // prendiendo: falta leer cómo estaba la barra antes de ocultarla
// Programas anclados (prefs.taskbarPins): salen siempre, abiertos o no; clic derecho en uno lo ancla o lo quita. La primera vez se
// copian los accesos directos anclados en la barra de Windows (las apps de la Tienda no dejan acceso directo: se anclan desde Nimbo).
const PINNED_DIR = path.join(app.getPath("appData"), "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar");
function taskbarPins() {
  if (!Array.isArray(prefs.taskbarPins)) {
    let lnks = [];
    try { lnks = fs.readdirSync(PINNED_DIR).filter((f) => /\.lnk$/i.test(f)); } catch {}
    prefs.taskbarPins = lnks.map((f) => {
      const lnk = path.join(PINNED_DIR, f);
      let target = "";
      try { target = shell.readShortcutLink(lnk).target; } catch {}
      return /\.exe$/i.test(target) ? { key: target.toLowerCase(), name: path.basename(f, ".lnk"), path: target, lnk } : null;
    }).filter(Boolean);
    savePrefs();
  }
  return prefs.taskbarPins;
}
// Las apps de la Tienda ancladas en la barra de Windows (Xbox, Claude, Apple Music…) no dejan acceso directo: Windows las guarda en el
// registro (Taskband\FavoritesResolve) con su identificador (AUMID). Se importan una vez (prefs.taskbarPinsV): nombre con Get-StartApps y
// carpeta con Get-AppxPackage (de ahí sale su ícono). Solo lectura; lo que ya anclaste desde Nimbo no se toca.
const IMPORT_PINS = String.raw`
$b = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Taskband').FavoritesResolve
if (-not $b) { '[]'; exit }
$txt = @(); foreach ($o in 0,1) { $seg = New-Object byte[] ($b.Length - $o); [Array]::Copy($b, $o, $seg, 0, $seg.Length); $txt += [System.Text.Encoding]::Unicode.GetString($seg) }
$ids = $txt | ForEach-Object { [regex]::Matches($_, '[A-Za-z0-9.\-_]{3,}![A-Za-z0-9.\-_]{2,}') | ForEach-Object { $_.Value } } | Select-Object -Unique
$apps = Get-StartApps; $pk = Get-AppxPackage
$out = foreach ($id in $ids) {
  $fam = $id.Split('!')[0]
  $loc = ($pk | Where-Object { $_.PackageFamilyName -eq $fam } | Select-Object -First 1).InstallLocation
  [pscustomobject]@{ aumid = $id; name = ($apps | Where-Object { $_.AppID -eq $id } | Select-Object -First 1).Name; dir = $loc }
}
@($out) | ConvertTo-Json -Compress
`;
function importWindowsPins() {
  if (process.platform !== "win32" || prefs.taskbarPinsV === 1) return;
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", IMPORT_PINS], { windowsHide: true, timeout: 60_000, maxBuffer: 1 << 20 }, (err, out) => {
    if (err) return;
    let list = [];
    try { list = [].concat(JSON.parse(String(out).trim() || "[]")); } catch { return; }
    const pins = taskbarPins();
    for (const x of list) {
      if (!AUMID.test(String(x?.aumid ?? "")) || pins.some((q) => q.aumid === x.aumid)) continue;
      pins.push({ key: `aumid:${x.aumid.toLowerCase()}`, name: String(x.name || x.aumid.split("!")[0].split("_")[0]).slice(0, 60), aumid: x.aumid,
        path: x.dir && /WindowsApps/i.test(x.dir) ? path.join(String(x.dir), "AppxManifest.xml") : "" }); // el "archivo" solo sirve para sacar el ícono
    }
    prefs.taskbarPins = pins;
    prefs.taskbarPinsV = 1;
    savePrefs();
    sendTasks();
  });
}
// Las ventanas de Nimbo que no son "un programa" (la isla y la barra de música) no van en la lista; la aldea sí, como "Nimbo".
const hwndOf = (w) => { try { return w.getNativeWindowHandle().readBigUInt64LE(0).toString(); } catch { return ""; } };
const NIMBO_ICON = () => nativeImage.createFromPath(path.join(ROOT, "assets", "icon.png")).resize({ width: 32, height: 32 }).toDataURL();
let lastApps = [];
const usedAt = new Map(); // programa → cuándo estuvo al frente por última vez (flotando, Nimbo muestra los 4 últimos que usaste)
async function sendTasks() {
  if (prefs.taskbarMode !== true) { lastTasks = []; taskbar.setTasks([]); if (win && !win.isDestroyed()) win.webContents.send("tasks", []); return; }
  const own = process.execPath.toLowerCase();
  const skip = new Set(BrowserWindow.getAllWindows().filter((w) => w !== village.window()).map(hwndOf));
  const apps = lastApps.map((a) => ({ ...a, windows: a.windows.filter((w) => !skip.has(w.h)) })).filter((a) => a.windows.length);
  for (const a of apps) if (a.fg) usedAt.set(a.key, Date.now());
  const pins = taskbarPins();
  // Un anclado se reconoce abierto por su ruta o, si es de la Tienda, por su identificador (AUMID).
  const match = (p, a) => a.key === p.key || (p.aumid && a.aumid === p.aumid);
  const list = [...pins.map((p) => { const r = apps.find((a) => match(p, a)); return { ...(r ?? { windows: [], fg: false, min: false }), key: p.key, name: r?.name || p.name, path: p.path || r?.path, pinned: true }; }),
    ...apps.filter((a) => !pins.some((p) => match(p, a)))];
  const out = await Promise.all(list.map(async (a) => ({ key: a.key, name: a.key === own ? "Nimbo" : a.name, icon: a.key === own ? NIMBO_ICON() : await iconOf(a.path),
    fg: a.fg, min: a.min, attn: !!a.attn, pinned: !!a.pinned, used: usedAt.get(a.key) ?? 0, windows: a.windows.map((w) => ({ h: w.h, title: w.title, fg: w.fg, min: w.min, attn: !!w.attn })) })));
  taskbar.setTasks(out);
  lastTasks = taskbar.on() ? [] : out; // con la barra de Nimbo puesta los programas van ahí, no en la isla
  if (win && !win.isDestroyed()) win.webContents.send("tasks", lastTasks);
}
function launchPin(p) {
  if (p.lnk && fs.existsSync(p.lnk)) return shell.openPath(p.lnk);
  if (p.aumid && AUMID.test(p.aumid)) return require("child_process").spawn("explorer.exe", [`shell:AppsFolder\\${p.aumid}`], { detached: true, stdio: "ignore" }).unref();
  if (/\.exe$/i.test(p.path ?? "") && !/\\WindowsApps\\/i.test(p.path) && fs.existsSync(p.path)) return shell.openPath(p.path);
}
ipcMain.on("task-launch", (_e, key) => { const p = taskbarPins().find((x) => x.key === String(key)); if (p) launchPin(p); });
ipcMain.on("task-menu", (_e, key) => {
  const pins = taskbarPins();
  const pin = pins.find((x) => x.key === String(key));
  const app_ = lastApps.find((a) => a.key === String(key));
  if (!pin && !app_) return;
  const items = [pin
    ? { label: t("Quitar de la barra de Nimbo"), click: () => { prefs.taskbarPins = pins.filter((x) => x !== pin); savePrefs(); sendTasks(); } }
    : { label: t("Anclar a la barra de Nimbo"), click: () => { prefs.taskbarPins = [...pins, { key: app_.key, name: app_.name, path: app_.path, aumid: app_.aumid || "" }]; savePrefs(); sendTasks(); } }];
  if (app_?.windows.length) items.push({ type: "separator" }, { label: app_.windows.length > 1 ? t("Cerrar las {0} ventanas", app_.windows.length) : t("Cerrar ventana"), click: () => app_.windows.forEach((w) => windows.act("close", w.h)) });
  Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(_e.sender) ?? win });
});
// Registro de la barra de tareas (%APPDATA%\nimbo\barra.log, solo texto técnico, últimas ~200 líneas): si al encender el PC falla algo, ahí queda por qué.
const BARRA_LOG = path.join(app.getPath("userData"), "barra.log");
function barraLog(line) {
  try {
    let old = [];
    try { old = fs.readFileSync(BARRA_LOG, "utf8").split(/\r?\n/).filter(Boolean).slice(-199); } catch {}
    fs.writeFileSync(BARRA_LOG, [...old, `${new Date().toISOString()} ${String(line).slice(0, 300)}`].join("\r\n") + "\r\n");
  } catch {}
}
// Una ventana te pide atención (el botón naranja de la barra de Windows, que Nimbo esconde): attention.js decide cuándo vale la pena decirlo.
// La isla lo dice y sale una notificación; tocarla trae esa ventana al frente. Pasó el 2026-11-09: un permiso de seguridad esperó largo rato.
let attnNote = null; // referencia viva: si el recolector se lleva la notificación, el clic no hace nada
const attention = createAttention({ tell: (a, w, security) => {
  const name = a.name || w.title;
  const text = security ? t("{0} te pide un permiso de seguridad", name) : t("{0} te está esperando", name);
  if (win && !win.isDestroyed()) win.webContents.send("attention", { key: a.key, text, security });
  if (!Notification.isSupported()) return;
  attnNote = new Notification({ title: text, body: `${String(w.title ?? "").slice(0, 120)}\n${t("Toca para verla")}`, silent: !security });
  attnNote.on("click", () => windows.act("focus", w.h));
  attnNote.show();
} });
const windows = createWindows({
  binDir: path.join(app.getPath("userData"), "bin"),
  log: barraLog,
  onLeftUp: () => { finishDrag(true); endResize(); }, // soltaron el botón: si la página no se enteró, se suelta igual
  onBar: (s) => taskbar.setState(s),
  onPress: (kind) => {
    if (pillFg === null) return;
    if (kind === "mouse" && cursorOver) return windows.watchPress(); // clic dentro de Nimbo (otra pastilla, la tarjeta): sigue abierta
    pillFg = null;
    win?.webContents.send("close-pill");
  },
  hide: true, // el auto-ocultar solo no basta: con un botón parpadeando la barra de Windows se queda a la vista
  onApps: (apps) => {
    // Un programa anclado guarda su identificador de la Tienda la primera vez que se ve abierto (para poder abrirlo cerrado).
    for (const p of taskbarPins()) { const a = apps.find((x) => x.key === p.key); if (a?.aumid && !p.aumid) { p.aumid = a.aumid; savePrefs(); } }
    lastApps = apps;
    // (con el foco en la propia isla —estás escribiendo en un widget— no hay «otra ventana»: no se cierra)
    if (pillFg !== null && !win?.isFocused() && fgOf(apps) !== pillFg) { pillFg = null; win?.webContents.send("close-pill"); }
    attention.update(apps);
    sendTasks();
  },
  onAutoHide: (v) => {
    if (!taskbarArming) return;
    taskbarArming = false;
    prefs.taskbarPrevAutoHide = v;
    savePrefs();
    windows.autoHide(true);
  },
  onError: (e) => { if (win && !win.isDestroyed()) win.webContents.send("ai-error", e === "csc" ? t("No encontré el compilador de C# de Windows (.NET Framework 4): sin él Nimbo no puede leer tus ventanas.") : t("No pude preparar la barra de tareas de Nimbo.")); },
});
// La barra de Nimbo (taskbar.js): con «Nimbo como barra de tareas» prendido y Nimbo abajo, una barra de lado a lado como la de Windows.
// La isla queda encima de ella (su franja ya no cuenta como área de trabajo) y vuelve a su ancho normal: los programas van en la barra.
const taskbar = createTaskbar({
  url: (view) => `nimbo://barra/src/renderer/bar.html?view=${view}&lang=${lang()}&accent=${process.platform === "win32" ? systemPreferences.getAccentColor().slice(0, 6) : ""}`,
  helper: windows,
  display: () => displayOf(dockState()),
  active: () => process.platform === "win32" && prefs.taskbarMode === true && dockState().edge === "bottom" && !mini,
  iconOf, warmIcons, launch: launchPin, log: barraLog,
  // Desde el menú de inicio: abrir una pastilla, escribirle a Nimbo o sus opciones
  onAction: (name, id) => {
    if (!win || win.isDestroyed()) return;
    if (name === "pill") win.webContents.send("open-pill", id);
    else if (name === "chat") win.webContents.send("quick-ask");
    else if (name === "options") options.open();
  },
  onShow: () => { if (win && !win.isDestroyed()) win.moveTop(); }, // Nimbo va encima de su barra
  onLayout: () => {
    W = prefs.taskbarMode === true ? (taskbar.on() ? 760 : 640) : 440; // en la barra, Nimbo y sus pastillas (con su nombre) a lo largo de ella
    if (win && !win.isDestroyed()) { placeWindow(); win.webContents.send("in-bar", inBarH()); }
    sendTasks();
  },
});
app.whenReady().then(() => {
  // (La primera vez se pone más abajo, después de serveAppFiles(): antes su página no se puede cargar.)
  // Cambió una pantalla o su área de trabajo (p. ej. la franja de la barra ya quedó reservada): todo vuelve a su sitio
  screen.on("display-metrics-changed", () => { taskbar.sync(); desk.sync(); if (win && !win.isDestroyed()) placeWindow(); });
});
function setTaskbarMode(on) {
  prefs.taskbarMode = on;
  savePrefs();
  W = on ? 640 : 440;
  if (win && !win.isDestroyed() && !mini) placeWindow();
  taskbar.sync();
  if (on) { windows.set(true); taskbarArming = true; setTimeout(() => windows.state(), 1500); } // primero se lee cómo estaba la barra; después se oculta
  else { windows.autoHide(prefs.taskbarPrevAutoHide === 1); setTimeout(() => windows.set(false), 600); }
}
ipcMain.on("task-do", (_e, action, h) => { windows.act(String(action), String(h)); });
app.whenReady().then(() => {
  setTimeout(() => {
    if (prefs.taskbarMode !== true || !windows.running?.()) bootLog(`revisión a los 20 s · barra ${prefs.taskbarMode === true ? "activada" : "apagada"} · lector ${windows.running?.() ? "corriendo" : "SIN correr"}`);
    if (prefs.taskbarMode === true && windows.running && !windows.running()) { barraLog("revisión: el lector no corría, se prende"); try { windows.set(true); } catch {} sendTasks(); }
  }, 20_000);
  if (prefs.taskbarMode !== true) return;
  barraLog("arranque de Nimbo: se prende la barra");
  try { windows.set(true); } catch (e) { barraLog("windows.set falló: " + e.message); } // un fallo aquí NO puede impedir que salgan las ancladas
  sendTasks(); // las ancladas salen ya: al encender el PC el lector de ventanas puede tardar en responder
  importWindowsPins();
  // Quien tenía "Iniciar con Windows" con la entrada Run o con la tarea programada pasa al acceso directo de Inicio (una vez)
  if (process.platform === "win32" && prefs.autostartV !== 3) {
    const had = runKeyOn() || prefs.autostartV === 2 || psTask(`if (Get-ScheduledTask -TaskName '${TASK}' -ErrorAction SilentlyContinue) { 'si' }`) === "si";
    prefs.autostartV = 3; savePrefs();
    if (had) setAutostart(true);
  }
});
app.on("before-quit", () => windows.stop());

// --- La aldea (village.js): cada carpeta con chats es una casa y cada chat, un aldeano. Ventana aparte, opaca (barata de dibujar). ---
const village = createVillage({
  listSessions: () => listSessions(CHAT_DIR, { limit: 60, includeScratch: true }),
  configFile: path.join(app.getPath("userData"), "aldea.json"), // qué chat vive en qué casa (texto editable: lo leen el vault y el Orquestador)
  page: () => `nimbo://aldea/src/renderer/village.html?lang=${lang()}`,
  preload: path.join(__dirname, "village-preload.js"),
  name: () => String(prefs.name ?? ""),
});
ipcMain.on("village-show", () => village.open());

// --- Conexiones y ajustes: el estado de cada conexión y las acciones del panel ---
// La app instalada no exige tener Node: un .cmd corre hook.js con el propio ejecutable de Nimbo
// en modo Node (ELECTRON_RUN_AS_NODE). En desarrollo se usa `node hook.js`.
function hookCommand() {
  if (!app.isPackaged) return undefined;
  if (process.platform !== "win32") {
    // macOS y Linux: un hook.sh. El .app y el .deb tienen una ruta fija y corren hook.js con su propio ejecutable en modo Node.
    // Un AppImage se monta en una carpeta distinta cada vez (y arrancarlo en cada evento sería lento): ahí se copia hook.js
    // a la carpeta de datos y se corre con el `node` del sistema.
    const sh = path.join(app.getPath("userData"), "hook.sh");
    let text;
    if (process.env.APPIMAGE) {
      const hookDir = path.join(app.getPath("userData"), "hook");
      fs.mkdirSync(path.join(hookDir, "src", "main"), { recursive: true });
      fs.copyFileSync(path.join(ROOT, "hook.js"), path.join(hookDir, "hook.js"));
      fs.copyFileSync(path.join(__dirname, "platform.js"), path.join(hookDir, "src", "main", "platform.js"));
      if (!findInPath(["node"])) throw new Error(t("El AppImage necesita Node.js para conectar los hooks. Instala Node.js o usa el paquete .deb."));
      text = `#!/bin/sh\nexec node "${path.join(hookDir, "hook.js")}"\n`;
    } else {
      text = `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${process.execPath}" "${path.join(ROOT, "hook.js")}"\n`;
    }
    if (!fs.existsSync(sh) || fs.readFileSync(sh, "utf8") !== text) fs.writeFileSync(sh, text);
    fs.chmodSync(sh, 0o755);
    return `"${sh}"`;
  }
  const cmd = path.join(app.getPath("userData"), "hook.cmd");
  const text = `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${process.execPath}" "${path.join(ROOT, "hook.js")}"\r\n`;
  if (fs.readFileSync(cmd, { encoding: "utf8", flag: "a+" }) !== text) fs.writeFileSync(cmd, text);
  return `"${cmd.replace(/\\/g, "/")}"`;
}
// Páginas que el panel puede abrir: una lista fija, la página nunca manda la URL.
const LINKS = { googleCloud: "https://console.cloud.google.com/auth/clients", ollama: "https://ollama.com/download", claude: "https://claude.com/claude-code", gh: "https://cli.github.com", connectors: "https://claude.ai/settings/connectors", spotifyDev: "https://developer.spotify.com/dashboard" };
const loginItem = () => (app.isPackaged ? {} : { path: process.execPath, args: [app.getAppPath()] });
// Iniciar con el sistema: Electron lo hace en Windows y macOS; en Linux se deja un archivo .desktop en la carpeta de autoinicio.
const linuxAutostart = () => path.join(process.env.XDG_CONFIG_HOME || path.join(require("os").homedir(), ".config"), "autostart", "nimbo.desktop");
// Windows: un acceso directo en la carpeta Inicio del usuario (lo abre explorer al iniciar sesión). Historia (2026-11-01): la entrada Run del
// registro dejó de ejecutarse (del 28 al 31-oct ningún encendido arrancó Nimbo) y una TAREA PROGRAMADA sí arranca pero la ventana pierde la
// transparencia (rectángulo oscuro, pastillas cuadradas: Chromium no compone bien un proceso hijo del servicio de tareas). El .lnk de Inicio
// arranca por explorer, con transparencia, y además fuera del contenedor de la app de Claude (ver CLAUDE.md, "Carpeta de datos VIRTUAL").
const TASK = "Nimbo"; // la tarea de la 0.9.34–0.9.38: se quita si existe
const psTask = (script) => { try { return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 20_000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
const startupLnk = () => path.join(process.env.APPDATA || app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Nimbo.lnk");
const runKeyOn = () => app.getLoginItemSettings(loginItem()).openAtLogin;
const autostartOn = () => (process.platform === "linux" ? fs.existsSync(linuxAutostart()) : process.platform === "win32" ? fs.existsSync(startupLnk()) : runKeyOn());
function setAutostart(on) {
  if (process.platform === "win32") {
    if (runKeyOn()) app.setLoginItemSettings({ ...loginItem(), openAtLogin: false }); // nada de arranques dobles
    psTask(`Unregister-ScheduledTask -TaskName '${TASK}' -Confirm:$false -ErrorAction SilentlyContinue`);
    if (!on) return fs.rmSync(startupLnk(), { force: true });
    fs.mkdirSync(path.dirname(startupLnk()), { recursive: true });
    const ok = shell.writeShortcutLink(startupLnk(), "create", { target: process.execPath, args: app.isPackaged ? "" : `"${app.getAppPath()}"`, cwd: ROOT, description: "Nimbo", icon: process.execPath, iconIndex: 0 });
    if (!ok) { bootLog("no se pudo crear el acceso directo de Inicio: queda la entrada Run"); app.setLoginItemSettings({ ...loginItem(), openAtLogin: true }); }
    return;
  }
  if (process.platform !== "linux") return app.setLoginItemSettings({ ...loginItem(), openAtLogin: on });
  if (!on) return fs.rmSync(linuxAutostart(), { force: true });
  fs.mkdirSync(path.dirname(linuxAutostart()), { recursive: true });
  const exe = process.env.APPIMAGE || process.execPath;
  fs.writeFileSync(linuxAutostart(), `[Desktop Entry]\nType=Application\nName=Nimbo\nExec="${exe}"${app.isPackaged ? "" : ` "${app.getAppPath()}"`}\nX-GNOME-Autostart-enabled=true\n`);
}
const ghStatus = () => new Promise((resolve) => {
  execFile("gh", ["auth", "status"], { windowsHide: true, timeout: 10_000 }, (err) => resolve(!err ? "on" : err.code === "ENOENT" ? "missing" : "off"));
});
async function setupStatus() {
  let hookState = "error"; // settings.json ilegible
  try { hookState = hooks.status(hookCommand()); } catch {}
  const t = trello.cached();
  return {
    name: String(prefs.name ?? ""),
    claude: claudeFound(),
    hooks: hookState,
    github: await ghStatus(),
    trello: t && t.boards.length ? t.boards.length : null,
    telegram: telegram.status(),
    ai: await aiState(),
    mail: { on: prefs.mailRead === true, count: mail.cached().emails.length, important: mail.cached().emails.filter((e) => e.important).length },
    spotify: !spotifyApi.configured() ? null : spotifyApi.connected(), // null = sin Client ID · false = falta entrar
    google: { configured: google.configured(), connected: google.connected(), bridge: !!prefs.googleBridge?.folder, ...instinct.status(), neo: neoName() },
    theme: prefs.theme,
    voice: voiceReady() ? prefs.speak === true : null, // null = no hay servicio de voz configurado
    wake: process.platform === "win32" ? prefs.wakeWord === true : null, // null = no se puede (solo Windows)
    taskbar: process.platform === "win32" ? prefs.taskbarMode === true : null,
    whatsappRead: prefs.whatsappRead === true,
    whatsappBrain: prefs.whatsappRead === true ? await wa.brain() : "",
    autostart: autostartOn(),
    platform: process.platform,
  };
}
// --- Ver la pantalla: UN pantallazo, solo cuando tú pulsas 🖥 en el chat ---
// No hay vista en vivo ni capturas automáticas. Se toma la pantalla donde está el cursor, se
// reduce a lo que Claude aprovecha (1568 px de lado) y vuelve a la página como miniatura: tú
// decides si la mandas. Nimbo se excluye de su propia captura para no tapar lo que hay debajo.
const SHOT_MAX_SIDE = 1568;
ipcMain.handle("screenshot", async () => {
  if (!win || win.isDestroyed() || mini) return null;
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const px = { width: display.size.width * display.scaleFactor, height: display.size.height * display.scaleFactor };
    const k = Math.min(1, SHOT_MAX_SIDE / Math.max(px.width, px.height));
    const thumbnailSize = { width: Math.round(px.width * k), height: Math.round(px.height * k) };
    win.setContentProtection(true);
    await new Promise((r) => setTimeout(r, 150)); // que Windows alcance a ocultar la ventana de la captura
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize });
    const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
    if (!source || source.thumbnail.isEmpty()) return null;
    const size = source.thumbnail.getSize();
    return { media_type: "image/jpeg", data: source.thumbnail.toJPEG(82).toString("base64"), width: size.width, height: size.height };
  } catch {
    return null;
  } finally {
    if (!win.isDestroyed()) win.setContentProtection(false);
  }
});

// --- Voz: la página pide el audio de una respuesta; aquí se decide con qué voz (el tema activo) ---
// Devuelve el mp3 o null. null = en silencio, sin avisos: voz apagada, sonidos silenciados, sin
// servicio configurado, sin internet o el servicio falló (una sola llamada, sin reintentos).
const voiceReady = () => speechUrl(prefs.ttsUrl) !== null;
ipcMain.handle("tts", (_e, text) => {
  if (prefs.speak !== true || muted || mini || !voiceReady()) return null;
  return fetchSpeech(prefs.ttsUrl, text, prefs.theme);
});
function setTheme(id) {
  if (!["jarvis", "cloud"].includes(id)) return;
  prefs.theme = id;
  savePrefs();
  win.webContents.send("theme", id); // la página corta lo que estuviera diciendo: la siguiente respuesta ya sale con la otra voz
}
function setSpeak(on) {
  prefs.speak = on === true;
  savePrefs();
  win.webContents.send("voice", prefs.speak);
}

ipcMain.handle("setup", () => setupStatus());
ipcMain.handle("setup-do", async (_e, action, value) => {
  let error;
  try {
    switch (String(action)) {
      case "hooks-on": hooks.install(hookCommand()); break;
      case "hooks-off": hooks.uninstall(); break;
      case "name":
        prefs.name = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
        savePrefs();
        win.webContents.send("name", prefs.name);
        break;
      case "autostart": setAutostart(value === true); break;
      case "whatsapp": if (process.platform !== "win32") break; // lee las notificaciones de Windows: solo existe allí
        prefs.whatsappRead = value === true; savePrefs(); watchWhatsapp(); break;
      case "theme": setTheme(String(value)); break;
      case "speak": setSpeak(value === true); break;
      case "wake": prefs.wakeWord = value === true; savePrefs(); syncWake(); break;
      case "taskbar": setTaskbarMode(value === true); break;
      case "whatsapp-rules": shell.openPath(wa.rulesFile); break;
      case "trello": await refreshTrello(); break;
      case "spotify-id": {
        const id = String(value ?? "").trim().toLowerCase();
        if (id && !CLIENT_ID.test(id)) throw new Error(t("Ese no parece un Client ID de Spotify (son 32 letras y números)."));
        if (id !== prefs.spotifyClientId) spotifyApi.logout();
        prefs.spotifyClientId = id;
        savePrefs();
        break;
      }
      case "spotify-login":
        if (!safeStorage.isEncryptionAvailable()) throw new Error(t("Windows no puede cifrar el token en este equipo."));
        // No se espera: el permiso se da en el navegador y puede tardar. Al volver se avisa a la página.
        spotifyApi.login().then((ok) => { if (win && !win.isDestroyed()) win.webContents.send("spotify", ok); });
        break;
      case "spotify-logout": spotifyApi.logout(); break;
      case "google-client": {
        const [gid = "", secret = ""] = String(value ?? "").split("\n").map((x) => x.trim());
        if (!GOOGLE_ID.test(gid)) throw new Error(t("Ese no parece un ID de cliente de Google (termina en .apps.googleusercontent.com)."));
        if (!GOOGLE_SECRET.test(secret)) throw new Error(t("Ese no parece el secreto del cliente (empieza por GOCSPX-)."));
        if (!safeStorage.isEncryptionAvailable()) throw new Error(t("Windows no puede cifrar el token en este equipo."));
        google.logout();
        prefs.googleClientId = gid;
        savePrefs();
        fs.writeFileSync(googleFile, safeStorage.encryptString(JSON.stringify({ secret })));
        googleCreds = { secret };
        break;
      }
      case "google-login": google.login(); break; // no se espera: el permiso se da en el navegador
      case "google-logout": instinct.stop(); google.logout(); health.set("google", true); health.set("neo", true); break; // saliste tú: no es una caída
      case "instinct-name":
        prefs.instinctName = String(value ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 24);
        savePrefs();
        win?.webContents.send("instinct-name", neoName());
        break;
      case "google-bridge": {
        // La carpeta compartida con Instinct: Nimbo la crea (con drive.file solo puede tocar lo que él crea) con sus dos documentos.
        const folder = await google.folder("Nimbo e Instinct");
        const para = await google.doc(folder.id, "Para Nimbo", "Aquí Instinct anota lo que es para Nimbo (una línea por cosa, con fecha y etiqueta: [nota], [idea], [calendario], [tarea]).\n");
        const de = await google.doc(folder.id, "De Nimbo", "Aquí Nimbo le deja a Instinct lo que tiene que contarte.\n");
        prefs.googleBridge = { folder: folder.id, para: para.id, de: de.id, link: /^https:\/\/drive\.google\.com\//.test(folder.link ?? "") ? folder.link : "" };
        savePrefs();
        instinct.restart(); // ya hay carpeta: empieza a escuchar sus avisos
        break;
      }
      case "telegram-token": {
        const token = String(value ?? "").trim();
        if (!telegram.TOKEN.test(token)) throw new Error(t("Ese no parece un token de bot de Telegram (se ve así: 123456789:AAH…)."));
        if (!safeStorage.isEncryptionAvailable()) throw new Error(t("Windows no puede cifrar el token en este equipo."));
        try { await telegram.verify(token); } catch { throw new Error(t("Telegram no aceptó ese token. Cópialo de nuevo desde @BotFather.")); }
        telegram.stop();
        telegramSaveToken(token);
        prefs.telegramChat = 0; // otro bot: hay que vincular de nuevo
        savePrefs();
        telegram.start();
        break;
      }
      case "mail-on": {
        const r = await refreshMail({ quiet: true }); // se comprueba de verdad antes de dejarlo activo (15–45 s)
        if (!r.ok) throw new Error(r.reason === "connector" ? t("No encuentro el conector de Gmail en tu Claude: actívalo en claude.ai y vuelve a intentar.") : t("No pude revisar el correo. Inténtalo de nuevo."));
        prefs.mailRead = true;
        savePrefs();
        win?.webContents.send("mail", { on: true, ...mail.cached() });
        break;
      }
      case "mail-off": prefs.mailRead = false; savePrefs(); mail.clear(); win?.webContents.send("mail", { on: false, ...mail.cached() }); break;
      case "mail-refresh": if (prefs.mailRead === true) await refreshMail(); break;
      case "ai-key": {
        const text = String(value ?? "");
        const id = text.slice(0, text.indexOf(":"));
        const key = text.slice(text.indexOf(":") + 1).trim();
        if (![...KEYED, "anthropic"].includes(id) || !KEY_FORMAT.test(key)) throw new Error(t("Esa clave no tiene el formato esperado."));
        if (!safeStorage.isEncryptionAvailable()) throw new Error(t("Windows no puede cifrar el token en este equipo."));
        const accepted = id === "anthropic" ? await claudeApi.verify(key) : await ai.verify(id, key);
        if (!accepted) throw new Error(t("{0} no aceptó esa clave.", id === "gemini" ? "Gemini" : id === "anthropic" ? "Claude (API)" : "OpenAI"));
        aiLoad()[id] = key;
        aiSave();
        break;
      }
      case "ollama-open": openOllama(); break;
      case "ollama-pull": {
        // Solo el modelo recomendado y solo con el clic del usuario; avisa el avance a la página cada segundo.
        if (aiPull) break;
        const controller = new AbortController();
        aiPull = { percent: 0, controller };
        let sentAt = 0;
        pullModel({ name: RECOMMENDED, signal: controller.signal, onProgress: (p) => {
          if (p.percent !== null) aiPull.percent = p.percent;
          if (Date.now() - sentAt > 1000) { sentAt = Date.now(); aiState().then((s) => win?.webContents.send("ai", s)); }
        } }).then(async (r) => {
          aiPull = null;
          const s = await aiState();
          win?.webContents.send("ai", s);
          if (r.error && r.error !== "cancelled") win?.webContents.send("ai-error", t("No pude descargar el modelo. Revisa tu conexión y que Ollama esté abierto."));
        });
        break;
      }
      case "ollama-pull-cancel": aiPull?.controller.abort(); break;
      case "ai-key-clear": {
        const id = String(value ?? "");
        if ([...KEYED, "anthropic"].includes(id)) {
          delete aiLoad()[id]; aiSave(); aiHistory.delete(id);
          if (id === "anthropic" && prefs.engine === "api") { prefs.engine = ""; savePrefs(); } // sin clave no hay motor API
        }
        break;
      }
      case "telegram-pair": if (telegram.pair()) telegram.start(); break;
      case "telegram-logout": telegram.stop(); telegram.logout(); telegramSaveToken(""); prefs.telegramChat = 0; savePrefs(); break;
      case "open":
        // "guide" = la guía de conexiones del README, en el idioma de la interfaz.
        if (value === "ai-guide") shell.openExternal(`https://github.com/FedericoChalaca/nimbo/blob/main/${lang() === "es" ? "README.es.md#12-otras-ias-opcional" : "README.md#12-other-ais-optional"}`);
        else if (value === "telegram-bot") { const b = telegram.status().bot; if (/^[A-Za-z0-9_]{4,32}$/.test(b)) shell.openExternal(`https://t.me/${b}`); }
        else if (value === "telegram-guide") shell.openExternal(`https://github.com/FedericoChalaca/nimbo/blob/main/${lang() === "es" ? "README.es.md#11-telegram-opcional" : "README.md#11-telegram-optional"}`);
        else if (value === "spotify-guide") shell.openExternal(`https://github.com/FedericoChalaca/nimbo/blob/main/${lang() === "es" ? "README.es.md#10-spotify-opcional" : "README.md#10-spotify-optional"}`);
        else if (value === "guide") shell.openExternal(`https://github.com/FedericoChalaca/nimbo/blob/main/${lang() === "es" ? "README.es.md#conectar-todo" : "README.md#connect-everything"}`);
        else if (value === "google-folder" && prefs.googleBridge?.link) shell.openExternal(prefs.googleBridge.link);
        else if (Object.hasOwn(LINKS, value)) shell.openExternal(LINKS[value]);
        break;
      case "done": prefs.onboarded = true; savePrefs(); break;
    }
  } catch (e) {
    error = String(e?.message ?? e).slice(0, 160);
  }
  const status = { ...(await setupStatus()), error };
  if (String(action).startsWith("ai-")) win?.webContents.send("ai", status.ai); // el selector del chat se actualiza solo
  return status;
});

// El menú de opciones. Sale con clic derecho sobre Nimbo, con el botón ⋮ de la isla y con el
// icono de Nimbo junto al reloj (por si a alguien no le funciona el clic derecho).
// La plantilla del menú: la usan el menú rápido (clic derecho) y la ventana de opciones (options.js), así nunca se desincronizan.
// Cada entrada lleva un id; la ventana de opciones las ordena por secciones y les agrega una explicación.
function menuTemplate() {
  return [
    { id: "options", label: t("Opciones…"), click: () => options.open() },
    { id: "mail-open", label: t("Revisar correo"), click: () => win.webContents.send("mail-open-ui") },
    { id: "setup", label: t("Conexiones y ajustes…"), click: () => win.webContents.send("setup-open") },
    { type: "separator" },
    {
      id: "mini", label: t("Modo mini  ({0})", MINI_SHORTCUT.replace("Control", "Ctrl")),
      type: "checkbox",
      checked: mini,
      click: () => setMini(!mini),
    },
    {
      id: "mini-corner", label: t("Esquina del modo mini"),
      submenu: [
        ["top-left", t("Arriba a la izquierda")],
        ["top-right", t("Arriba a la derecha")],
        ["bottom-left", t("Abajo a la izquierda")],
        ["bottom-right", t("Abajo a la derecha")],
      ].map(([id, label]) => ({
        label,
        type: "radio",
        checked: corner === id,
        click: () => {
          corner = id;
          savePrefs();
          if (mini) placeWindow();
        },
      })),
    },
    {
      id: "theme", label: t("Apariencia"),
      submenu: [
        ["jarvis", "JARVIS"],
        ["cloud", t("Nube")],
      ].map(([id, label]) => ({
        label,
        type: "radio",
        checked: prefs.theme === id,
        click: () => setTheme(id),
      })),
    },
    {
      id: "lang", label: "Idioma / Language",
      submenu: [
        ["es", "Español"],
        ["en", "English"],
      ].map(([id, label]) => ({
        label,
        type: "radio",
        checked: lang() === id,
        click: () => {
          prefs.lang = id;
          savePrefs();
          win.loadURL(pageUrl()); // la página se recarga en el idioma nuevo
          watchWhatsapp();
          setTimeout(pollGithub, 3000);
        },
      })),
    },
    { id: "trello-refresh", label: t("Actualizar Trello"), click: () => refreshTrello() },
    ...(updateInfo ? [{ id: "update-now", label: t("⬆ Actualizar Nimbo a {0}", updateInfo.version), click: () => win.webContents.send("update", updateInfo) }] : []),
    { id: "update-check", label: t("Buscar actualizaciones"), click: () => checkUpdates({ manual: true }) },
    { id: "update-auto", label: t("Avisarme de versiones nuevas"), type: "checkbox", checked: prefs.updateCheck === true, click: (item) => { prefs.updateCheck = item.checked; savePrefs(); if (item.checked) checkUpdates(); } },
    { id: "quiet", label: t("Silencio si estoy mirando la terminal"), type: "checkbox", checked: prefs.quietWhenWatching !== false, click: (item) => { prefs.quietWhenWatching = item.checked; savePrefs(); } },
    {
      id: "wa-read", label: t("Leer mensajes de WhatsApp (los resume tu Claude)"),
      type: "checkbox",
      checked: prefs.whatsappRead === true,
      click: (item) => {
        prefs.whatsappRead = item.checked;
        savePrefs();
        watchWhatsapp();
      },
    },
    { id: "remote-neo", label: t("Control remoto por WhatsApp (con tu IA de WhatsApp)"), type: "checkbox", checked: prefs.remoteNeo === true, enabled: !!prefs.googleBridge?.para,
      click: (item) => { prefs.remoteNeo = item.checked; savePrefs(); } },
    { id: "wa-rules", label: t("Reglas de WhatsApp…"), enabled: prefs.whatsappRead === true, click: () => shell.openPath(wa.rulesFile) },
    {
      id: "engine", label: t("Motor de Nimbo"),
      submenu: [
        ["", t("Suscripción de Claude (usa tu plan; un poco más lento)")],
        ["api", aiLoad().anthropic ? t("API de Claude (más rápido; gasta tus créditos de API)") : t("API de Claude (primero pega tu clave en Conexiones → Otras IAs)")],
      ].map(([value, label]) => ({
        label, type: "radio", checked: (prefs.engine === "api" ? "api" : "") === value, enabled: value === "" || !!aiLoad().anthropic,
        click: () => { prefs.engine = value; savePrefs(); },
      })),
    },
    { id: "new-chat", label: t("Nueva conversación"), click: () => { orchestrator.reset(); aiHistory.clear(); } },
    { id: "village", label: t("Aldea de agentes"), click: () => village.open() },
    { id: "prep", label: t("Preparar el PC para jugar…"), visible: process.platform === "win32", click: openPrep },
    { type: "separator" },
    {
      id: "phone-alerts", label: t("Avisos al celular (Telegram)"),
      enabled: telegram.status().paired,
      submenu: [
        ["claude", "Claude Code: terminó un trabajo o te necesita"], ["reminders", "Recordatorios"], ["mail", "Correo importante"],
        ["whatsapp", "WhatsApp urgente (solo el nombre del chat)"], ["onlyAway", "Solo si estoy lejos del PC"],
      ].map(([key, label]) => ({
        label: t(label), type: "checkbox", checked: alertCfg()[key] === true,
        click: (item) => { prefs.telegramAlerts = { ...alertCfg(), [key]: item.checked }; savePrefs(); },
      })),
    },
    {
      id: "taskbar", label: t("Nimbo como barra de tareas"),
      type: "checkbox",
      checked: prefs.taskbarMode === true,
      visible: process.platform === "win32",
      click: (item) => setTaskbarMode(item.checked),
    },
    {
      id: "desk", label: t("Widgets en el escritorio"),
      visible: process.platform === "win32",
      submenu: [
        { label: t("Mostrarlos"), type: "checkbox", checked: desk.on(), click: (item) => desk.toggle(item.checked) },
        { label: t("Organizarlos…"), click: () => desk.organize() },
        // Sin los iconos de Windows solo se ve lo de tus carpetas. Vuelven al desmarcarlo, al apagar los widgets o al cerrar Nimbo.
        { label: t("Despejar el escritorio (esconder los iconos de Windows)"), type: "checkbox", checked: desk.bare(), enabled: desk.on(), click: (item) => desk.setBare(item.checked) },
      ],
    },
    {
      // El fondo de Windows no se cambia: el animado es una ventana de Nimbo que va encima de él y debajo de todo lo demás
      id: "wall", label: t("Fondo de pantalla animado"),
      visible: process.platform === "win32",
      submenu: [
        ...[{ id: "", name: "El de Windows" }, ...WALLS].map((w) => ({ label: t(w.name), type: "radio", checked: desk.wall() === w.id, click: () => desk.setWall(w.id) })),
        { type: "separator" },
        { label: t("Fondo quieto (sin movimiento)"), type: "checkbox", checked: desk.still(), enabled: desk.wall() !== "", click: (item) => desk.setStill(item.checked) },
      ],
    },
    {
      // También se puede arrastrar: cerca de un borde se pega ahí; lejos, queda flotando.
      id: "dock", label: t("Posición de Nimbo"),
      submenu: [["top", t("Arriba")], ["bottom", t("Abajo")], ["left", t("A la izquierda")], ["right", t("A la derecha")], ["float", t("Flotando")]].map(([edge, label]) => ({
        label, type: "radio", checked: dockState().edge === edge, click: () => setDock({ ...dockState(), edge }),
      })).concat(screen.getAllDisplays().length > 1 ? [{ type: "separator" }, { label: t("Pasar a la otra pantalla"), click: () => {
        const all = screen.getAllDisplays();
        const now = displayOf(dockState());
        setDock({ ...dockState(), display: all[(all.findIndex((d) => d.id === now.id) + 1) % all.length].id, x: undefined, y: undefined });
      } }] : []),
    },
    {
      id: "wake", label: t("«Oye Nimbo»: escuchar siempre"),
      type: "checkbox",
      checked: prefs.wakeWord === true,
      visible: process.platform === "win32",
      click: (item) => { prefs.wakeWord = item.checked; savePrefs(); syncWake(); },
    },
    {
      id: "cue", label: t("Decir «te escucho» al llamarlo"),
      type: "checkbox",
      checked: prefs.cueVoice !== false,
      visible: process.platform === "win32",
      click: (item) => { prefs.cueVoice = item.checked; savePrefs(); },
    },
    {
      id: "piper", label: t("Voz amable de Piper (en D:\\piper)"),
      type: "checkbox",
      checked: prefs.voiceEngine === "piper",
      visible: havePiper(),
      click: (item) => { prefs.voiceEngine = item.checked ? "piper" : ""; savePrefs(); warmPhrases(); },
    },
    {
      id: "wake-log", label: t("Historial de «Oye Nimbo»"),
      visible: process.platform === "win32" && fs.existsSync(WAKE_LOG),
      click: () => shell.openPath(WAKE_LOG),
    },
    {
      id: "speak", label: t("Leer las respuestas en voz alta"),
      type: "checkbox",
      checked: prefs.speak === true,
      enabled: voiceReady(),
      click: (item) => setSpeak(item.checked),
    },
    {
      id: "lolTips", label: t("Consejos en tus partidas de LoL (1 consulta a Claude por partida)"),
      type: "checkbox",
      checked: prefs.lolTips !== false,
      click: (item) => { prefs.lolTips = item.checked; savePrefs(); },
    },
    {
      id: "neoAloud", label: t("Leer en voz alta lo que te deja {0}", neoName()),
      type: "checkbox",
      checked: prefs.neoAloud !== false,
      click: (item) => { prefs.neoAloud = item.checked; savePrefs(); },
    },
    {
      id: "mute", label: t("Silenciar sonidos"),
      type: "checkbox",
      checked: muted,
      click: (item) => {
        muted = item.checked;
        win.webContents.send("muted", muted);
      },
    },
    { type: "separator" },
    { id: "quit", label: t("Salir"), click: () => app.quit() },
  ];
}
// El menú rápido (clic derecho en Nimbo y en su ícono de la bandeja): lo de todos los días a la vista y el resto en «Más opciones».
// (Hasta la 0.9.64 eran los 32 renglones seguidos: no cabía en la pantalla y había que bajar con una flecha.)
const QUICK = [["options", "setup"], ["new-chat", "mail-open", "village", "prep", "update-now"], ["mini", "taskbar", "desk", "wall", "dock", "theme", "mute"]];
function quickMenu() {
  const all = menuTemplate().filter((m) => m.type !== "separator" && m.visible !== false);
  const pick = (id) => all.find((m) => m.id === id);
  const out = [];
  for (const group of QUICK) { const items = group.map(pick).filter(Boolean); if (items.length) out.push(...items, { type: "separator" }); }
  const rest = all.filter((m) => m.id !== "quit" && !QUICK.flat().includes(m.id));
  return [...out, { label: t("Más opciones"), submenu: rest }, { type: "separator" }, pick("quit")];
}
const buildMenu = () => Menu.buildFromTemplate(quickMenu());
ipcMain.on("menu", () => buildMenu().popup({ window: win }));
// La ventana de opciones (botón ⋮ y clic en el icono junto al reloj); el clic derecho sigue siendo el menú rápido.
const options = createOptions({
  template: menuTemplate, page: () => `nimbo://opciones/src/renderer/options.html?lang=${lang()}`,
  preload: path.join(__dirname, "options-preload.js"), icon: path.join(ROOT, "assets", "icon.png"), skip: ["options", "quit", "setup"],
});
ipcMain.on("options-open", () => options.open());
ipcMain.handle("app-version", () => app.getVersion());
ipcMain.on("opt-copy", (_e, text) => clipboard.writeText(String(text ?? "").slice(0, 20_000)));
function createTray() {
  const icon = nativeImage.createFromPath(path.join(ROOT, "assets", "icon.png"));
  if (icon.isEmpty()) return; // sin icono no hay bandeja; el resto de Nimbo sigue igual
  tray = new Tray(icon.resize({ width: 32, height: 32 }));
  tray.setToolTip("Nimbo");
  const open = () => tray.popUpContextMenu(buildMenu()); // se arma en el momento: las marcas reflejan el estado actual
  tray.on("click", () => (ghostTimer ? ghost(false) : options.open())); // clic: la ventana de opciones (o saca a Nimbo del modo fantasma); clic derecho: el menú rápido
  tray.on("right-click", open);
  if (process.env.NIMBO_DEBUG) console.error("bandeja:", JSON.stringify(tray.getBounds()));
}

// --- Permisos: una tarjeta a la vez ---
let pending = null; // la tarjeta abierta: { id, remoteId, payload, finish(decision) }
// Cola (idea de Coucou, que guarda hasta 5): con varios chats a la vez, la segunda pregunta ya no se va directo a la terminal; espera su turno
// (cada una con su propio plazo desde que llegó). Más de 4 esperando → esa sí va a la terminal.
const queue = [];
const MAX_QUEUE = 4;
const sendQueue = () => { if (win && !win.isDestroyed()) win.webContents.send("permission-queue", queue.length); };

ipcMain.on("decision", (_e, decision, rid) => { if (pending && pending.id === rid) pending.finish(decision); });

/** Pone una petición en la tarjeta (y, si llevas ≥ 2 min sin tocar el PC, también la pregunta por WhatsApp). */
function present(me) {
  pending = me;
  const payload = me.payload;
  if (prefs.remoteNeo === true && prefs.googleBridge?.para && powerMonitor.getSystemIdleTime() >= 120) {
    const ti = payload.tool_input ?? {};
    const what = String(ti.command ?? ti.file_path ?? ti.url ?? ti.description ?? "").replace(/\s+/g, " ").slice(0, 300);
    const summary = t("Claude (chat «{0}») pide permiso: {1} {2}", payload.title || "?", String(payload.tool_name ?? ""), what);
    clearTimeout(me.timer);
    me.timer = setTimeout(() => me.finish(""), 10 * 60_000); // por WhatsApp se tarda más: hasta 10 min, luego la terminal pregunta
    remoteNeo.askPermission(summary, (d) => me.finish(d)).then((q) => { if (q) me.remoteQ = q; }).catch(() => {});
  }
  taskbar?.closeStart?.();
  win.webContents.send("permission", { ...payload, rid: me.id });
  sendQueue();
}
function askPermission(payload, nonce, res) {
  const reply = (decision) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ decision, mac: mac(`res:${nonce}:${decision}`) }));
  };
  // Nimbo en mini (jugando) o la cola llena: la pregunta va a la terminal.
  if (mini || !win || win.isDestroyed() || queue.length >= MAX_QUEUE) return reply("");

  const me = {
    id: nonce,
    remoteId: crypto.randomUUID(), // el celular decide con este id, nunca con el nonce del hook
    payload,
    timer: null,
    done: false,
    finish(decision) {
      // Cada petición solo se cierra a sí misma (su tarjeta o su puesto en la cola), nunca la de la siguiente.
      if (me.done) return;
      me.done = true;
      clearTimeout(me.timer);
      if (me.remoteQ) remoteNeo.forget(me.remoteQ); // respondiste en el PC: la pregunta de WhatsApp ya no vale
      if (!res.writableEnded) reply(["allow", "always", "deny"].includes(decision) ? decision : "");
      if (pending === me) {
        pending = null;
        if (!win.isDestroyed()) win.webContents.send("permission-done");
        const next = queue.shift();
        if (next && !win.isDestroyed()) present(next); else sendQueue();
      } else {
        const i = queue.indexOf(me);
        if (i >= 0) { queue.splice(i, 1); sendQueue(); }
      }
    },
  };
  me.timer = setTimeout(() => me.finish(""), DECISION_TIMEOUT);
  // Claude Code mató el hook (o respondiste en la terminal): quita la tarjeta o el puesto en la cola.
  res.on("close", () => me.finish(""));
  if (pending) { queue.push(me); sendQueue(); return; }
  present(me);
}

// Solo escucha en 127.0.0.1 y solo acepta mensajes firmados por hook.js, cada uno una vez.
const seenNonces = new Set();
http
  .createServer((req, res) => {
    // La vuelta del permiso de Spotify (spotify-api.js): solo vale con una entrada en curso y su `state`.
    // La vuelta del permiso de Google (google.js): igual que Spotify, solo con una entrada en curso y su `state`.
    if (req.method === "GET" && req.url.startsWith("/google?") && req.headers.host === `127.0.0.1:${PORT}`) {
      google.callback(new URLSearchParams(req.url.slice(8))).then((ok) => {
        res.writeHead(ok ? 200 : 400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(`<!doctype html><meta charset="utf-8"><title>Nimbo</title><body style="font:16px Segoe UI,sans-serif;background:#0b0c0e;color:#eceef2;display:grid;place-items:center;height:100vh;margin:0"><p>${ok ? t("Tu Google quedó conectado con Nimbo. Ya puedes cerrar esta pestaña.") : t("No se pudo conectar tu Google. Vuelve a Nimbo e inténtalo de nuevo.")}</p>`);
        if (ok && win && !win.isDestroyed()) win.webContents.send("agenda-changed");
        if (ok) { googleUnreadable = false; health.set("google", true); if (prefs.googleBridge?.para) instinct.restart(); }
      });
      return;
    }
    if (req.method === "GET" && req.url.startsWith("/spotify?") && req.headers.host === `127.0.0.1:${PORT}`) {
      spotifyApi.callback(new URLSearchParams(req.url.slice(9))).then((ok) => {
        res.writeHead(ok ? 200 : 400, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(`<!doctype html><meta charset="utf-8"><title>Nimbo</title><body style="font:16px Segoe UI,sans-serif;background:#0b0c0e;color:#eceef2;display:grid;place-items:center;height:100vh;margin:0"><p>${ok ? t("Spotify quedó conectado con Nimbo. Ya puedes cerrar esta pestaña.") : t("No se pudo conectar Spotify. Vuelve a Nimbo e inténtalo de nuevo.")}</p>`);
      });
      return;
    }
    if (req.method !== "POST" || !["/hook", "/permission"].includes(req.url) || req.headers.host !== `127.0.0.1:${PORT}`) {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1 << 20) req.destroy();
    });
    req.on("end", () => {
      const nonce = String(req.headers["x-nimbo-nonce"] ?? "");
      if (!nonce || !sameMac(req.headers["x-nimbo-mac"], mac(`req:${nonce}:${body}`))) {
        res.writeHead(401).end();
        return;
      }
      if (seenNonces.has(nonce)) {
        res.writeHead(401).end();
        return;
      }
      seenNonces.add(nonce);
      if (seenNonces.size > 5000) { let n = 1000; for (const old of seenNonces) { seenNonces.delete(old); if (--n === 0) break; } }
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        res.writeHead(400).end();
        return;
      }
      // Qué chat es: el título de la barra lateral (o la carpeta si no tiene título).
      payload.title = sessionTitle(payload.transcript_path) ||
        (path.resolve(String(payload.cwd ?? "")) === CHAT_DIR ? "Nimbo" : path.basename(String(payload.cwd ?? "")));
      // Cuánto contexto lleva ese chat: al empezar y al terminar cada turno (y entre herramientas, solo si la transcripción creció).
      if (["UserPromptSubmit", "Stop", "PostToolUse", "SessionStart"].includes(payload.hook_event_name)) payload.context = sessionContext(payload.transcript_path);
      try { alerts.onHook(payload); } catch {} // avisos al celular (solo el título del chat y el nombre de la herramienta)
      try { remote.onHook(payload); } catch {} // estado de los chats para la app del iPhone
      if (req.url === "/permission") return askPermission(payload, nonce, res);
      res.writeHead(204).end();
      const deliver = () => { if (win && !win.isDestroyed()) win.webContents.send("hook", payload); try { village.hook(payload); } catch {} };
      // "Silencio si estoy mirando": si el trabajo terminó con la terminal o el chat de Claude al frente, la isla no suena (solo cambia de estado).
      if (payload.hook_event_name === "Stop" && prefs.quietWhenWatching !== false) foreground().then((name) => { payload.watching = isWatching(name); deliver(); }, deliver);
      else deliver();
    });
  })
  .listen(PORT, "127.0.0.1");

// --- Versiones nuevas (updates.js): solo si el dueño lo aceptó. Avisa; en Windows con la app instalada baja el instalador, verifica su SHA-256 y lo abre. ---
let updateInfo = null; // la versión más nueva que se encontró (o null)
async function checkUpdates({ manual = false } = {}) {
  if (prefs.updateCheck !== true && !manual) return;
  try {
    const info = await updates.latest({ current: app.getVersion(), platform: process.platform, arch: process.arch });
    updateInfo = info && { ...info, current: app.getVersion() };
    if (!info) { if (manual) win?.webContents.send("update-none", app.getVersion()); return; }
    if (!manual && Date.now() < (prefs.updateLater ?? 0)) return; // "Más tarde": no vuelve a avisar hasta mañana
    win?.webContents.send("update", updateInfo);
  } catch { if (manual) win?.webContents.send("update-none", ""); }
}
async function askUpdateConsent() {
  if (prefs.updateCheck !== undefined || process.env.CI || process.env.NIMBO_SMOKE_EXE) return;
  const r = await dialog.showMessageBox({ type: "question", title: "Nimbo", message: t("¿Quieres que Nimbo te avise cuando salga una versión nueva?"),
    detail: t("Nimbo mirará la página de versiones de Nimbo en GitHub un par de veces al día. No envía nada tuyo. Lo cambias cuando quieras en el menú (clic derecho → Avisarme de versiones nuevas)."),
    buttons: [t("Sí, avisarme"), t("No, gracias")], defaultId: 0, cancelId: 1, noLink: true });
  prefs.updateCheck = r.response === 0;
  savePrefs();
  if (prefs.updateCheck) checkUpdates();
}
// Tras actualizar: qué trae la versión nueva (se lee de su página en GitHub, solo con el aviso de versiones aceptado).
async function showWhatsNew() {
  const cur = app.getVersion();
  if (prefs.lastVersion && prefs.lastVersion !== cur && updates.isNewer(cur, prefs.lastVersion))
    win?.webContents.send("whatsnew", { version: cur, notes: prefs.updateCheck === true ? await updates.notesFor(cur) : [] });
  if (prefs.lastVersion !== cur) { prefs.lastVersion = cur; savePrefs(); }
}
ipcMain.handle("update-install", async () => {
  const info = updateInfo;
  if (!info) return { error: "none" };
  const openPage = () => { shell.openExternal(info.page); return { opened: true }; };
  if (process.platform !== "win32" || !app.isPackaged || !info.asset) return openPage(); // Linux, macOS o desde el código: la página de la versión
  const r = await updates.download(info.asset, path.join(app.getPath("temp"), "nimbo-update"), { onProgress: (p) => win?.webContents.send("update-progress", p) });
  if (r.error === "nodigest" || r.error === "url") return openPage(); // sin forma de verificarlo no se instala nada
  if (r.error) return { error: r.error };
  require("child_process").spawn(r.file, [], { detached: true, stdio: "ignore" }).unref(); // el instalador reemplaza a Nimbo y lo vuelve a abrir
  setTimeout(() => app.quit(), 500);
  return { ok: true };
});
ipcMain.on("update-later", () => { prefs.updateLater = Date.now() + 24 * 3600_000; savePrefs(); });

// Sin esto Windows no muestra las notificaciones de una app sin instalador.
app.setAppUserModelId("Nimbo");
app.whenReady().then(() => {
  if (process.platform === "darwin") app.dock?.hide(); // una app de la barra superior: sin icono en el Dock
  serveAppFiles();
  // Quien quedó pegado a la esquina de abajo de un lado en modo barra (ver snapEdge) pasa a esa esquina de la barra
  if (process.platform === "win32" && prefs.taskbarMode === true && ["left", "right"].includes(prefs.dock?.edge) && prefs.dock.pos >= 0.97) {
    prefs.dock = { edge: "bottom", display: prefs.dock.display, pos: prefs.dock.edge === "left" ? 0 : 1 };
    savePrefs();
  }
  createWindow();
  createTray();
  taskbar.sync(); // la barra de Nimbo, si toca
  setTimeout(() => desk.start(), 2500); // los widgets del escritorio, si los dejaste puestos (después de que Nimbo ya esté a la vista)
  globalShortcut.register(MINI_SHORTCUT, () => setMini(!mini));
  globalShortcut.register(ASK_SHORTCUT, () => { if (mini) setMini(false); win.webContents.send("quick-ask"); });
  setTimeout(pollGithub, 8000);
  setTimeout(checkPlan, 7000); // después del saludo
  setTimeout(showWhatsNew, 12_000);
  setTimeout(() => (prefs.updateCheck === undefined ? askUpdateConsent() : checkUpdates()), 45_000);
  setInterval(checkUpdates, 6 * 3600_000);
  setInterval(checkPlan, 30 * 60_000);
  watchWhatsapp();
  if (telegram.status().token) telegram.start();
  remote.listen();
  setTimeout(refreshTrelloIfStale, 90_000); // después de arrancar, para no competir con el inicio
  setInterval(refreshTrelloIfStale, 15 * 60_000); // reintentos, y por si el PC queda prendido varios días
  setInterval(checkReminders, 15_000);
  setTimeout(checkReminders, 5000); // los que vencieron con el PC apagado avisan al arrancar
  setInterval(pollGithub, 5 * 60_000);
  // Micrófono sí (solo audio, solo esta ventana); cámara y demás permisos, no.
  // Al pedir permiso Electron manda mediaTypes [...]; al consultarlo, mediaType "audio"/"video".
  const audioOnly = (perm, d) => perm === "media" && !(d?.mediaTypes ?? []).includes("video") && d?.mediaType !== "video";
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb, details) => cb(audioOnly(perm, details)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm, _origin, details) => audioOnly(perm, details));
});
app.on("window-all-closed", () => app.quit());
