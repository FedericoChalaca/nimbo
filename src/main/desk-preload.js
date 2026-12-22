// Puente de los widgets del escritorio (main/desk.js): la página solo puede pedir sus datos, guardar dónde quedó cada ficha, mandar
// tres órdenes a la música y, para las carpetas, ver qué hay en tu escritorio de Windows y pedir que se abra algo que pusiste en una
// (main solo abre lo que él mismo listó del escritorio). No lee ni escribe archivos.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desk", {
  state: () => ipcRenderer.invoke("desk-state"), // { items, edit, bare, wall, still }
  onState: (fn) => ipcRenderer.on("desk-state", (_e, s) => fn(s)),
  save: (items) => ipcRenderer.send("desk-save", items), // [{ id, x, y, size, clear }]; una carpeta, además { name, apps: [rutas] }
  shape: (rects) => ipcRenderer.send("desk-shape", rects), // dónde están las fichas: fuera de ahí la ventana deja pasar el mouse; { glass, r } = lleva vidrio sobre el fondo animado
  edit: (on) => ipcRenderer.send("desk-edit", on === true), // organizar los widgets
  off: () => ipcRenderer.send("desk-off"),
  bare: (on) => ipcRenderer.send("desk-bare", on === true), // despejar el escritorio: esconder (o devolver) los iconos de Windows
  wall: (id) => ipcRenderer.send("desk-wall", String(id ?? "")), // el fondo animado: el id de un estilo (shared/walls.js) o "" = el de Windows
  still: (on) => ipcRenderer.send("desk-still", on === true), // el fondo, sin movimiento
  openCard: (folder) => ipcRenderer.send("desk-card", typeof folder === "string" ? folder : ""), // la tarjeta «Widgets» de la isla (ahí se escribe); con el id de una carpeta, para ponerle nombre
  desktop: () => ipcRenderer.invoke("desk-desktop"), // { whole, list: [{ path, name, icon }] }: lo que hay en tu escritorio de Windows
  onDesktop: (fn) => ipcRenderer.on("desk-desktop", () => fn()), // llegaron iconos que faltaban: vale la pena volver a pedirla
  open: (file) => ipcRenderer.send("desk-open", String(file)), // abre algo que pusiste en una carpeta, como un doble clic
  onNames: (fn) => ipcRenderer.on("desk-names", (_e, list) => fn(list)), // [{ id, name }]: le cambiaste el nombre a una carpeta en la isla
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
