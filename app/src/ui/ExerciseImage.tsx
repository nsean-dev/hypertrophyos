import { useState } from 'react'
import { imageUrl } from '../db/content'

/** Lazy bundled image with a graceful placeholder when offline / missing. */
export default function ExerciseImage({
  path,
  alt,
  className = '',
}: {
  path: string | undefined
  alt: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  if (!path || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-surface-2 ${className}`}
      >
        <span className="relative h-8 w-8 rounded-full border border-ink/10 bg-base-deep">
          <span className="absolute left-1/2 top-1/2 h-0.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-deep" />
          <span className="absolute left-1/2 top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-deep" />
        </span>
      </div>
    )
  }
  return (
    <img
      src={imageUrl(path)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`bg-surface-2 object-cover ${className}`}
    />
  )
}
