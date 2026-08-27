import { Button } from '../../ui'

interface WarmupVisibilityToggleProps {
  showWarmups: boolean
  onChange: (showWarmups: boolean) => void
}

export default function WarmupVisibilityToggle({
  showWarmups,
  onChange,
}: WarmupVisibilityToggleProps) {
  return (
    <Button
      variant="outline"
      size="xs"
      radius="md"
      type="button"
      aria-pressed={showWarmups}
      aria-label={showWarmups ? 'Hide warm-ups' : 'Show warm-ups'}
      onClick={() => onChange(!showWarmups)}
    >
      {showWarmups ? 'Hide warm-ups' : 'Show warm-ups'}
    </Button>
  )
}
