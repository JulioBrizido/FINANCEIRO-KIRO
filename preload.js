const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('appVersion', '5.0.2')

// Canal seguro para a aba Suporte IA chamar o Gemini via processo main
contextBridge.exposeInMainWorld('electronIA', {
  chamar: (payload) => ipcRenderer.invoke('ia:chamar', payload),
  getKey: ()        => ipcRenderer.invoke('ia:getKey'),
  setKey: (key)     => ipcRenderer.invoke('ia:setKey', key)
})
