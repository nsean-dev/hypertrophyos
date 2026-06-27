import { useState } from 'react'
import { imageUrl } from '../db/content'

/** Lazy CDN image with a graceful placeholder when offline / missing. */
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
        className={`flex items-center justify-center bg-surface-2 text-2xl text-muted-deep ${className}`}
      >
        🏋️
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
