import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../ui'
import LoadingState from '../../ui/LoadingState'

/**
 * Open-source license notices inside the app shell. Linking straight to the .txt file would replace
 * the app with a bare text document, and the iOS app has no browser back button to leave it.
 */
export default function Licenses() {
  const navigate = useNavigate()
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/third-party-notices.txt')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.text()
      })
      .then((body) => { if (!cancelled) setText(body) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="flex flex-col gap-4 px-4 py-6">
      <Button variant="ghost" size="sm" radius="md" className="self-start" onClick={() => navigate('/settings')}>
        Back to Settings
      </Button>
      <h1 className="ol-screen-title text-ink">Open-source licenses</h1>
      {failed ? (
        <p className="text-sm text-muted">The license notices could not be loaded.</p>
      ) : text == null ? (
        <LoadingState label="Loading licenses" />
      ) : (
        <pre className="whitespace-pre-wrap wrap-break-word text-xs leading-5 text-muted-deep">{text}</pre>
      )}
    </div>
  )
}
