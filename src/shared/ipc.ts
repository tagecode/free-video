import type {
  AppInfo,
  CloseResponse,
  FavoriteInput,
  FavoriteItem,
  HistoryItem,
  HistoryItemInput,
  ImportResult,
  LineHealth,
  OpenPlayerRequest,
  ParseLine,
  ParseLineInput,
  PlayResult,
  PlayerStatus,
  ProxyTestInput,
  ProxyTestResult,
  Rect,
  Settings,
  UpdateStatus
} from './types'

export interface IpcContract {
  'app:info': () => AppInfo
  'app:quit': () => void

  'window:close-response': (response: CloseResponse) => void

  'settings:get': () => Settings
  'settings:patch': (patch: Partial<Settings>) => Settings
  // 用当前模式与地址发一次真实请求，设置页据此提示代理是否可用
  'settings:test-proxy': (input: ProxyTestInput) => ProxyTestResult

  'lines:list': () => ParseLine[]
  'lines:upsert': (input: ParseLineInput) => ParseLine
  'lines:remove': (id: string) => ParseLine[]
  'lines:toggle': (id: string, enabled: boolean) => ParseLine[]
  'lines:reorder': (ids: string[]) => ParseLine[]
  'lines:check': (ids?: string[]) => Record<string, LineHealth>
  'lines:import': (json: string, replaceEndpoints?: string[]) => ImportResult
  'lines:pick-import': () => { canceled: boolean; json?: string }
  'lines:export': () => { canceled: boolean }
  'lines:reset-builtin': () => ParseLine[]

  'player:open': (input: OpenPlayerRequest) => PlayResult
  'player:close': () => PlayResult
  'player:reload': () => void
  'player:set-bounds': (rect: Rect) => void
  'player:set-visible': (visible: boolean) => void
  'player:toggle-fullscreen': () => void

  'history:list': () => HistoryItem[]
  'history:add': (input: HistoryItemInput) => HistoryItem[]
  'history:remove': (id: string) => HistoryItem[]
  'history:clear': () => HistoryItem[]

  'favorites:list': () => FavoriteItem[]
  'favorites:add': (input: FavoriteInput) => FavoriteItem[]
  'favorites:update-note': (id: string, note: string) => FavoriteItem[]
  'favorites:fill-titles': () => FavoriteItem[]
  'favorites:remove': (id: string) => FavoriteItem[]

  'updater:check': () => UpdateStatus
  'updater:install': () => void

  'data:export': () => { canceled: boolean }
  'data:clear': () => { settings: Settings; lines: ParseLine[] }
}

export type IpcChannel = keyof IpcContract
export type IpcArgs<K extends IpcChannel> = Parameters<IpcContract[K]>
export type IpcReturn<K extends IpcChannel> = ReturnType<IpcContract[K]>

export const NOTIFY = {
  playerState: 'player:state',
  linesHealth: 'lines:health-changed',
  linesChanged: 'lines:changed',
  updaterStatus: 'updater:status',
  clipboardSuggestion: 'clipboard:suggestion',
  closeRequest: 'window:close-request'
} as const

export interface PlayerStatePayload {
  status: PlayerStatus
}
