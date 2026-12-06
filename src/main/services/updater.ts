import { app, shell } from 'electron'
import updater from 'electron-updater'
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { PROJECT_URL } from '@shared/constants'
import { logger } from './logger'
import type { UpdateStatus } from '@shared/types'

const { autoUpdater } = updater

type StatusListener = (status: UpdateStatus) => void

let current: UpdateStatus = { state: 'idle' }
const listeners = new Set<StatusListener>()

// macOS 构建只有 ad-hoc 签名，Squirrel.Mac 校验签名必然失败，
// 所以走自定义安装：electron-updater 下完 zip 后由脚本替换 .app。
let macDownloadedFile: string | null = null

function setStatus(next: UpdateStatus): void {
  current = next
  for (const listener of listeners) {
    listener(next)
  }
}

export function subscribeUpdater(listener: StatusListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function installerScript(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'mac-update.sh')
    : join(app.getAppPath(), 'resources/mac-update.sh')
}

function installOnMac(): void {
  const zip = macDownloadedFile
  if (!zip || !existsSync(zip)) {
    setStatus({ state: 'error', message: '找不到已下载的更新包，请重新检查更新' })
    return
  }

  // 正常安装位置是 /Applications/Free Video.app，execPath 在 Contents/MacOS 下
  const bundlePath = resolve(process.execPath, '../../..')
  if (!bundlePath.endsWith('.app')) {
    setStatus({ state: 'error', message: '当前不是从 .app 安装包运行，无法自动安装' })
    return
  }

  try {
    accessSync(dirname(bundlePath), constants.W_OK)
  } catch {
    void shell.openExternal(`${PROJECT_URL}/releases/latest`)
    setStatus({ state: 'error', message: '安装目录不可写，已打开下载页，请手动下载安装' })
    return
  }

  const script = installerScript()
  if (!existsSync(script)) {
    setStatus({ state: 'error', message: '缺少更新脚本，请手动下载安装' })
    return
  }

  const logPath = join(app.getPath('temp'), 'freevideo-update.log')
  const child = spawn('/bin/bash', [script, String(process.pid), zip, bundlePath, logPath], {
    detached: true,
    stdio: 'ignore',
    cwd: '/'
  })
  child.on('error', (error) => {
    logger.warn('[updater] 更新脚本启动失败', error)
    setStatus({ state: 'error', message: '更新脚本启动失败，请手动下载安装' })
  })
  child.unref()
  app.quit()
}

export function initUpdater(): void {
  autoUpdater.logger = logger
  autoUpdater.autoDownload = true
  // macOS 不能交给 Squirrel 安装（签名校验会失败），改成下载完成后自己替换
  autoUpdater.autoInstallOnAppQuit = process.platform !== 'darwin'

  autoUpdater.on('checking-for-update', () => setStatus({ state: 'checking' }))
  autoUpdater.on('update-available', (info) =>
    setStatus({ state: 'available', version: info.version })
  )
  autoUpdater.on('update-not-available', () => setStatus({ state: 'none' }))
  autoUpdater.on('download-progress', (progress) =>
    setStatus({ state: 'downloading', percent: Math.round(progress.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => {
    macDownloadedFile = info.downloadedFile ?? null
    setStatus({ state: 'downloaded', version: info.version })
  })
  autoUpdater.on('error', (error) =>
    setStatus({ state: 'error', message: error?.message ?? String(error) })
  )
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!app.isPackaged) {
    const status: UpdateStatus = { state: 'idle', message: '开发模式不检查更新' }
    setStatus(status)
    return status
  }

  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    logger.warn('[updater] 检查更新失败', error)
    setStatus({ state: 'error', message: error instanceof Error ? error.message : String(error) })
  }
  return current
}

export function installUpdate(): void {
  if (current.state !== 'downloaded') {
    return
  }
  if (process.platform === 'darwin') {
    installOnMac()
    return
  }
  autoUpdater.quitAndInstall()
}
