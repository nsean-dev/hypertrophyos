import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppErrorBoundary from './AppErrorBoundary'

function BrokenPage(): never {
  throw new Error('chunk failed')
}

function ThrowsUnknownValue(): never {
  throw 'chunk failed with an unknown value'
}

describe('AppErrorBoundary', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows a recoverable reload surface when a child render fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    render(
      <AppErrorBoundary>
        <BrokenPage />
      </AppErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('The app needs a reload')
    expect(screen.getByRole('button', { name: 'Reload app' })).toBeVisible()
    expect(screen.queryByText('chunk failed')).not.toBeInTheDocument()
  })

  it('shows the generic fallback when a child throws an unknown value', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    render(
      <AppErrorBoundary>
        <ThrowsUnknownValue />
      </AppErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('This screen failed to load cleanly')
    expect(screen.queryByText('chunk failed with an unknown value')).not.toBeInTheDocument()
  })

  it('invokes the reload action once without navigating the test window', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })

    render(
      <AppErrorBoundary>
        <BrokenPage />
      </AppErrorBoundary>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reload app' }))

    expect(reload).toHaveBeenCalledOnce()
  })
})
