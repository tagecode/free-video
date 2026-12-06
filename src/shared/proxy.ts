// 代理地址的校验与失败原因翻译放在 shared：设置页提示、主进程测试共用同一套规则，
// 也方便在 vitest 里直接测纯函数。

export const PROXY_TEST_URL = 'https://www.gstatic.com/generate_204'
export const PROXY_TEST_TIMEOUT_MS = 8000

const ALLOWED_PROTOCOLS = ['http:', 'https:', 'socks4:', 'socks5:']

// 代理地址要能直接喂给 Electron 的 proxyRules，允许省略协议（按 http 处理）
export function normalizeProxyUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
}

export function proxyUrlError(value: string): string | null {
  const normalized = normalizeProxyUrl(value)
  if (!normalized) return '请输入代理地址'
  let url: URL
  try {
    url = new URL(normalized)
  } catch {
    return '地址格式不正确，例如 http://127.0.0.1:7890'
  }
  if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
    return '仅支持 http://、https://、socks4://、socks5://'
  }
  if (!url.hostname) return '缺少主机名，例如 127.0.0.1'
  if (!url.port) return '缺少端口，例如 http://127.0.0.1:7890'
  return null
}

// net 层的错误码对普通用户没有意义，翻译成能指导下一步的说明
export function describeProxyError(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `连接超时（${PROXY_TEST_TIMEOUT_MS / 1000} 秒内没有响应）`
  }
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('ERR_PROXY_CONNECTION_FAILED')) return '连不上代理服务器，请检查地址与端口'
  if (message.includes('ERR_PROXY_AUTH_UNSUPPORTED'))
    return '代理要求认证，当前版本不支持带账号密码的代理'
  if (message.includes('ERR_TUNNEL_CONNECTION_FAILED'))
    return '代理拒绝建立隧道，请确认代理支持 HTTPS'
  if (message.includes('ERR_NAME_NOT_RESOLVED')) return '代理地址无法解析'
  if (message.includes('ERR_CONNECTION_REFUSED')) return '连接被拒绝，代理服务可能没有启动'
  if (message.includes('ERR_CONNECTION_TIMED_OUT')) return '连接超时，请检查网络或代理设置'
  return message || '未知错误'
}
