// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ExerciseImage from '../ui/ExerciseImage'
import { cacheImageUrls } from './offlineImages'

const imageUrl = vi.hoisted(() => vi.fn((path: string) => `/exercise-images/${path}`))

vi.mock('./exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: false }))
vi.mock('../db/content', () => ({ imageUrl }))

afterEach(() => {
  vi.unstubAllGlobals()
  imageUrl.mockClear()
})

it('shows an accessible placeholder without requesting a withheld photo', () => {
  render(<ExerciseImage path="Bench_Press/0.jpg" alt="Bench press start" />)

  expect(screen.getByRole('img', { name: 'Bench press start' })).toHaveProperty('tagName', 'DIV')
  expect(imageUrl).not.toHaveBeenCalled()
})

it('does not fetch exercise photos through the manual cache helper in a public build', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)

  await expect(cacheImageUrls(['/exercise-images/Bench_Press/0.jpg'])).resolves.toEqual({
    requested: 1,
    saved: 0,
    failed: 1,
    unsupported: true,
  })
  expect(fetch).not.toHaveBeenCalled()
})
