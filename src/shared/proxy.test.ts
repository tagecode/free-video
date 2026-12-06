import { describe, expect, it } from 'vitest'
import { describeProxyError, normalizeProxyUrl, proxyUrlError } from './proxy'

describe('normalizeProxyUrl', () => {
  it('省略协议时补 http://', () => {
    expect(normalizeProxyUrl('127.0.0.1:7890')).toBe('http://127.0.0.1:7890')
  })

  it('已有协议时只去空白', () => {
    expect(normalizeProxyUrl('  socks5://127.0.0.1:1080  ')).toBe('socks5://127.0.0.1:1080')
  })

  it('空串保持空串', () => {
    expect(normalizeProxyUrl('   ')).toBe('')
  })
})

describe('proxyUrlError', () => {
  it('接受常见协议并允许省略协议', () => {
    expect(proxyUrlError('http://127.0.0.1:7890')).toBeNull()
    expect(proxyUrlError('https://proxy.example.com:8443')).toBeNull()
    expect(proxyUrlError('socks5://127.0.0.1:1080')).toBeNull()
    expect(proxyUrlError('127.0.0.1:7890')).toBeNull()
  })

  it('拒绝空地址、未知协议与缺端口的地址', () => {
    expect(proxyUrlError('')).toBe('请输入代理地址')
    expect(proxyUrlError('ftp://127.0.0.1:21')).toBe(
      '仅支持 http://、https://、socks4://、socks5://'
    )
    expect(proxyUrlError('http://127.0.0.1')).toBe('缺少端口，例如 http://127.0.0.1:7890')
    expect(proxyUrlError('http://')).toBe('地址格式不正确，例如 http://127.0.0.1:7890')
  })
})

describe('describeProxyError', () => {
  it('把超时与常见 net 错误码翻译成可操作的提示', () => {
    const timeout = new Error('The operation was aborted due to timeout')
    timeout.name = 'TimeoutError'
    expect(describeProxyError(timeout)).toContain('连接超时')

    expect(describeProxyError(new Error('net::ERR_PROXY_CONNECTION_FAILED'))).toContain(
      '连不上代理服务器'
    )
    expect(describeProxyError(new Error('net::ERR_TUNNEL_CONNECTION_FAILED'))).toContain(
      '代理拒绝建立隧道'
    )
    expect(describeProxyError(new Error('some other failure'))).toBe('some other failure')
  })
})
