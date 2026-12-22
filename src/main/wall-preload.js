// Puente del fondo animado (main/desk.js): la página solo recibe qué dibujar y dónde están las fichas. No puede pedir ni cambiar nada.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wall", {
  state: () => ipcRenderer.invoke("wall-state"), // { id, fps, still, glass }
  onState: (fn) => ipcRenderer.on("wall-state", (_e, s) => fn(s)),
  onGlass: (fn) => ipcRenderer.on("wall-glass", (_e, list) => fn(list)), // [{ x, y, width, height, r }]
});
