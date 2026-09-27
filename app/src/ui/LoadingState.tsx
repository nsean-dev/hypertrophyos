import type { ReactNode } from 'react'

export type LoadingStateVariant = 'skeleton' | 'page' | 'message'

export interface LoadingStateProps {
  label: string
  variant?: LoadingStateVariant
  title?: string
  description?: ReactNode
  className?: string
}

/**
 * Shared loading pattern.
 *
 * - `skeleton` (default): a card of shimmering ghost blocks for content with a predictable shape.
 * - `page`: a whole-screen skeleton (title plus stacked cards) for route and app-start loads.
 * - `message`: plain text, for work whose result has no predictable shape.
 *
 * Every variant keeps `role="status"` with the label as its accessible name, so screen readers
 * announce the load even though the skeletons show no text. The visual placeholder waits 180ms
 * before fading in (`ol-delayed-reveal`), so fast local reads never flash a skeleton.
 */
export default function LoadingState({
  label,
  variant = 'skeleton',
  title,
  description,
  className = '',
}: LoadingStateProps) {
  if (variant === 'page') {
    return (
      <div
        data-testid="loading-state"
        data-loading-variant="page"
        role="status"
        aria-label={label}
        className={`ol-delayed-reveal flex flex-col gap-4 px-4 py-6 ${className}`}
      >
        <div aria-hidden="true" className="flex flex-col gap-2">
          <div className="ol-skeleton h-3 w-20" />
          <div className="ol-skeleton h-9 w-44" />
        </div>
        {[0, 1, 2].map((card) => (
          <div key={card} aria-hidden="true" className="rounded-card border border-ink/[0.07] bg-surface p-4">
            <div className="ol-skeleton h-3 w-24" />
            <div className="ol-skeleton mt-3 h-6 w-3/4" />
            <div className="ol-skeleton mt-2 h-3 w-1/2" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      data-testid="loading-state"
      data-loading-variant={variant}
      role="status"
      aria-label={label}
      className={`rounded-card border border-ink/10 bg-surface p-5 ${variant === 'skeleton' ? 'ol-delayed-reveal' : ''} ${className}`}
    >
      {title && <p className="eyebrow text-muted">{title}</p>}
      {description && <p className="mt-1 text-xs text-muted-deep">{description}</p>}
      {variant === 'skeleton' ? (
        <div aria-hidden="true" className={`${title || description ? 'mt-3' : ''} flex flex-col gap-2`}>
          <div className="ol-skeleton h-3 w-24" />
          <div className="ol-skeleton h-8 w-full" />
          <div className="ol-skeleton h-3 w-2/3" />
        </div>
      ) : (
        <p className={`${title || description ? 'mt-3' : ''} text-sm text-muted-deep`}>{label}</p>
      )}
    </div>
  )
}
