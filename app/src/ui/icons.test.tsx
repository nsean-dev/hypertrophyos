// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  DumbbellIcon,
  MedalIcon,
  PlayIcon,
  TrashIcon,
} from './icons'

const icons = [
  ['CheckIcon', CheckIcon],
  ['ChevronLeftIcon', ChevronLeftIcon],
  ['ChevronRightIcon', ChevronRightIcon],
  ['ChevronUpIcon', ChevronUpIcon],
  ['ChevronDownIcon', ChevronDownIcon],
  ['DumbbellIcon', DumbbellIcon],
  ['PlayIcon', PlayIcon],
  ['MedalIcon', MedalIcon],
  ['TrashIcon', TrashIcon],
] as const

describe('icon library', () => {
  afterEach(() => cleanup())

  it('renders every exported icon as a decorative SVG with shared defaults', () => {
    const { container } = render(
      <>
        {icons.map(([name, Icon]) => (
          <Icon key={name} />
        ))}
      </>,
    )

    const svgs = Array.from(container.querySelectorAll('svg'))

    expect(svgs).toHaveLength(icons.length)
    for (const svg of svgs) {
      expect(svg).toBeInstanceOf(SVGSVGElement)
      expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg')
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      expect(svg).toHaveAttribute('viewBox', '0 0 24 24')
      expect(svg).toHaveAttribute('class', 'h-4 w-4')
    }
  })

  it('lets every exported icon replace the default className', () => {
    const className = 'h-6 w-6 text-accent'
    const { container } = render(
      <>
        {icons.map(([name, Icon]) => (
          <Icon key={name} className={className} />
        ))}
      </>,
    )

    const svgs = Array.from(container.querySelectorAll('svg'))

    expect(svgs).toHaveLength(icons.length)
    for (const svg of svgs) {
      expect(svg).toHaveAttribute('class', className)
    }
  })
})
