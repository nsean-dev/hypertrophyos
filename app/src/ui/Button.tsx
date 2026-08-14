import { forwardRef, type ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink',
  secondary: 'bg-surface-2 text-muted hover:text-ink',
  ghost: 'bg-transparent text-muted hover:text-ink',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
}

const sizeClasses: Record<ButtonSize, string> = {
  // Small keeps the compact desktop rhythm used by existing controls while owning the touch
  // target on coarse pointers. The global floor remains a safety net for legacy controls.
  sm: '[@media(pointer:coarse)]:min-h-11 px-3 py-2 ol-button-label',
  md: 'min-h-11 px-4 py-2 ol-button-label',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const classes = [
      'inline-flex items-center justify-center rounded-lg text-center transition-colors',
      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink',
      'focus-visible:shadow-[0_0_0_5px_#15110F]',
      'disabled:cursor-not-allowed disabled:opacity-50',
      sizeClasses[size],
      variantClasses[variant],
      className,
    ]
      .filter(Boolean)
      .join(' ')

    return <button {...props} ref={ref} type={type} className={classes} />
  },
)

Button.displayName = 'Button'

export { Button }
