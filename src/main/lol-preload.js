// Puente de la ventana de LoL: solo recibe el estado de la partida y puede cerrarse.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lol", {
  onState: (fn) => ipcRenderer.on("lol", (_e, s) => fn(s)),
  close: () => ipcRenderer.send("lol-close"),
});
