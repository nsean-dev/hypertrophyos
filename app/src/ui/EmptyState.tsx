import type { ReactNode } from 'react'

export interface EmptyStateProps {
  title: string
  description: ReactNode
  action?: ReactNode
  className?: string
}

/**
 * Shared empty-state pattern: name what is missing, explain why it is empty, and offer the one
 * next action that can fill it when one exists.
 */
export default function EmptyState({ title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div
      data-testid="empty-state"
      className={`rounded-card border border-dashed border-ink/10 bg-surface p-5 text-center ${className}`}
    >
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm leading-5 text-muted-deep">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
