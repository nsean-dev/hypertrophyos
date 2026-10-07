import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'

const numericInputSelector = 'input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"]'

function runsOnIOS(): boolean {
  if (typeof navigator === 'undefined') return false

  const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  // The touch-device check also covers iPadOS Safari and the installed PWA where the browser
  // reports itself as a Mac.
  return (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') || isIOSDevice
}

function isNumericInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.matches(numericInputSelector)
}

/** Adds a real, tappable blur action while iOS's decimal and number keypads are open. */
export default function NumericKeyboardDismiss() {
  const [ios] = useState(runsOnIOS)
  const [focusedInput, setFocusedInput] = useState<HTMLInputElement | null>(null)
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    function handleFocusIn(event: FocusEvent) {
      setFocusedInput(isNumericInput(event.target) ? event.target : null)
    }

    function handleFocusOut() {
      setFocusedInput(null)
    }

    function updateKeyboardInset() {
      const viewport = window.visualViewport
      const inset = viewport
        ? window.innerHeight - viewport.height - viewport.offsetTop
        : 0
      setKeyboardInset(Math.max(0, inset))
    }

    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('focusout', handleFocusOut)
    window.addEventListener('resize', updateKeyboardInset)
    window.visualViewport?.addEventListener('resize', updateKeyboardInset)
    window.visualViewport?.addEventListener('scroll', updateKeyboardInset)
    updateKeyboardInset()

    return () => {
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('focusout', handleFocusOut)
      window.removeEventListener('resize', updateKeyboardInset)
      window.visualViewport?.removeEventListener('resize', updateKeyboardInset)
      window.visualViewport?.removeEventListener('scroll', updateKeyboardInset)
    }
  }, [])

  if (!ios || !focusedInput) return null

  return (
    <div
      className="fixed inset-x-0 z-[60] flex justify-end border-t border-ink/10 bg-base-deep px-[max(1rem,env(safe-area-inset-left))] pt-2 pr-[max(1rem,env(safe-area-inset-right))] shadow-[0_-8px_24px_rgba(0,0,0,0.35)]"
      style={{
        bottom: `${keyboardInset}px`,
        paddingBottom: keyboardInset > 0 ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <button
        type="button"
        className="min-h-11 min-w-16 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => focusedInput.blur()}
      >
        Done
      </button>
    </div>
  )
}
