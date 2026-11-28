/// <reference types="vite/client" />
import type { CueMateApi } from '../../shared/types'

declare global {
  interface Window {
    cuemate: CueMateApi
  }
}
