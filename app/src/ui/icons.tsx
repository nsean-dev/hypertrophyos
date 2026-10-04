import type { ReactNode } from 'react'

type IconProps = {
  className?: string
}

function IconBase({
  children,
  className = 'h-4 w-4',
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m5 12 4 4L19 6" />
    </IconBase>
  )
}

export function ChevronLeftIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m15 18-6-6 6-6" />
    </IconBase>
  )
}

export function ChevronRightIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m9 18 6-6-6-6" />
    </IconBase>
  )
}

export function ChevronUpIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m18 15-6-6-6 6" />
    </IconBase>
  )
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m6 9 6 6 6-6" />
    </IconBase>
  )
}

export function DumbbellIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="M6.5 7v10" />
      <path d="M3.5 9.5v5" />
      <path d="M17.5 7v10" />
      <path d="M20.5 9.5v5" />
      <path d="M6.5 12h11" />
    </IconBase>
  )
}

export function PlayIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="M8 5v14l11-7Z" />
    </IconBase>
  )
}

export function MedalIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="m8 3 4 5 4-5" />
      <path d="M12 8a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z" />
      <path d="m10.2 14.3 1.2 1.2 2.4-3" />
    </IconBase>
  )
}

export function TrashIcon({ className }: IconProps) {
  return (
    <IconBase className={className}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="m6 6 1 15h10l1-15" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </IconBase>
  )
}
