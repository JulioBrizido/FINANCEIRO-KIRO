const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('appVersion', '5.0.0')
