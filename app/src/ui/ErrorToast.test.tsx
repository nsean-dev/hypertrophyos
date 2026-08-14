// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ErrorToast from './ErrorToast'
import { reportError } from './errors'

describe('ErrorToast', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('starts hidden until an error is surfaced', () => {
    render(<ErrorToast />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('renders a contextual error with an accessible alert surface', () => {
    render(<ErrorToast />)

    act(() => {
      reportError(new Error('IndexedDB rejected'), 'Could not save set')
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'That set edit was not saved. The previously saved set is unchanged. Try again.',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent('IndexedDB rejected')
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeVisible()
  })

  it('offers and runs a retry action without auto-expiring it', () => {
    vi.useFakeTimers()
    const retry = vi.fn()
    render(<ErrorToast />)

    act(() => {
      reportError(new Error('QuotaExceededError'), 'Could not save set', {
        label: 'Retry',
        onClick: retry,
      })
    })

    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible()
    act(() => {
      vi.advanceTimersByTime(6001)
    })
    expect(screen.getByRole('alert')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('dismisses a surfaced error with the dismiss button', () => {
    render(<ErrorToast />)

    act(() => {
      reportError(new Error('Save failed'), 'Could not save set')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('automatically expires a surfaced error after six seconds', () => {
    vi.useFakeTimers()
    render(<ErrorToast />)

    act(() => {
      reportError(new Error('Quota exceeded'), 'Could not save set')
    })
    expect(screen.getByRole('alert')).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(5999)
    })
    expect(screen.getByRole('alert')).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not surface later errors after it is unmounted', () => {
    const { unmount } = render(<ErrorToast />)
    unmount()

    act(() => {
      reportError(new Error('Should stay hidden'), 'Could not save set')
    })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
