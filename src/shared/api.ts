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

export interface AppApi {
  app: {
    // 同步可读，界面布局（标题栏留白）按平台模板决定，不能等异步 info
    platform: 'darwin' | 'win32' | 'linux' | string
    info: () => Promise<AppInfo>
    // 绕过"关闭还是最小化到托盘"的询问，直接退出应用
    quit: () => Promise<void>
  }
  settings: {
    get: () => Promise<Settings>
    patch: (patch: Partial<Settings>) => Promise<Settings>
    testProxy: (input: ProxyTestInput) => Promise<ProxyTestResult>
  }
  window: {
    // 主进程拦截关闭后广播，由页面弹出应用内询问框
    onCloseRequest: (callback: () => void) => () => void
    respondClose: (response: CloseResponse) => Promise<void>
  }
  lines: {
    list: () => Promise<ParseLine[]>
    upsert: (input: ParseLineInput) => Promise<ParseLine>
    remove: (id: string) => Promise<ParseLine[]>
    toggle: (id: string, enabled: boolean) => Promise<ParseLine[]>
    reorder: (ids: string[]) => Promise<ParseLine[]>
    check: (ids?: string[]) => Promise<Record<string, LineHealth>>
    importJson: (json: string, replaceEndpoints?: string[]) => Promise<ImportResult>
    pickImport: () => Promise<{ canceled: boolean; json?: string }>
    exportFile: () => Promise<{ canceled: boolean }>
    resetBuiltin: () => Promise<ParseLine[]>
    onHealthChanged: (callback: (health: Record<string, LineHealth>) => void) => () => void
    onChanged: (callback: (lines: ParseLine[]) => void) => () => void
  }
  player: {
    open: (input: OpenPlayerRequest) => Promise<PlayResult>
    close: () => Promise<PlayResult>
    reload: () => Promise<void>
    setBounds: (rect: Rect) => Promise<void>
    setVisible: (visible: boolean) => Promise<void>
    toggleFullscreen: () => Promise<void>
    onState: (callback: (status: PlayerStatus) => void) => () => void
  }
  history: {
    list: () => Promise<HistoryItem[]>
    add: (input: HistoryItemInput) => Promise<HistoryItem[]>
    remove: (id: string) => Promise<HistoryItem[]>
    clear: () => Promise<HistoryItem[]>
  }
  favorites: {
    list: () => Promise<FavoriteItem[]>
    add: (input: FavoriteInput) => Promise<FavoriteItem[]>
    updateNote: (id: string, note: string) => Promise<FavoriteItem[]>
    fillTitles: () => Promise<FavoriteItem[]>
    remove: (id: string) => Promise<FavoriteItem[]>
  }
  updater: {
    check: () => Promise<UpdateStatus>
    install: () => Promise<void>
    onStatus: (callback: (status: UpdateStatus) => void) => () => void
  }
  clipboard: {
    onSuggestion: (callback: (videoUrl: string | null) => void) => () => void
  }
  data: {
    exportConfig: () => Promise<{ canceled: boolean }>
    clearAll: () => Promise<{ settings: Settings; lines: ParseLine[] }>
  }
}
