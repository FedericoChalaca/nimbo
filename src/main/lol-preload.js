// Puente de la ventana de LoL: solo recibe el estado de la partida y puede cerrarse.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lol", {
  onState: (fn) => ipcRenderer.on("lol", (_e, s) => fn(s)),
  close: () => ipcRenderer.send("lol-close"),
  aloud: (text) => ipcRenderer.invoke("lol-aloud", String(text).slice(0, 400)), // la voz de Nimbo (bytes del audio)
  suggest: () => ipcRenderer.send("lol-suggest"), // ¿qué campeón saco?
  build: () => ipcRenderer.send("lol-build"), // build y runas para el campeón de la selección
});
