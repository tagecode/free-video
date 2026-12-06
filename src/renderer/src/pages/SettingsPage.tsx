import {
  APP_NAME,
  DISCLAIMER_TEXT,
  LICENSE_NAME,
  LICENSE_URL,
  PROJECT_URL
} from '@shared/constants'
import {
  PROXY_TEST_TIMEOUT_MS,
  PROXY_TEST_URL,
  normalizeProxyUrl,
  proxyUrlError
} from '@shared/proxy'
import type { AppInfo, ProxyTestResult, Settings, UpdateStatus } from '@shared/types'
import { useEffect, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { api } from '@/lib/api'
import { cn, errorMessage } from '@/lib/utils'
import { useLinesStore } from '@/store/lines'
import { useSettingsStore } from '@/store/settings'

const HEALTH_INTERVALS = [
  { value: '0', label: '关闭' },
  { value: String(30 * 60 * 1000), label: '30 分钟' },
  { value: String(60 * 60 * 1000), label: '1 小时' }
] as const

function Row({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div className="min-w-0">
        <p className="text-sm">{title}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function SettingsPage(): React.JSX.Element {
  const settings = useSettingsStore((state) => state.settings)
  const patch = useSettingsStore((state) => state.patch)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [update, setUpdate] = useState<UpdateStatus | null>(null)
  const [disclaimerOpen, setDisclaimerOpen] = useState(false)
  const [clearStep, setClearStep] = useState<0 | 1 | 2>(0)
  const [dataMessage, setDataMessage] = useState<string | null>(null)
  // 代理地址改成显式保存：输入过程只改草稿（null 表示没有未保存的修改），
  // 保存后才写回主进程并应用到会话
  const [proxyDraft, setProxyDraft] = useState<string | null>(null)
  const [proxySaving, setProxySaving] = useState(false)
  const [proxySaved, setProxySaved] = useState(false)
  const [proxyTesting, setProxyTesting] = useState(false)
  const [proxyTest, setProxyTest] = useState<ProxyTestResult | null>(null)

  useEffect(() => {
    void api.app.info().then(setInfo)
    return api.updater.onStatus(setUpdate)
  }, [])

  const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => {
    void patch({ [key]: value } as Partial<Settings>)
  }

  const exportConfig = async (): Promise<void> => {
    const result = await api.data.exportConfig()
    setDataMessage(result.canceled ? '已取消导出' : '配置已导出')
  }

  const clearAll = async (): Promise<void> => {
    const result = await api.data.clearAll()
    useSettingsStore.setState({ settings: result.settings })
    useLinesStore.setState({ lines: result.lines, error: null })
    setClearStep(0)
    setDataMessage('已清空设置、线路、历史和收藏')
    setProxyDraft(null)
    setProxySaved(false)
    setProxyTest(null)
  }

  const proxyValue = proxyDraft ?? settings.proxyUrl
  const proxyDirty =
    proxyDraft !== null && normalizeProxyUrl(proxyDraft) !== normalizeProxyUrl(settings.proxyUrl)
  const proxyInvalid = proxyValue.trim() ? proxyUrlError(proxyValue) : null
  const proxyHint = proxyInvalid
    ? { tone: 'error' as const, text: proxyInvalid }
    : proxySaving
      ? { tone: 'muted' as const, text: '保存中…' }
      : proxySaved
        ? { tone: 'ok' as const, text: '已保存，立即作用于主界面与播放器' }
        : proxyDirty
          ? { tone: 'muted' as const, text: '有未保存的修改，点保存或按回车生效' }
          : settings.proxyUrl
            ? { tone: 'muted' as const, text: `当前生效：${settings.proxyUrl}` }
            : { tone: 'muted' as const, text: '留空时按系统代理处理' }

  const saveProxy = async (): Promise<void> => {
    if (!proxyDirty || proxyInvalid) return
    setProxySaving(true)
    try {
      await patch({ proxyUrl: normalizeProxyUrl(proxyValue) })
      const { error } = useSettingsStore.getState()
      if (!error) {
        setProxyDraft(null)
        setProxySaved(true)
      }
    } finally {
      setProxySaving(false)
    }
  }

  const testProxy = async (): Promise<void> => {
    setProxyTesting(true)
    setProxyTest(null)
    try {
      setProxyTest(
        await api.settings.testProxy({
          mode: settings.proxyMode,
          url: settings.proxyMode === 'manual' ? proxyValue.trim() : ''
        })
      )
    } catch (error) {
      setProxyTest({ ok: false, error: errorMessage(error) })
    } finally {
      setProxyTesting(false)
    }
  }

  const checkUpdate = async (): Promise<void> => {
    setUpdate({ state: 'checking' })
    setUpdate(await api.updater.check())
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <PageHeader title="设置" description="修改后立即生效并持久化；代理地址需点保存或按回车" />

      <section className="rounded-2xl border border-border/70 bg-card/50 px-4 py-2 backdrop-blur">
        <h2 className="pt-2 text-xs font-medium text-muted-foreground">外观</h2>
        <Row title="主题" description="跟随系统或手动指定明暗">
          <Select
            value={settings.theme}
            onValueChange={(value) => set('theme', value as Settings['theme'])}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">跟随系统</SelectItem>
              <SelectItem value="light">浅色</SelectItem>
              <SelectItem value="dark">深色</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        <Separator />
        <Row
          title="关闭窗口时"
          description="点右上角关闭按钮后的行为；勾过「记住我的选择」也能在这里改回询问"
        >
          <Select
            value={settings.closeAction}
            onValueChange={(value) => set('closeAction', value as Settings['closeAction'])}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ask">每次询问</SelectItem>
              <SelectItem value="tray">最小化到托盘</SelectItem>
              <SelectItem value="quit">直接退出</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/50 px-4 py-2 backdrop-blur">
        <h2 className="pt-2 text-xs font-medium text-muted-foreground">播放</h2>
        <Row title="自动降级" description="当前线路失败时自动尝试下一条">
          <Switch
            checked={settings.autoFallback}
            onCheckedChange={(value) => set('autoFallback', value)}
          />
        </Row>
        <Separator />
        <Row
          title="选中线路后立即切换"
          description="播放中在下拉框换线路时直接重新解析；关闭则需再点「开始播放」"
        >
          <Switch
            checked={settings.switchLineOnSelect}
            onCheckedChange={(value) => set('switchLineOnSelect', value)}
          />
        </Row>
        <Separator />
        <Row title="最大尝试线路数" description="自动降级时最多尝试的线路数量（1-10）">
          <Input
            type="number"
            min={1}
            max={10}
            className="w-24"
            value={settings.maxFallbackAttempts}
            onChange={(event) => set('maxFallbackAttempts', Number(event.target.value) || 1)}
          />
        </Row>
        <Separator />
        <Row title="播放超时" description="单条线路等待加载的最长毫秒数（5000-60000）">
          <Input
            type="number"
            min={5000}
            max={60000}
            step={1000}
            className="w-28"
            value={settings.playTimeoutMs}
            onChange={(event) => set('playTimeoutMs', Number(event.target.value) || 15000)}
          />
        </Row>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/50 px-4 py-2 backdrop-blur">
        <h2 className="pt-2 text-xs font-medium text-muted-foreground">线路检测</h2>
        <Row title="定时检测" description="启动后会先检测一次；之后按这个间隔重复，默认关闭">
          <Select
            value={String(settings.healthCheckIntervalMs)}
            onValueChange={(value) => set('healthCheckIntervalMs', Number(value))}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HEALTH_INTERVALS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Separator />
        <Row title="检测超时" description="单条线路探测的最长毫秒数（3000-30000）">
          <Input
            type="number"
            min={3000}
            max={30000}
            step={1000}
            className="w-28"
            value={settings.healthTimeoutMs}
            onChange={(event) => set('healthTimeoutMs', Number(event.target.value) || 15000)}
          />
        </Row>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/50 px-4 py-2 backdrop-blur">
        <h2 className="pt-2 text-xs font-medium text-muted-foreground">网络</h2>
        <Row title="代理模式" description="作用于主界面与播放器会话">
          <Select
            value={settings.proxyMode}
            onValueChange={(value) => {
              set('proxyMode', value as Settings['proxyMode'])
              setProxyTest(null)
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">跟随系统</SelectItem>
              <SelectItem value="none">不使用</SelectItem>
              <SelectItem value="manual">手动</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        <Separator />
        <Row title="User-Agent" description="留空则使用系统默认，作用于主界面与播放器">
          <Input
            className="w-64"
            placeholder="默认"
            value={settings.userAgent}
            onChange={(event) => set('userAgent', event.target.value)}
          />
        </Row>
        {settings.proxyMode === 'manual' && (
          <>
            <Separator />
            <div className="py-3">
              <div className="flex items-center justify-between gap-6">
                <div className="min-w-0">
                  <p className="text-sm">代理地址</p>
                  <p className="text-xs text-muted-foreground">
                    支持 http://、https://、socks4://、socks5://，例如 http://127.0.0.1:7890
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Input
                    className={cn(
                      'w-64',
                      proxyInvalid &&
                        'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/30'
                    )}
                    placeholder="http://127.0.0.1:7890"
                    aria-invalid={Boolean(proxyInvalid)}
                    value={proxyValue}
                    onChange={(event) => {
                      setProxyDraft(event.target.value)
                      setProxySaved(false)
                      setProxyTest(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void saveProxy()
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!proxyDirty || proxySaving || Boolean(proxyInvalid)}
                    onClick={() => void saveProxy()}
                  >
                    {proxySaving ? '保存中…' : '保存'}
                  </Button>
                </div>
              </div>
              <p
                aria-live="polite"
                className={cn(
                  'mt-1.5 text-xs',
                  proxyHint.tone === 'error' && 'text-destructive',
                  proxyHint.tone === 'ok' && 'text-emerald-600 dark:text-emerald-400',
                  proxyHint.tone === 'muted' && 'text-muted-foreground'
                )}
              >
                {proxyHint.text}
              </p>
            </div>
          </>
        )}
        <Separator />
        <Row
          title="连接测试"
          description={
            settings.proxyMode === 'manual'
              ? `经填写的代理访问 ${PROXY_TEST_URL}，${PROXY_TEST_TIMEOUT_MS / 1000} 秒超时`
              : settings.proxyMode === 'none'
                ? `不使用代理直接访问 ${PROXY_TEST_URL}，${PROXY_TEST_TIMEOUT_MS / 1000} 秒超时`
                : `经系统代理访问 ${PROXY_TEST_URL}，${PROXY_TEST_TIMEOUT_MS / 1000} 秒超时`
          }
        >
          <Button
            size="sm"
            variant="outline"
            disabled={
              proxyTesting ||
              (settings.proxyMode === 'manual' && (!proxyValue.trim() || Boolean(proxyInvalid)))
            }
            onClick={() => void testProxy()}
          >
            {proxyTesting ? '测试中…' : '测试'}
          </Button>
        </Row>
        {proxyTest && (
          <p
            aria-live="polite"
            className={cn(
              'pb-3 text-xs',
              proxyTest.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
            )}
          >
            {proxyTest.ok
              ? `连接成功，耗时 ${proxyTest.latencyMs ?? 0} ms`
              : `连接失败：${proxyTest.error ?? '未知错误'}`}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/50 px-4 py-2 backdrop-blur">
        <h2 className="pt-2 text-xs font-medium text-muted-foreground">关于</h2>
        <Row title={`${APP_NAME} ${info?.version ?? ''}`} description={info?.platform}>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {update?.state === 'checking'
                ? '检查中…'
                : update?.state === 'none'
                  ? '已是最新'
                  : update?.state === 'available'
                    ? `发现新版本 ${update.version}`
                    : update?.state === 'downloading'
                      ? `下载中 ${update.percent ?? 0}%`
                      : update?.state === 'downloaded'
                        ? '下载完成，重启安装'
                        : (update?.message ?? '')}
            </span>
            {update?.state === 'downloaded' ? (
              <Button size="sm" onClick={() => void api.updater.install()}>
                重启安装
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => void checkUpdate()}>
                检查更新
              </Button>
            )}
          </div>
        </Row>
        <Separator />
        <Row title="项目主页" description="源代码、问题反馈与发布说明">
          <Button size="sm" variant="outline" asChild>
            <a href={PROJECT_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </Button>
        </Row>
        <Separator />
        <Row title="开源许可" description={LICENSE_NAME}>
          <Button size="sm" variant="outline" asChild>
            <a href={LICENSE_URL} target="_blank" rel="noreferrer">
              查看许可
            </a>
          </Button>
        </Row>
        <Separator />
        <Row title="免责声明" description="首次启动确认过的使用条款与内容边界">
          <Button size="sm" variant="outline" onClick={() => setDisclaimerOpen(true)}>
            查看
          </Button>
        </Row>
        <Separator />
        <Row title="数据目录" description={info?.userDataPath}>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void exportConfig()}>
              导出配置
            </Button>
            <Button size="sm" variant="outline" onClick={() => setClearStep(1)}>
              清空全部数据
            </Button>
          </div>
        </Row>
        {dataMessage && <p className="pb-3 text-xs text-muted-foreground">{dataMessage}</p>}
      </section>

      <Dialog open={clearStep > 0} onOpenChange={(open) => !open && setClearStep(0)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{clearStep === 1 ? '清空全部数据？' : '再次确认'}</DialogTitle>
            <DialogDescription>
              {clearStep === 1
                ? '将清除设置、线路改动、播放历史和收藏，恢复到初始状态。'
                : '此操作不可恢复。确定要清空全部数据吗？'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearStep(0)}>
              取消
            </Button>
            {clearStep === 1 ? (
              <Button onClick={() => setClearStep(2)}>继续</Button>
            ) : (
              <Button variant="destructive" onClick={() => void clearAll()}>
                清空
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={disclaimerOpen} onOpenChange={setDisclaimerOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>使用前请阅读</DialogTitle>
            <DialogDescription>
              Free Video 是一个纯播放容器，请自行判断内容来源的合法性。
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border bg-muted/50 p-4 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
            {DISCLAIMER_TEXT}
          </div>

          <DialogFooter>
            <Button onClick={() => setDisclaimerOpen(false)}>知道了</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="pb-4 text-[11px] leading-relaxed text-muted-foreground">
        本软件仅作为第三方网页的播放容器，不存储、不转码、不分发任何视频内容。请遵守所在地区法律法规，支持正版内容。
      </p>
    </div>
  )
}
