import { useState } from 'react'
import { imageUrl } from '../db/content'
import { EXERCISE_PHOTOS_AVAILABLE } from '../lib/exercisePhotos'

/**
 * Lazy bundled image with a graceful placeholder when offline / missing.
 *
 * Callers pass an empty alt when nearby text already identifies the exercise. The
 * placeholder follows that same decorative semantics; non-empty alts remain
 * available for standalone images such as the detail view's start/end states.
 */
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
  const decorative = alt === ''
  if (!EXERCISE_PHOTOS_AVAILABLE || !path || failed) {
    return (
      <div
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : alt}
        aria-hidden={decorative ? true : undefined}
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
      className={`block bg-surface-2 object-cover ${className}`}
    />
  )
}
