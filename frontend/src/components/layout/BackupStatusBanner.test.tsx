import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '../../mocks/server'
import { BackupStatusBanner } from './BackupStatusBanner'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import type { BackupStatus } from '../../api/backupStatus/backupStatus'

function mockStatus(overrides: Partial<BackupStatus>) {
  const base: BackupStatus = {
    state: 'OK',
    localOnly: false,
    lastSuccessAt: '2026-01-01T06:00:00Z',
    lastAttemptAt: '2026-01-01T06:00:00Z',
    lastError: null,
    imageTag: 'abc1234',
    buildId: 'abc1234',
    schemaVersion: '42',
    targetType: 'bind',
    offsiteDeclared: false,
    remoteConfigured: false,
    remoteOk: null,
    count: 3,
  }
  const status = { ...base, ...overrides }
  server.use(http.get('/api/backup-status', () => HttpResponse.json(status)))
  return status
}

describe('BackupStatusBanner', () => {
  it('renders nothing for OK (not local-only)', async () => {
    mockStatus({ state: 'OK', localOnly: false })

    const { container } = renderWithQueryClient(<BackupStatusBanner />)

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('renders nothing for UNKNOWN', async () => {
    mockStatus({
      state: 'UNKNOWN',
      localOnly: false,
      lastSuccessAt: null,
      lastAttemptAt: null,
    })

    const { container } = renderWithQueryClient(<BackupStatusBanner />)

    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('warns for STALE, naming the last success time', async () => {
    mockStatus({ state: 'STALE', lastSuccessAt: '2026-01-01T06:00:00Z' })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/stale/i)
    // 06:00 UTC is 03:00 in the suite's America/Sao_Paulo.
    expect(alert).toHaveTextContent('Jan 01, 2026, 3:00 AM')
  })

  it('warns for STALE with no last success at all', async () => {
    mockStatus({ state: 'STALE', lastSuccessAt: null })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/never/i)
  })

  it('warns for FAILING, naming the last success time', async () => {
    mockStatus({
      state: 'FAILING',
      lastError: 'disk_full',
      lastSuccessAt: '2026-01-01T06:00:00Z',
    })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/failing/i)
    expect(alert).toHaveTextContent('2026')
  })

  it('names the cause when the backups folder is not persistent, instead of the generic text', async () => {
    mockStatus({ state: 'FAILING', lastError: 'storage_not_persistent' })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/BACKUP_DIR/)
    expect(alert).toHaveTextContent(/not being saved/i)
    expect(alert).toHaveTextContent(
      'docker compose -f docker-compose.prod.yml restart backup backend',
    )
    expect(alert).not.toHaveTextContent(/last success/i)
  })

  it('says there is no backup status when the marker is missing in prod', async () => {
    mockStatus({ state: 'FAILING', lastError: 'status_missing', lastSuccessAt: null })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/no backup status/i)
    expect(alert).toHaveTextContent('docker compose -f docker-compose.prod.yml logs backup')
    expect(alert).not.toHaveTextContent(/last success/i)
  })

  it('keeps the generic text for any other failure category', async () => {
    mockStatus({ state: 'FAILING', lastError: 'dump_failed' })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/failing/i)
    expect(alert).toHaveTextContent(/last success/i)
  })

  it('shows an info banner for localOnly (when otherwise OK)', async () => {
    mockStatus({ state: 'OK', localOnly: true })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/only on this machine/i)
    expect(alert).toHaveTextContent('BACKUP_DIR_IS_OFFSITE=1')
  })

  it('shows the warning, not the localOnly info banner, when both conditions hold', async () => {
    mockStatus({ state: 'FAILING', localOnly: true, lastError: 'disk_full' })

    renderWithQueryClient(<BackupStatusBanner />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/failing/i)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('dismisses for this render and does not reappear until remounted', async () => {
    mockStatus({ state: 'STALE' })
    const user = userEvent.setup({ delay: null })

    const { container, unmount } = renderWithQueryClient(<BackupStatusBanner />)

    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: /close/i }))
    await waitFor(() => expect(container).toBeEmptyDOMElement())

    unmount()
    renderWithQueryClient(<BackupStatusBanner />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
