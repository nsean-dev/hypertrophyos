import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './Button'

type Props = { children: ReactNode }

type State = {
  error: Error | null
}

/** Keep a render or lazy-chunk failure recoverable instead of leaving a blank app shell. */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error('Unexpected application error') }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('HypertrophyOS render error', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <main
          role="alert"
          className="grid min-h-screen place-items-center bg-base px-6 py-12 text-center text-ink"
        >
          <div className="max-w-sm">
            <p className="eyebrow text-accent">HypertrophyOS</p>
            <h1 className="ol-screen-title mt-3">The app needs a reload</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              This screen failed to load cleanly. Your local workout data is still stored in the
              browser. Reload the app and try again.
            </p>
            <Button
              variant="primary"
              size="md"
              radius="lg"
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6"
            >
              Reload app
            </Button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
