const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("nimbo", {
  onHook: (fn) => ipcRenderer.on("hook", (_e, p) => fn(p)),
  onCursor: (fn) => ipcRenderer.on("cursor", (_e, p) => fn(p)),
  onMuted: (fn) => ipcRenderer.on("muted", (_e, m) => fn(m)),
  onPermission: (fn) => ipcRenderer.on("permission", (_e, p) => fn(p)),
  onPermissionDone: (fn) => ipcRenderer.on("permission-done", () => fn()),
  onPermissionQueue: (fn) => ipcRenderer.on("permission-queue", (_e, n) => fn(n)),
  decide: (decision, rid) => ipcRenderer.send("decision", decision, rid),
  onMini: (fn) => ipcRenderer.on("mini", (_e, m) => fn(m)),
  toggleMini: () => ipcRenderer.send("toggle-mini"),
  chatOpen: (open) => ipcRenderer.send("chat-open", open),
  pillOpen: (open) => ipcRenderer.send("pill-open", open),
  onClosePill: (fn) => ipcRenderer.on("close-pill", () => fn()),
  chatCmd: (action, value) => ipcRenderer.invoke("chat-cmd", action, value),
  village: () => ipcRenderer.send("village-show"),
  onTasks: (fn) => ipcRenderer.on("tasks", (_e, list) => fn(list)),
  onVitals: (fn) => ipcRenderer.on("vitals", (_e, v) => fn(v)),
  onAttention: (fn) => ipcRenderer.on("attention", (_e, x) => fn(x)), // { key, text, security }: una ventana te pide atención
  onHealth: (fn) => ipcRenderer.on("health", (_e, h) => fn(h)), // { id, ok, text, bad: [{ id, text }] }: una conexión se cayó o volvió
  taskDo: (action, h) => ipcRenderer.send("task-do", action, h), // focus · min · close de una ventana de la lista
  taskLaunch: (key) => ipcRenderer.send("task-launch", String(key)), // abrir un programa anclado que está cerrado
  taskMenu: (key) => ipcRenderer.send("task-menu", String(key)), // clic derecho: anclar / quitar / cerrar
  onWake: (fn) => ipcRenderer.on("wake", (_e, clip, meta) => fn(clip instanceof Uint8Array ? clip : null, { conf: Number(meta?.conf) || 0 })), // clip = el audio de la llamada (.wav)
  onWakeOn: (fn) => ipcRenderer.on("wake-on", (_e, on) => fn(on === true)), // ¿está escuchando «Oye Nimbo»?
  sayPhrase: (kind) => ipcRenderer.invoke("say-phrase", String(kind)), // audio (.wav) de una frase de aviso, o null
  onWakeWarm: (fn) => ipcRenderer.on("wake-warm", () => fn()),
  wakeLog: (kind, text, note) => ipcRenderer.send("wake-log", String(kind), String(text ?? ""), String(note ?? "")),
  wakeDone: () => ipcRenderer.send("wake-done"),
  liveDictation: (on) => ipcRenderer.send("live-dictation", on === true),
  onDictationPartial: (fn) => ipcRenderer.on("dictation-partial", (_e, text) => fn(text)),
  onQuickAsk: (fn) => ipcRenderer.on("quick-ask", () => fn()),
  ask: (msg) => ipcRenderer.invoke("ask", msg),
  dispatch: (id, prompt) => ipcRenderer.invoke("dispatch", id, prompt),
  onTheme: (fn) => ipcRenderer.on("theme", (_e, t) => fn(t)),
  onGithub: (fn) => ipcRenderer.on("github", (_e, list) => fn(list)),
  openGithub: () => ipcRenderer.send("open-github"),
  openUrl: (url) => ipcRenderer.send("open-url", url),
  setup: () => ipcRenderer.invoke("setup"),
  setupDo: (action, value) => ipcRenderer.invoke("setup-do", action, value),
  onSetupOpen: (fn) => ipcRenderer.on("setup-open", () => fn()),
  onName: (fn) => ipcRenderer.on("name", (_e, n) => fn(n)),
  onAnchor: (fn) => ipcRenderer.on("anchor", (_e, f) => fn(f)),
  onDock: (fn) => ipcRenderer.on("dock", (_e, edge) => fn(String(edge))), // top · bottom · left · right · float
  onDragSnap: (fn) => ipcRenderer.on("drag-snap", (_e, edge) => fn(String(edge))), // arrastrando: el borde donde se pegaría ("" = flotando)
  dragStart: (d) => ipcRenderer.send("drag-start", d),
  slideStart: (d) => ipcRenderer.send("slide-start", d), // dentro de la barra de Nimbo: pasearse de lado ({ left, width } de la isla en la ventana)
  onInBar: (fn) => ipcRenderer.on("in-bar", (_e, h) => fn(Number(h) || 0)), // el alto de la barra de Nimbo en px de la página (0 = no está en ella)
  startMenu: () => ipcRenderer.send("start-menu"), // en la barra, Nimbo es el botón de Inicio
  barRow: (r) => ipcRenderer.send("bar-row", r), // { x, w } de la fila de Nimbo y sus pastillas (o null)
  barPills: (list) => ipcRenderer.send("bar-pills", list), // las pastillas, para el menú de inicio
  onOpenPill: (fn) => ipcRenderer.on("open-pill", (_e, id) => fn(String(id))),
  dragEnd: () => ipcRenderer.send("drag-end"),
  onDragAbort: (fn) => ipcRenderer.on("drag-abort", () => fn()),
  onWhatsapp: (fn) => ipcRenderer.on("whatsapp", (_e, d, alert) => fn(d, alert)),
  whatsappRefresh: () => ipcRenderer.send("whatsapp-refresh"),
  whatsappSummarize: () => ipcRenderer.send("whatsapp-summarize"), // al abrir la pestaña de WhatsApp: resume lo que falte
  whatsappDismiss: () => ipcRenderer.send("whatsapp-dismiss"),
  copy: (text) => ipcRenderer.send("copy", text),
  tts: (text) => ipcRenderer.invoke("tts", text),
  screenshot: () => ipcRenderer.invoke("screenshot"),
  plan: () => ipcRenderer.invoke("plan"),
  onPlan: (fn) => ipcRenderer.on("plan", (_e, p) => fn(p)),
  onVoice: (fn) => ipcRenderer.on("voice", (_e, on) => fn(on)),
  trello: () => ipcRenderer.invoke("trello"),
  onTrello: (fn) => ipcRenderer.on("trello", (_e, d) => fn(d)),
  onTrelloBusy: (fn) => ipcRenderer.on("trello-busy", (_e, b) => fn(b)),
  trelloRefresh: () => ipcRenderer.send("trello-refresh"),
  trelloBoard: (url) => ipcRenderer.send("trello-board", url),
  onTelegram: (fn) => ipcRenderer.on("telegram", (_e, s) => fn(s)),
  mail: () => ipcRenderer.invoke("mail"),
  onMail: (fn) => ipcRenderer.on("mail", (_e, d) => fn(d)),
  onMailBusy: (fn) => ipcRenderer.on("mail-busy", (_e, b) => fn(b)),
  onMailOpenUi: (fn) => ipcRenderer.on("mail-open-ui", () => fn()),
  mailRefresh: () => ipcRenderer.send("mail-refresh"),
  mailOpen: (id) => ipcRenderer.send("mail-open", id),
  delegateOpen: (d) => ipcRenderer.send("delegate-open", d),
  delegateRun: (d) => ipcRenderer.invoke("delegate-run", d),
  delegateShow: (file) => ipcRenderer.send("delegate-show", file),
  askCancel: () => ipcRenderer.send("ask-cancel"),
  onUpdate: (fn) => ipcRenderer.on("update", (_e, i) => fn(i)),
  onUpdateNone: (fn) => ipcRenderer.on("update-none", (_e, v) => fn(v)),
  onUpdateProgress: (fn) => ipcRenderer.on("update-progress", (_e, p) => fn(p)),
  onWhatsNew: (fn) => ipcRenderer.on("whatsnew", (_e, i) => fn(i)),
  updateInstall: () => ipcRenderer.invoke("update-install"),
  updateLater: () => ipcRenderer.send("update-later"),
  aiProviders: () => ipcRenderer.invoke("ai-providers"),
  aiSelect: (id) => ipcRenderer.send("ai-select", id),
  onAiError: (fn) => ipcRenderer.on("ai-error", (_e, m) => fn(m)),
  onAi: (fn) => ipcRenderer.on("ai", (_e, r) => fn(r)),
  interview: (req) => ipcRenderer.invoke("interview", req),
  spotifySearch: (query) => ipcRenderer.invoke("spotify-search", query),
  spotifyPlay: (uri) => ipcRenderer.invoke("spotify-play", uri),
  onSpotify: (fn) => ipcRenderer.on("spotify", (_e, ok) => fn(ok)),
  media: () => ipcRenderer.invoke("media"),
  onMedia: (fn) => ipcRenderer.on("media", (_e, m) => fn(m)),
  mediaDo: (order) => ipcRenderer.send("media-do", order), // "toggle" | "next" | "prev" | "seek:<segundos>" (media.js valida)
  mediaTime: () => ipcRenderer.invoke("media-time"),
  onMediaTime: (fn) => ipcRenderer.on("media-time", (_e, tm) => fn(tm)),
  lyrics: () => ipcRenderer.invoke("lyrics"), // { synced } | { plain } | null | { error }
  instinct: () => ipcRenderer.invoke("instinct"), // lo que Instinct anotó y espera que lo atiendas
  instinctCheck: () => ipcRenderer.invoke("instinct-check"),
  instinctName: () => ipcRenderer.invoke("instinct-name"),
  lolAloud: (text) => ipcRenderer.invoke("lol-aloud", String(text ?? "")), // consejo de LoL en voz alta (voz de este PC)
  onLol: (fn) => ipcRenderer.on("lol", (_e, s) => fn(s)), // { phase, select?, game?, advice?, error? } (lol.js)
  neoAloud: (text) => ipcRenderer.invoke("neo-aloud", String(text ?? "")), // → audio (.wav) de lo que te dejó Neo, o null (apagado, en silencio, jugando)
  onInstinctName: (fn) => ipcRenderer.on("instinct-name", (_e, n) => fn(n)),
  instinctDo: (id, action, text) => ipcRenderer.invoke("instinct-do", String(id), String(action), text == null ? "" : String(text)),
  onInstinct: (fn) => ipcRenderer.on("instinct", (_e, p) => fn(p)),
  onInstinctNew: (fn) => ipcRenderer.on("instinct-new", (_e, f) => fn(f)),
  agenda: () => ipcRenderer.invoke("agenda"), // tus próximos eventos de Google Calendar, o null
  widgets: () => ipcRenderer.invoke("widgets"), // { city, weather, sys }: lo que pinta la tarjeta de widgets
  widgetsSys: () => ipcRenderer.invoke("widgets-sys"), // solo los medidores del PC (cada pocos segundos, con la tarjeta abierta)
  widgetsCity: (name) => ipcRenderer.invoke("widgets-city", String(name ?? "")), // la ciudad del clima ("" la quita)
  note: () => ipcRenderer.invoke("note"),
  noteSet: (text) => ipcRenderer.send("note-set", String(text ?? "")),
  deskOrganize: () => ipcRenderer.send("desk-organize"), // poner y organizar los widgets en el escritorio (Windows)
  deskFolders: () => ipcRenderer.invoke("desk-folders"), // { list: [{ id, name }], focus }: las carpetas del escritorio (aquí se les escribe el nombre)
  deskFolderName: (id, name) => ipcRenderer.send("desk-folder-name", String(id), String(name ?? "")),
  // Preparar el PC para jugar (Windows): lo abierto con su memoria, recordar qué marcaste y cerrar lo marcado
  // prepList → { ram, rows: [{ key, name, icon, mem, kind, locked, on }], wsl } | null · prepClose → eso mismo más { freed, failed, wslDone,
  // results: [{ key, name, state: closed|open|hidden|denied|back }] }. `force` solo vale para lo que el cierre anterior dejó open/hidden.
  prepList: () => ipcRenderer.invoke("prep-list"),
  prepPick: (key, on) => ipcRenderer.send("prep-pick", String(key), on === true),
  prepClose: (req) => ipcRenderer.invoke("prep-close", { keys: (req?.keys ?? []).map(String), wsl: req?.wsl === true, force: req?.force === true }),
  pomoPush: (raw) => ipcRenderer.send("pomo", String(raw ?? "")), // el temporizador de enfoque, para los widgets del escritorio
  onPomo: (fn) => ipcRenderer.on("pomo", (_e, raw) => fn(raw)), // …y lo que se tocó allá
  agendaOpen: (link) => ipcRenderer.send("agenda-open", String(link)),
  onAgendaChanged: (fn) => ipcRenderer.on("agenda-changed", () => fn()),
  logros: () => ipcRenderer.invoke("logros"), // juegos de Platino con lo que te falta y sus guías
  logrosRefresh: (appid) => ipcRenderer.invoke("logros-refresh", String(appid)),
  logrosMark: (appid, id, on) => ipcRenderer.invoke("logros-mark", String(appid), String(id), on === true), // chulear (queda en Nimbo)
  volumeGet: () => ipcRenderer.invoke("volume-get"), // 0–100, o -1 si no se puede
  volumeSet: (v) => ipcRenderer.invoke("volume-set", Math.round(Number(v))),
  reminders: () => ipcRenderer.invoke("reminders"),
  onReminders: (fn) => ipcRenderer.on("reminders", (_e, list) => fn(list)),
  onReminder: (fn) => ipcRenderer.on("reminder", (_e, r) => fn(r)),
  reminderDone: (id) => ipcRenderer.send("reminder-done", id),
  reminderSnooze: (id, min) => ipcRenderer.send("reminder-snooze", id, min),
  // Ruta real de un archivo soltado o elegido (las imágenes pegadas no tienen: devuelve "").
  filePath: (file) => webUtils.getPathForFile(file),
  hitRects: (rects) => ipcRenderer.send("hit-rects", rects),
  ghost: () => ipcRenderer.send("ghost"), // doble clic: 30 s translúcido y sin atrapar clics
  onGhost: (fn) => ipcRenderer.on("ghost", (_e, on) => fn(on === true)),
  // Agarre de la esquina: estirar a lo ancho y a lo alto ({ ctrl: todo parejo, left: el agarre está a la izquierda de la isla, h0: alto del panel abierto o 0, hc: alto de la isla })
  resizeStart: (o) => ipcRenderer.send("resize-start", { ctrl: o?.ctrl === true, left: o?.left === true, h0: Number(o?.h0) || 0, hc: Number(o?.hc) || 0 }),
  resizeEnd: () => ipcRenderer.send("resize-end"),
  scaleReset: () => ipcRenderer.send("scale-reset"),
  onSize: (fn) => ipcRenderer.on("size", (_e, s) => fn({ xw: Number(s?.xw) || 0, bw: Number(s?.bw) || 0, ph: Number(s?.ph) || 0 })),
  onResizeDone: (fn) => ipcRenderer.on("resize-done", () => fn()),
  winHeight: (h) => ipcRenderer.send("win-height", h),
  onHover: (fn) => ipcRenderer.on("hover", (_e, on) => fn(on)),
  menu: () => ipcRenderer.send("menu"),
  openOptions: () => ipcRenderer.send("options-open"),
});
