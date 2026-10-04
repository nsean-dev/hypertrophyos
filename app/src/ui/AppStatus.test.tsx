// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppStatus from './AppStatus'

const mocks = vi.hoisted(() => ({
  hasPendingServiceWorkerUpdate: vi.fn(),
  applyPendingServiceWorkerUpdate: vi.fn(),
}))

vi.mock('./serviceWorker', () => ({
  SERVICE_WORKER_UPDATE_EVENT: 'hypertrophyos:service-worker-update-ready',
  hasPendingServiceWorkerUpdate: (...args: unknown[]) => mocks.hasPendingServiceWorkerUpdate(...args),
  applyPendingServiceWorkerUpdate: (...args: unknown[]) => mocks.applyPendingServiceWorkerUpdate(...args),
}))

function renderStatus(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppStatus />
    </MemoryRouter>,
  )
}

describe('AppStatus', () => {
  beforeEach(() => {
    mocks.hasPendingServiceWorkerUpdate.mockReset().mockResolvedValue(false)
    mocks.applyPendingServiceWorkerUpdate.mockReset().mockResolvedValue(true)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a reassuring offline message and clears it when connectivity returns', () => {
    renderStatus()

    fireEvent(window, new Event('offline'))
    expect(screen.getByText('Working offline — your data is saved on this device.')).toBeVisible()

    fireEvent(window, new Event('online'))
    expect(screen.queryByText('Working offline — your data is saved on this device.')).not.toBeInTheDocument()
  })

  it('surfaces a waiting update globally and lets the user defer it', async () => {
    const user = userEvent.setup()
    renderStatus('/body')

    fireEvent(window, new Event('hypertrophyos:service-worker-update-ready'))

    expect(screen.getByText('An app update is ready')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByText('An app update is ready')).not.toBeInTheDocument()
  })

  it('applies a waiting update when the user chooses it outside a workout', async () => {
    const user = userEvent.setup()
    renderStatus('/body')

    fireEvent(window, new Event('hypertrophyos:service-worker-update-ready'))
    await user.click(screen.getByRole('button', { name: 'Apply update' }))

    expect(mocks.applyPendingServiceWorkerUpdate).toHaveBeenCalledOnce()
    expect(mocks.applyPendingServiceWorkerUpdate.mock.calls[0]?.[0]).toEqual(expect.any(Function))
  })

  it('keeps a still-waiting update available after activation fails', async () => {
    mocks.hasPendingServiceWorkerUpdate.mockResolvedValue(true)
    mocks.applyPendingServiceWorkerUpdate.mockResolvedValue(false)
    const user = userEvent.setup()
    renderStatus('/body')

    expect(await screen.findByText('An app update is ready')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Apply update' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Apply update' })).toBeEnabled()
    })
    expect(screen.getByRole('alert')).toHaveTextContent('The update did not finish. You can try again.')
    expect(mocks.hasPendingServiceWorkerUpdate).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole('button', { name: 'Apply update' }))
    expect(mocks.applyPendingServiceWorkerUpdate).toHaveBeenCalledTimes(2)
  })

  it('clears a timed-out update message when activation finishes during a workout', async () => {
    mocks.hasPendingServiceWorkerUpdate.mockResolvedValue(true)
    mocks.applyPendingServiceWorkerUpdate.mockResolvedValue(false)
    const user = userEvent.setup()
    renderStatus('/body')

    expect(await screen.findByText('An app update is ready')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Apply update' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The update did not finish.')

    const onControllerChange = mocks.applyPendingServiceWorkerUpdate.mock.calls[0]?.[0] as () => void
    const previousPath = window.location.pathname
    try {
      window.history.replaceState({}, '', '/workout/session-1')
      act(() => onControllerChange())
      expect(screen.queryByText('An app update is ready')).not.toBeInTheDocument()
    } finally {
      window.history.replaceState({}, '', previousPath)
    }
  })

  it('does not restore a stale prompt when the pending-worker recheck resolves after activation', async () => {
    let resolveRecheck: (pending: boolean) => void = () => {}
    mocks.hasPendingServiceWorkerUpdate
      .mockResolvedValueOnce(true)
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => { resolveRecheck = resolve }))
    mocks.applyPendingServiceWorkerUpdate.mockResolvedValue(false)
    const user = userEvent.setup()
    renderStatus('/body')

    expect(await screen.findByText('An app update is ready')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Apply update' }))
    await waitFor(() => expect(mocks.hasPendingServiceWorkerUpdate).toHaveBeenCalledTimes(2))

    const onControllerChange = mocks.applyPendingServiceWorkerUpdate.mock.calls[0]?.[0] as () => void
    const previousPath = window.location.pathname
    try {
      window.history.replaceState({}, '', '/workout/session-1')
      act(() => onControllerChange())
      await act(async () => resolveRecheck(true))
      expect(screen.queryByText('An app update is ready')).not.toBeInTheDocument()
    } finally {
      window.history.replaceState({}, '', previousPath)
    }
  })

  it('does not offer activation during an in-progress workout', async () => {
    mocks.hasPendingServiceWorkerUpdate.mockResolvedValue(true)
    renderStatus('/workout/session-1')

    expect(await screen.findByText('An app update is ready')).toBeVisible()
    expect(screen.getByText(/Finish or pause this workout before applying it/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Apply update' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Later' })).toBeVisible()
  })
})
