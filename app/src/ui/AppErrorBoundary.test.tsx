import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppErrorBoundary from './AppErrorBoundary'

function BrokenPage(): never {
  throw new Error('chunk failed')
}

describe('AppErrorBoundary', () => {
  afterEach(() => {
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
})
