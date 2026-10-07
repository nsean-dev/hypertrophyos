import type { KeyboardEvent } from 'react'

/** Dismiss numeric keyboards when their current keyboard layout supplies a return key. */
export function dismissNumericKeyboardOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  event.currentTarget.blur()
}
