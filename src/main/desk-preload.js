// Puente de los widgets del escritorio (main/desk.js): la página solo puede pedir sus datos, guardar dónde quedó cada ficha y mandar
// tres órdenes a la música. Nada de rutas ni de archivos.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desk", {
  state: () => ipcRenderer.invoke("desk-state"), // { items, edit }
  onState: (fn) => ipcRenderer.on("desk-state", (_e, s) => fn(s)),
  save: (items) => ipcRenderer.send("desk-save", items), // [{ id, x, y, size, clear }]
  shape: (rects) => ipcRenderer.send("desk-shape", rects), // dónde están las fichas: fuera de ahí la ventana deja pasar el mouse
  edit: (on) => ipcRenderer.send("desk-edit", on === true), // organizar los widgets
  off: () => ipcRenderer.send("desk-off"),
  openCard: () => ipcRenderer.send("desk-card"), // la tarjeta «Widgets» de la isla (ahí se escribe)
  widgets: () => ipcRenderer.invoke("desk-widgets"),
  widgetsSys: () => ipcRenderer.invoke("desk-sys"),
  onData: (fn) => ipcRenderer.on("desk-data", () => fn()),
  note: () => ipcRenderer.invoke("desk-note"),
  onNote: (fn) => ipcRenderer.on("desk-note", (_e, text) => fn(String(text ?? ""))),
  pomo: () => ipcRenderer.invoke("desk-pomo"), // el temporizador de enfoque, como lo tiene la isla
  onPomo: (fn) => ipcRenderer.on("desk-pomo", (_e, raw) => fn(raw)),
  pomoSet: (raw) => ipcRenderer.send("desk-pomo-set", String(raw ?? "")),
  media: () => ipcRenderer.invoke("desk-media"),
  onMedia: (fn) => ipcRenderer.on("desk-media", (_e, m) => fn(m)),
  mediaDo: (order) => ipcRenderer.send("desk-media-do", String(order)), // prev · toggle · next
});
