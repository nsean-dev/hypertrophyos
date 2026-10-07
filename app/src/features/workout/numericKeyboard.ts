import type { KeyboardEvent } from 'react'

/** Let iOS number-pad users dismiss the keyboard without leaving the focused draft behind. */
export function dismissNumericKeyboardOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  event.currentTarget.blur()
}
