import { contextBridge, ipcRenderer } from 'electron'

const api = {
  openMapDialog: () => ipcRenderer.invoke('dialog:openMap'),
  readMapFile: (filePath: string) => ipcRenderer.invoke('file:readMap', filePath),
  selectGamePath: () => ipcRenderer.invoke('dialog:selectGamePath'),
  scanGamePath: (gamePath: string) => ipcRenderer.invoke('prefab:scanGamePath', gamePath),
  resolvePrefabNames: (prefabIds: number[]) => ipcRenderer.invoke('prefab:resolveNames', prefabIds),
  getPrefabCacheInfo: () => ipcRenderer.invoke('prefab:getCacheInfo'),
}

export type MapApi = typeof api

contextBridge.exposeInMainWorld('mapApi', api)
