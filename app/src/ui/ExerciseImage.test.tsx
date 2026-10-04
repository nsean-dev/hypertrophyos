// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ExerciseImage from './ExerciseImage'

// These tests cover the photo plumbing, which stays in place while photos are switched off.
vi.mock('../lib/exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: true }))

const imageUrlMock = vi.hoisted(() => vi.fn((path: string) => `/test-images/${path}`))

vi.mock('../db/content', () => ({
  imageUrl: (path: string) => imageUrlMock(path),
}))

describe('ExerciseImage', () => {
  afterEach(() => {
    cleanup()
    imageUrlMock.mockClear()
  })

  it('renders an accessible placeholder when no image path is available', () => {
    render(<ExerciseImage path={undefined} alt="Barbell squat" className="h-24 w-full" />)

    const placeholder = screen.getByRole('img', { name: 'Barbell squat' })

    expect(placeholder).toBeVisible()
    expect(placeholder.tagName).toBe('DIV')
    expect(placeholder).toHaveClass('flex', 'bg-surface-2', 'h-24', 'w-full')
    expect(imageUrlMock).not.toHaveBeenCalled()
  })

  it('renders a lazy image with the provided alt, source, and class attributes', () => {
    render(
      <ExerciseImage
        path="barbell-squat/start.jpg"
        alt="Barbell squat"
        className="h-48 rounded-lg"
      />,
    )

    const image = screen.getByRole('img', { name: 'Barbell squat' })

    expect(image).toHaveAttribute('src', '/test-images/barbell-squat/start.jpg')
    expect(image).toHaveAttribute('alt', 'Barbell squat')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image).toHaveClass('bg-surface-2', 'object-cover', 'h-48', 'rounded-lg')
    expect(imageUrlMock).toHaveBeenCalledWith('barbell-squat/start.jpg')
  })

  it('replaces a failed image with an accessible placeholder', () => {
    render(
      <ExerciseImage
        path="barbell-squat/start.jpg"
        alt="Barbell squat"
        className="h-48 rounded-lg"
      />,
    )

    const image = screen.getByRole('img', { name: 'Barbell squat' })
    fireEvent.error(image)

    const placeholder = screen.getByRole('img', { name: 'Barbell squat' })

    expect(placeholder).toBeVisible()
    expect(placeholder.tagName).toBe('DIV')
    expect(placeholder).not.toBe(image)
    expect(placeholder).toHaveClass('flex', 'bg-surface-2', 'h-48', 'rounded-lg')
    expect(imageUrlMock).toHaveBeenCalledTimes(1)
  })
})
