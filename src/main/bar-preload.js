// Puente de la barra de tareas de Nimbo y de su menú de inicio: recibe la lista de programas y manda órdenes de una lista fija.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bar", {
  onTasks: (fn) => ipcRenderer.on("bar-tasks", (_e, list) => fn(list)), // anclados y abiertos
  onSlot: (fn) => ipcRenderer.on("bar-slot", (_e, s) => fn(s)), // dónde está Nimbo dentro de la barra
  onApps: (fn) => ipcRenderer.on("bar-apps", (_e, list) => fn(list)), // todos tus programas (menú de inicio)
  onOpen: (fn) => ipcRenderer.on("bar-open", () => fn()), // el menú de inicio volvió a abrirse
  onPills: (fn) => ipcRenderer.on("bar-pills", (_e, list) => fn(list)), // las pastillas de Nimbo (menú de inicio)
  pill: (id) => ipcRenderer.send("bar-pill", String(id)), // abrir una pastilla en Nimbo
  chat: () => ipcRenderer.send("bar-chat"), // escribirle a Nimbo
  options: () => ipcRenderer.send("bar-options"),
  sys: (w) => ipcRenderer.send("bar-sys", Number(w) || 0), // cuánto ocupan la hora y los íconos del sistema
  start: () => ipcRenderer.send("bar-start"), // abrir o cerrar el menú de inicio
  close: () => ipcRenderer.send("bar-close"),
  launch: (id) => ipcRenderer.send("bar-launch", String(id)), // abrir un programa del menú de inicio
  key: (name) => ipcRenderer.send("bar-key", String(name)), // quick · calendar · volup · voldown · mute · peek · desktop
  taskDo: (action, h) => ipcRenderer.send("task-do", action, h), // focus · min · close de una ventana de la lista
  taskLaunch: (key) => ipcRenderer.send("task-launch", String(key)), // abrir un anclado que está cerrado
  taskMenu: (key) => ipcRenderer.send("task-menu", String(key)), // clic derecho: anclar / quitar / cerrar
});
