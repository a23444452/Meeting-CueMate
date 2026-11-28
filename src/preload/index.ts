import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { CueMateApi, LlmEvent, ShortcutAction } from '../shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: CueMateApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateProvider: (id, update) => ipcRenderer.invoke('settings:updateProvider', id, update),
  setActiveProvider: (id) => ipcRenderer.invoke('settings:setActive', id),
  updateStt: (update) => ipcRenderer.invoke('settings:updateStt', update),
  acknowledgeConsent: () => ipcRenderer.invoke('settings:acknowledgeConsent'),
  testConnection: (id) => ipcRenderer.invoke('llm:testConnection', id),
  transcribe: (wav, prompt) => ipcRenderer.invoke('stt:transcribe', wav, prompt),
  runLlm: (requestId, prompt) => ipcRenderer.invoke('llm:run', requestId, prompt),
  cancelLlm: (requestId) => ipcRenderer.invoke('llm:cancel', requestId),
  onLlmEvent: (cb) => subscribe<LlmEvent>('llm:event', cb),
  onShortcut: (cb) => subscribe<ShortcutAction>('shortcut', cb),
  setCompact: (compact) => ipcRenderer.invoke('window:setCompact', compact),
  setRecording: (recording) => ipcRenderer.invoke('window:setRecording', recording)
}

contextBridge.exposeInMainWorld('cuemate', api)
