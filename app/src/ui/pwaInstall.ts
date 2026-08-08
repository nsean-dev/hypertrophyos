export type PwaInstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

export interface PwaInstallState {
  installEvent: PwaInstallEvent | null
  installed: boolean
}

type PwaInstallListener = (state: PwaInstallState) => void

const listeners = new Set<PwaInstallListener>()
let initialized = false
let state: PwaInstallState = {
  installEvent: null,
  installed: isStandaloneDisplayMode(),
}

function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function notify(next: Partial<PwaInstallState>): void {
  state = { ...state, ...next }
  for (const listener of listeners) listener(state)
}

function onBeforeInstallPrompt(event: Event): void {
  const candidate = event as Partial<PwaInstallEvent>
  if (typeof candidate.prompt !== 'function' || candidate.userChoice == null) return
  event.preventDefault()
  notify({ installEvent: candidate as PwaInstallEvent })
}

function onAppInstalled(): void {
  notify({ installEvent: null, installed: true })
}

/** Capture browser install prompts before a lazy Settings route is opened. */
export function initializePwaInstall(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.addEventListener('appinstalled', onAppInstalled)
}

export function getPwaInstallState(): PwaInstallState {
  return state
}

export function subscribePwaInstall(listener: PwaInstallListener): () => void {
  initializePwaInstall()
  listeners.add(listener)
  listener(state)
  return () => {
    listeners.delete(listener)
  }
}

/** Show the browser-owned install dialog for the currently deferred prompt. */
export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | null> {
  const event = state.installEvent
  if (!event) return null

  try {
    await event.prompt()
    const choice = await event.userChoice
    notify({
      installEvent: null,
      ...(choice.outcome === 'accepted' ? { installed: true } : {}),
    })
    return choice.outcome
  } catch {
    notify({ installEvent: null })
    return null
  }
}
