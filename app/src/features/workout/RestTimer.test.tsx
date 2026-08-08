// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RestTimer from './RestTimer'

function stubAudioContext() {
  const oscillator = {
    connect: vi.fn(),
    frequency: { value: 0 },
    start: vi.fn(),
    stop: vi.fn(),
  }
  const gain = {
    connect: vi.fn(),
    gain: {
      exponentialRampToValueAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
    },
  }
  const context = {
    currentTime: 0,
    destination: {},
    createGain: vi.fn(() => gain),
    createOscillator: vi.fn(() => oscillator),
  }
  const AudioContextMock = vi.fn(function () {
    return context
  })

  vi.stubGlobal('AudioContext', AudioContextMock)

  return { AudioContextMock, context, gain, oscillator }
}

function stubVibration() {
  const vibrate = vi.fn()
  vi.stubGlobal('navigator', { vibrate })
  return vibrate
}

describe('RestTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('renders nothing when startToken is zero', () => {
    const { container } = render(<RestTimer seconds={60} startToken={0} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('starts the countdown from seconds when startToken is nonzero', () => {
    render(<RestTimer seconds={5} startToken={1} />)

    expect(screen.getByText('Resting')).toBeVisible()
    expect(screen.getByText('0:05')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Skip' })).toBeVisible()
  })

  it('catches up from a wall-clock deadline after timer callbacks are delayed', () => {
    stubAudioContext()
    render(<RestTimer seconds={5} startToken={1} />)

    act(() => {
      vi.setSystemTime(Date.now() + 5_000)
      vi.advanceTimersByTime(1_000)
    })

    expect(screen.getByText('Rest complete!')).toBeVisible()
    expect(screen.getByText('0:00')).toBeVisible()
  })

  it('does not restart or change the original restart prescription when seconds changes', () => {
    const view = render(<RestTimer seconds={30} startToken={1} />)

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByText('0:29')).toBeVisible()

    view.rerender(<RestTimer seconds={90} startToken={1} />)
    expect(screen.getByText('0:29')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByText('0:30')).toBeVisible()
  })

  it('adjusts running and paused time without changing the restart prescription', () => {
    render(<RestTimer seconds={30} startToken={1} />)

    expect(screen.getByRole('button', { name: 'Remove 15 seconds' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Add 15 seconds' }))
    expect(screen.getByText('0:45')).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByText('0:44')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove 15 seconds' }))
    expect(screen.getByText('0:29')).toBeVisible()
    act(() => {
      vi.advanceTimersByTime(2_000)
    })
    expect(screen.getByText('0:29')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByText('0:30')).toBeVisible()
  })

  it('keeps removal disabled at the minimum adjustment boundary', () => {
    render(<RestTimer seconds={15} startToken={1} />)

    expect(screen.getByRole('button', { name: 'Remove 15 seconds' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Add 15 seconds' }))
    expect(screen.getByRole('button', { name: 'Remove 15 seconds' })).toBeEnabled()
    expect(screen.getByText('0:30')).toBeVisible()
  })

  it('shows completion and invokes the audio path when the countdown reaches zero', () => {
    const audio = stubAudioContext()
    const vibrate = stubVibration()
    render(<RestTimer seconds={2} startToken={1} />)

    act(() => {
      vi.advanceTimersByTime(2_000)
    })

    expect(screen.getByText('Rest complete!')).toBeVisible()
    expect(screen.getByText('0:00')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Restart' })).toBeVisible()
    expect(audio.AudioContextMock).toHaveBeenCalledOnce()
    expect(audio.context.createOscillator).toHaveBeenCalledOnce()
    expect(audio.context.createGain).toHaveBeenCalledOnce()
    expect(audio.oscillator.start).toHaveBeenCalledOnce()
    expect(audio.oscillator.stop).toHaveBeenCalledWith(0.6)
    expect(vibrate).toHaveBeenCalledWith([120, 80, 120])
  })

  it('lets the user enable a browser alert and notifies when rest completes', async () => {
    const NotificationMock = vi.fn(function () {}) as unknown as typeof Notification
    Object.defineProperty(NotificationMock, 'permission', {
      configurable: true,
      value: 'default',
      writable: true,
    })
    NotificationMock.requestPermission = vi.fn(async () => {
      Object.defineProperty(NotificationMock, 'permission', {
        configurable: true,
        value: 'granted',
        writable: true,
      })
      return 'granted' as NotificationPermission
    })
    vi.stubGlobal('Notification', NotificationMock)

    render(<RestTimer seconds={1} startToken={1} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enable browser alerts' }))
    })
    expect(screen.getByLabelText('Browser alerts enabled')).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(NotificationMock).toHaveBeenCalledWith('Rest complete!', {
      body: 'Your rest period is complete. Start your next round when ready.',
      tag: 'hypertrophyos-rest-complete',
    })
  })

  it('pauses without losing the remaining time and resumes to completion', () => {
    const audio = stubAudioContext()
    render(<RestTimer seconds={5} startToken={1} />)

    act(() => {
      vi.advanceTimersByTime(2_000)
    })
    expect(screen.getByText('0:03')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText('Rest paused')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Resume' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Restart' })).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(3_000)
    })
    expect(screen.getByText('0:03')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    act(() => {
      vi.advanceTimersByTime(3_000)
    })

    expect(screen.getByText('Rest complete!')).toBeVisible()
    expect(audio.AudioContextMock).toHaveBeenCalledOnce()
  })

  it('hides the running timer when Skip is clicked', () => {
    render(<RestTimer seconds={5} startToken={1} />)

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))

    expect(screen.queryByText('Resting')).not.toBeInTheDocument()
    expect(screen.queryByText('0:05')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
  })

  it('restarts a completed timer', () => {
    stubAudioContext()
    render(<RestTimer seconds={2} startToken={1} />)

    act(() => {
      vi.advanceTimersByTime(2_000)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))

    expect(screen.getByText('Resting')).toBeVisible()
    expect(screen.getByText('0:02')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Skip' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeVisible()
    expect(screen.queryByText('Rest complete!')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByText('0:01')).toBeVisible()
  })

  it.each([
    ['zero', 0],
    ['NaN', Number.NaN],
    ['positive infinity', Number.POSITIVE_INFINITY],
    ['negative infinity', Number.NEGATIVE_INFINITY],
  ])('does not show a negative countdown for %s seconds', (_label, seconds) => {
    stubAudioContext()
    render(<RestTimer seconds={seconds} startToken={1} />)

    expect(screen.getByText('0:00')).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(screen.getByText('0:00')).toBeVisible()
    expect(screen.queryByText(/-\d/)).not.toBeInTheDocument()
  })
})
