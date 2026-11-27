const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('appVersion', '4.0.3')
