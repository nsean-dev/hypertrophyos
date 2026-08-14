interface WarmupVisibilityToggleProps {
  showWarmups: boolean
  onChange: (showWarmups: boolean) => void
}

export default function WarmupVisibilityToggle({
  showWarmups,
  onChange,
}: WarmupVisibilityToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={showWarmups}
      aria-label={showWarmups ? 'Hide warm-ups' : 'Show warm-ups'}
      onClick={() => onChange(!showWarmups)}
      className="rounded-md border border-ink/10 px-2 py-1 ol-secondary font-medium text-muted-deep hover:text-ink"
    >
      {showWarmups ? 'Hide warm-ups' : 'Show warm-ups'}
    </button>
  )
}
