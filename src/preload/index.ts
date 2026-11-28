import { contextBridge, ipcRenderer } from 'electron'
import type { CueMateApi } from '../shared/types'

const api: CueMateApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateProvider: (id, update) => ipcRenderer.invoke('settings:updateProvider', id, update),
  setActiveProvider: (id) => ipcRenderer.invoke('settings:setActive', id),
  testConnection: (id) => ipcRenderer.invoke('llm:testConnection', id)
}

contextBridge.exposeInMainWorld('cuemate', api)
