// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Licenses from './Licenses'

describe('Licenses', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the shipped notices with a way back to Settings', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('react@19.3.0 (MIT)\nMIT License')))
    render(<MemoryRouter><Licenses /></MemoryRouter>)
    expect(await screen.findByText(/react@19\.3\.0 \(MIT\)/)).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'Open-source licenses' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Back to Settings' })).toBeVisible()
  })

  it('says so when the notices cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    render(<MemoryRouter><Licenses /></MemoryRouter>)
    expect(await screen.findByText('The license notices could not be loaded.')).toBeVisible()
  })
})
