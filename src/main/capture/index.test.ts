import { afterEach, expect, it, vi } from 'vitest'
import { app, ipcMain, session } from 'electron'
import { IPC } from '../../shared/ipc'
import { applyCaptureCommandLineSwitches, registerCapture } from './index'

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  session: { defaultSession: { setDisplayMediaRequestHandler: vi.fn() } },
  desktopCapturer: { getSources: async () => [{ id: 'screen:1:0', name: 'Display' }] },
  app: { commandLine: { appendSwitch: vi.fn(), getSwitchValue: () => 'ExistingFeature' } }
}))

afterEach(() => vi.restoreAllMocks())

it('enables capture from every macOS playback device before startup', () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
  applyCaptureCommandLineSwitches()
  expect(app.commandLine.appendSwitch).toHaveBeenCalledWith(
    'enable-features',
    'ExistingFeature,MacCatapCaptureAllDevices'
  )
})

it('grants playback audio alongside the selected Mac display', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
  registerCapture()
  const select = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([key]) => key === IPC.captureSelectSource)
  const [handler, options] = vi.mocked(session.defaultSession.setDisplayMediaRequestHandler).mock
    .calls[0]
  expect(options?.useSystemPicker).toBe(false)
  if (!select || !handler) throw new Error('Missing capture handlers')
  await select[1]({} as Electron.IpcMainInvokeEvent, 'screen:1:0')
  const grant = vi.fn()
  handler({ audioRequested: true } as Parameters<typeof handler>[0], grant)
  expect(grant).toHaveBeenCalledWith({
    video: { id: 'screen:1:0', name: 'Display' },
    audio: 'loopback'
  })
})
