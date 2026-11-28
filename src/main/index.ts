import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  safeStorage,
  session,
  type IpcMainInvokeEvent
} from 'electron'
import type {
  LlmEvent,
  LlmPrompt,
  ProviderId,
  ProviderUpdate,
  ShortcutAction,
  SttUpdate
} from '../shared/types'
import { SettingsStore } from './settings/store'
import { testConnection } from './llm/testConnection'
import { streamChat } from './llm/stream'
import { transcribe } from './stt/transcribe'

const APP_TITLE = 'Meeting CueMate'
const NORMAL_SIZE = { width: 1000, height: 760 }
const COMPACT_SIZE = { width: 420, height: 300 }
/** 16 kHz × 16-bit mono × 30 s ≈ 960 KB; anything larger is not a segment we produced. */
const MAX_WAV_BYTES = 2 * 1024 * 1024

let store: SettingsStore
let mainWindow: BrowserWindow | null = null
const llmRequests = new Map<string, AbortController>()

const PROVIDERS: ProviderId[] = ['claude', 'openai']
function assertProvider(id: unknown): ProviderId {
  if (!PROVIDERS.includes(id as ProviderId)) throw new Error(`Unknown provider: ${String(id)}`)
  return id as ProviderId
}

function assertPrompt(p: unknown): LlmPrompt {
  const prompt = p as LlmPrompt
  if (typeof prompt?.system !== 'string' || !Array.isArray(prompt.messages)) {
    throw new Error('Invalid prompt')
  }
  return prompt
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:updateProvider', (_e, id: unknown, update: ProviderUpdate) =>
    store.updateProvider(assertProvider(id), update)
  )
  ipcMain.handle('settings:setActive', (_e, id: unknown) => store.setActiveProvider(assertProvider(id)))
  ipcMain.handle('settings:updateStt', (_e, update: SttUpdate) => store.updateStt(update))
  ipcMain.handle('settings:acknowledgeConsent', () => store.acknowledgeConsent())
  ipcMain.handle('llm:testConnection', (_e, id: unknown) => {
    const pid = assertProvider(id)
    return testConnection(pid, store.getSettings().providers[pid], store.getApiKey(pid))
  })

  ipcMain.handle('stt:transcribe', (_e, wav: unknown, prompt: unknown) => {
    if (!(wav instanceof ArrayBuffer) || wav.byteLength > MAX_WAV_BYTES) {
      return { ok: false, text: '', error: 'Invalid audio segment' }
    }
    return transcribe(store.getSettings().stt, store.getApiKey('stt'), wav, String(prompt ?? ''))
  })

  ipcMain.handle('llm:run', (e: IpcMainInvokeEvent, requestId: unknown, prompt: unknown) => {
    const id = String(requestId)
    const p = assertPrompt(prompt)
    const settings = store.getSettings()
    const provider = settings.activeProvider
    const controller = new AbortController()
    llmRequests.set(id, controller)
    const send = (ev: LlmEvent) => {
      if (!e.sender.isDestroyed()) e.sender.send('llm:event', ev)
    }
    void streamChat(
      provider,
      settings.providers[provider],
      store.getApiKey(provider),
      p,
      (ev) => send({ requestId: id, ...ev }),
      controller.signal
    ).finally(() => llmRequests.delete(id))
  })
  ipcMain.handle('llm:cancel', (_e, requestId: unknown) => {
    llmRequests.get(String(requestId))?.abort()
    llmRequests.delete(String(requestId))
  })

  ipcMain.handle('window:setCompact', (_e, compact: unknown) => {
    if (!mainWindow) return
    const size = compact ? COMPACT_SIZE : NORMAL_SIZE
    mainWindow.setAlwaysOnTop(Boolean(compact), 'floating')
    mainWindow.setSize(size.width, size.height)
  })
  ipcMain.handle('window:setRecording', (_e, recording: unknown) => {
    // Shown in the taskbar too, so it is always clear that the app is listening.
    mainWindow?.setTitle(recording ? `● 錄音中 — ${APP_TITLE}` : APP_TITLE)
  })
}

/**
 * Lets the renderer capture system audio through getDisplayMedia. On Windows,
 * audio: 'loopback' records what the speakers play (WASAPI loopback).
 */
function registerSystemAudioCapture(): void {
  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      void desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
        const screen = sources[0]
        if (!screen) {
          callback({})
          return
        }
        callback({ video: screen, audio: 'loopback' })
      })
    },
    { useSystemPicker: false }
  )
}

const SHORTCUTS: Record<string, ShortcutAction> = {
  'CommandOrControl+Shift+1': 'answer',
  'CommandOrControl+Shift+2': 'ask',
  'CommandOrControl+Shift+3': 'recap',
  'CommandOrControl+Shift+M': 'compact'
}

function registerShortcuts(): void {
  for (const [accelerator, action] of Object.entries(SHORTCUTS)) {
    const ok = globalShortcut.register(accelerator, () => mainWindow?.webContents.send('shortcut', action))
    if (!ok) console.warn(`Shortcut ${accelerator} is taken by another app`)
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    ...NORMAL_SIZE,
    title: APP_TITLE,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false
    }
  })
  // Keep our own title (it carries the recording indicator).
  mainWindow.on('page-title-updated', (e) => e.preventDefault())
  mainWindow.on('closed', () => (mainWindow = null))
  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  store = new SettingsStore(join(app.getPath('userData'), 'settings.json'), {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (s) => safeStorage.encryptString(s),
    decrypt: (b) => safeStorage.decryptString(b)
  }, process.env)
  registerIpc()
  registerSystemAudioCapture()
  createWindow()
  registerShortcuts()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => globalShortcut.unregisterAll())
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
