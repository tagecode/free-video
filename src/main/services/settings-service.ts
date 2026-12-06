import { nativeTheme, session } from 'electron'
import { HEALTH_PARTITION, PLAYER_PARTITION } from '@shared/constants'
import {
  PROXY_TEST_TIMEOUT_MS,
  PROXY_TEST_URL,
  describeProxyError,
  normalizeProxyUrl,
  proxyUrlError
} from '@shared/proxy'
import { settingsSchema } from '@shared/schemas'
import type { ProxyTestInput, ProxyTestResult, Settings } from '@shared/types'
import { syncHealthInterval } from './health-schedule'
import { createDomainStore } from './store'

const store = createDomainStore({
  name: 'settings',
  schema: settingsSchema,
  fallback: () => settingsSchema.parse({})
})

let defaultUserAgent = ''

function networkSessions(): Electron.Session[] {
  return [
    session.defaultSession,
    session.fromPartition(PLAYER_PARTITION),
    session.fromPartition(HEALTH_PARTITION)
  ]
}

function proxyConfigFor(mode: Settings['proxyMode'], url: string): Electron.ProxyConfig {
  if (mode === 'manual') {
    const normalized = normalizeProxyUrl(url)
    if (normalized) return { mode: 'fixed_servers', proxyRules: normalized }
  }
  return mode === 'none' ? { mode: 'direct' } : { mode: 'system' }
}

function applySideEffects(settings: Settings): void {
  nativeTheme.themeSource = settings.theme

  const sessions = networkSessions()
  if (!defaultUserAgent) {
    defaultUserAgent = sessions[0]?.getUserAgent() ?? ''
  }
  const userAgent = settings.userAgent.trim() || defaultUserAgent
  const proxyConfig = proxyConfigFor(settings.proxyMode, settings.proxyUrl)

  for (const current of sessions) {
    if (userAgent) current.setUserAgent(userAgent)
    void current.setProxy(proxyConfig).catch(() => {
      /* 代理设置失败不阻断启动 */
    })
  }
}

export function readSettings(): Settings {
  return store.read()
}

export function loadSettings(): Settings {
  const settings = readSettings()
  applySideEffects(settings)
  return settings
}

export function patchSettings(patch: Partial<Settings>): Settings {
  const previous = readSettings()
  const next = settingsSchema.parse({ ...previous, ...patch })
  store.write(next)
  applySideEffects(next)
  if (next.healthCheckIntervalMs !== previous.healthCheckIntervalMs) {
    syncHealthInterval(next.healthCheckIntervalMs)
  }
  return next
}

export function resetSettings(): Settings {
  const settings = store.reset()
  applySideEffects(settings)
  syncHealthInterval(settings.healthCheckIntervalMs)
  return settings
}

// 新 session 第一次 setProxy 偶尔还没生效就开始请求，会被当成直连；
// 手动模式下用 resolveProxy 确认规则已挂上，最多重试三次。
async function ensureProxyApplied(
  testSession: Electron.Session,
  config: Electron.ProxyConfig
): Promise<string | null> {
  await testSession.setProxy(config)
  if (config.mode !== 'fixed_servers') return null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const resolved = await testSession.resolveProxy(PROXY_TEST_URL)
    if (!resolved.trim().toUpperCase().startsWith('DIRECT')) return null
    await testSession.setProxy(config)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return '代理规则没有生效，请检查地址格式'
}

// 用独立的临时 session 测连通性：不污染主界面与播放器正在用的会话，
// 也不影响用户已保存的设置（测试的是输入框里的地址）。
export async function testProxyConnection(input: ProxyTestInput): Promise<ProxyTestResult> {
  if (input.mode === 'manual') {
    const invalid = proxyUrlError(input.url)
    if (invalid) return { ok: false, error: invalid }
  }

  const testSession = session.fromPartition('proxy-test')
  try {
    const applyError = await ensureProxyApplied(testSession, proxyConfigFor(input.mode, input.url))
    if (applyError) return { ok: false, error: applyError }
    const startedAt = Date.now()
    const response = await testSession.fetch(PROXY_TEST_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(PROXY_TEST_TIMEOUT_MS)
    })
    const latencyMs = Date.now() - startedAt
    if (response.ok || response.status === 204)
      return { ok: true, latencyMs, status: response.status }
    return {
      ok: false,
      latencyMs,
      status: response.status,
      error: `测试地址返回 HTTP ${response.status}`
    }
  } catch (error) {
    return { ok: false, error: describeProxyError(error) }
  }
}
