import { handle } from '../register'
import { loadSettings, patchSettings, testProxyConnection } from '../../services/settings-service'

export function registerSettingsHandlers(): void {
  handle('settings:get', () => loadSettings())
  handle('settings:patch', (patch) => patchSettings(patch))
  handle('settings:test-proxy', (input) => testProxyConnection(input))
}
