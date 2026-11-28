import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, safeStorage } from 'electron'
import type { ProviderId, ProviderUpdate } from '../shared/types'
import { SettingsStore } from './settings/store'
import { testConnection } from './llm/testConnection'

let store: SettingsStore

const PROVIDERS: ProviderId[] = ['claude', 'openai']
function assertProvider(id: unknown): ProviderId {
  if (!PROVIDERS.includes(id as ProviderId)) throw new Error(`Unknown provider: ${String(id)}`)
  return id as ProviderId
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:updateProvider', (_e, id: unknown, update: ProviderUpdate) =>
    store.updateProvider(assertProvider(id), update)
  )
  ipcMain.handle('settings:setActive', (_e, id: unknown) => store.setActiveProvider(assertProvider(id)))
  ipcMain.handle('llm:testConnection', (_e, id: unknown) => {
    const pid = assertProvider(id)
    return testConnection(pid, store.getSettings().providers[pid], store.getApiKey(pid))
  })
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 960,
    height: 720,
    title: 'Meeting CueMate',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false
    }
  })
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  store = new SettingsStore(join(app.getPath('userData'), 'settings.json'), {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (s) => safeStorage.encryptString(s),
    decrypt: (b) => safeStorage.decryptString(b)
  })
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
