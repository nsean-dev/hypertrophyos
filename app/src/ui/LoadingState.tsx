import type { ReactNode } from 'react'

export type LoadingStateVariant = 'message' | 'skeleton'

export interface LoadingStateProps {
  label: string
  variant?: LoadingStateVariant
  title?: string
  description?: ReactNode
  className?: string
}

/**
 * Shared loading pattern. Use a skeleton when the content shape is predictable; use the message
 * variant for route-level or otherwise unpredictable work.
 */
export default function LoadingState({
  label,
  variant = 'message',
  title,
  description,
  className = '',
}: LoadingStateProps) {
  return (
    <div
      data-testid="loading-state"
      data-loading-variant={variant}
      role="status"
      aria-label={label}
      className={`rounded-card border border-ink/10 bg-surface p-5 ${className}`}
    >
      {title && <p className="eyebrow text-muted">{title}</p>}
      {description && <p className="mt-1 text-xs text-muted-deep">{description}</p>}
      {variant === 'skeleton' ? (
        <div aria-hidden="true" className="mt-3 animate-pulse space-y-2">
          <div className="h-3 w-24 rounded bg-ink/10" />
          <div className="h-8 w-full rounded bg-ink/10" />
          <div className="h-3 w-2/3 rounded bg-ink/10" />
        </div>
      ) : (
        <p className={`${title || description ? 'mt-3' : ''} text-sm text-muted-deep`}>{label}</p>
      )}
    </div>
  )
}
