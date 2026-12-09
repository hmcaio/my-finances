import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { reportsBadRequestHandler } from '../../mocks/handlers/reports'
import { downloadReports, expectedReportFileName, REPORT_TYPES, type ReportType } from './reports'
import shared from '../../test/contracts/reportFileNames.json'

describe('reports API client', () => {
  let createObjectURL: ReturnType<typeof vi.fn>
  let revokeObjectURL: ReturnType<typeof vi.fn>
  let clicked: HTMLAnchorElement[]

  beforeEach(() => {
    createObjectURL = vi.fn(() => 'blob:reports')
    revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    clicked = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('saves the file once and sends the request id header', async () => {
    let requestId: string | null = null
    server.use(
      http.post('/api/reports', ({ request }) => {
        requestId = request.headers.get('X-Request-Id')
        return HttpResponse.arrayBuffer(new ArrayBuffer(4), {
          headers: { 'Content-Type': 'text/csv' },
        })
      }),
    )

    await downloadReports(['ANNUAL_SUMMARY'])

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(clicked).toHaveLength(1)
    expect(requestId).toMatch(/^[A-Za-z0-9-]{1,64}$/)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:reports')
  })

  it('saves under the name in Content-Disposition, not one of its own', async () => {
    server.use(
      http.post('/api/reports', () =>
        HttpResponse.arrayBuffer(new ArrayBuffer(4), {
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition':
              'attachment; filename="my-finances-annual-summary-1999-12-31.csv"',
          },
        }),
      ),
    )

    await downloadReports(['ANNUAL_SUMMARY'])

    expect(clicked[0].download).toBe('my-finances-annual-summary-1999-12-31.csv')
  })

  it.each([
    ['has no filename', 'attachment'],
    ['has an empty filename', 'attachment; filename=""'],
    ['is cut short', 'attachment; filename="my-finances-'],
  ])('saves under the announced name when Content-Disposition %s', async (_, disposition) => {
    server.use(
      http.post('/api/reports', () =>
        HttpResponse.arrayBuffer(new ArrayBuffer(4), {
          headers: { 'Content-Type': 'text/csv', 'Content-Disposition': disposition },
        }),
      ),
    )

    await downloadReports(['ANNUAL_SUMMARY'])

    expect(clicked[0].download).toBe(expectedReportFileName(['ANNUAL_SUMMARY']))
  })

  it('sends the selected types and filter as the request body', async () => {
    let body: unknown
    server.use(
      http.post('/api/reports', async ({ request }) => {
        body = await request.clone().json()
        return HttpResponse.arrayBuffer(new ArrayBuffer(4), {
          headers: { 'Content-Type': 'text/csv' },
        })
      }),
    )

    await downloadReports(['ANNUAL_SUMMARY'], { month: '2026-06' })

    expect(body).toEqual({ types: ['ANNUAL_SUMMARY'], filter: { month: '2026-06' } })
  })

  it('surfaces a 400 as an ApiError and saves nothing', async () => {
    server.use(reportsBadRequestHandler)

    await expect(downloadReports([])).rejects.toMatchObject({ status: 400 })
    expect(createObjectURL).not.toHaveBeenCalled()
  })
})

// The cases `ReportControllerTest` holds the backend's names to.
describe('announced report names', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // Late evening west of UTC: a UTC date would already read as the next day.
    vi.setSystemTime(new Date(`${shared.date}T23:30:00`))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(shared.cases)('announces $fileName for $types', ({ types, fileName }) => {
    expect(expectedReportFileName(types as ReportType[])).toBe(fileName)
  })

  it('has a shared case for every report type on its own', () => {
    const alone = shared.cases.filter((c) => c.types.length === 1).map((c) => c.types[0])

    expect(alone.sort()).toEqual(REPORT_TYPES.map((report) => report.type).sort())
  })
})
