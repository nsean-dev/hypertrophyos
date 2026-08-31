import { forwardRef, type ButtonHTMLAttributes } from 'react'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'outline'
  | 'subtle'
  | 'selected'
  | 'tertiary'
export type ButtonSize = 'none' | 'xs' | 'sm' | 'md'
export type ButtonRadius = 'md' | 'lg' | 'card' | 'full'
export type ButtonAlign = 'center' | 'left'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /**
   * Corner radius. Separate from `variant` because the two vary independently in this app: the
   * same accent-filled action appears as `rounded-lg` in forms and `rounded-card` inside cards.
   * Folding radius into the variant would have required a variant per combination.
   */
  radius?: ButtonRadius
  /** Text alignment for compound action rows that place a card's content inside the button. */
  align?: ButtonAlign
}

/*
 * Variants are derived from what the codebase actually uses, not invented. A scan of all 222 raw
 * `<button>` elements grouped by style signature produced:
 *
 *     38  bg-accent + text-accent-ink                     -> primary
 *     29  text-muted hover:text-ink (no background)       -> ghost
 *     24  bg-base-deep + text-muted                       -> subtle
 *     24  bg-surface-2 + text-muted hover:text-ink        -> secondary
 *     22  border border-ink/10 + text-muted               -> outline
 *      6  bg-accent/15 + text-accent + ring-accent/40     -> selected
 *
 * `selected` is the "on" state of a filter/equipment chip, distinct from `primary`: it is a tint
 * with a ring rather than a filled action, and it reads as state rather than as the main action.
 */
const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink',
  secondary: 'bg-surface-2 text-muted hover:text-ink',
  ghost: 'bg-transparent text-muted hover:text-ink',
  danger: 'bg-danger text-danger-ink hover:bg-danger/90',
  outline: 'border border-ink/10 bg-transparent text-muted hover:text-ink',
  subtle: 'bg-base-deep text-muted hover:text-ink',
  selected: 'bg-accent/15 text-accent ring-1 ring-accent/40',
  /*
   * `tertiary` is not a duplicate of `ghost`. The palette assigns `muted` to secondary text and
   * `muted-deep` to tertiary text/icons, and ~18 text-only controls use the tertiary tone. Folding
   * them into `ghost` would flatten a distinction the token set makes deliberately.
   */
  tertiary: 'bg-transparent text-muted-deep hover:text-ink',
}

const sizeClasses: Record<ButtonSize, string> = {
  /*
   * `none` adds no padding and no type scale, for text-only controls that sit inline in a sentence
   * or a dense row and own their own rhythm. Every other size bundles padding with a type step,
   * which such controls must not inherit. The 44px touch floor is not lost: `index.css` applies
   * `min-height: 44px` to every `button` under `pointer: coarse`, independent of this scale.
   */
  none: '',
  /*
   * `xs` exists for genuinely dense layouts - chip rows and the 7-across weekday grid, which do not
   * fit `sm`'s px-3 at 375px. It is a real size rather than a per-call-site padding override
   * because this project has no tailwind-merge: two conflicting Tailwind utilities are resolved by
   * their order in the generated stylesheet, not by the order they appear in the class attribute,
   * so `className="px-2"` would silently lose to the size's `px-3` some of the time.
   */
  xs: '[@media(pointer:coarse)]:min-h-11 px-2 py-1 ol-secondary font-medium',
  // Small keeps the compact desktop rhythm used by existing controls while owning the touch
  // target on coarse pointers. The global floor remains a safety net for legacy controls.
  sm: '[@media(pointer:coarse)]:min-h-11 px-3 py-2 ol-button-label',
  md: 'min-h-11 px-4 py-2 ol-button-label',
}

const radiusClasses: Record<ButtonRadius, string> = {
  md: 'rounded-md',
  lg: 'rounded-lg',
  card: 'rounded-card',
  full: 'rounded-full',
}

const alignClasses: Record<ButtonAlign, string> = {
  center: 'text-center',
  left: 'text-left',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      radius = 'lg',
      align = 'center',
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const classes = [
      'inline-flex items-center justify-center transition-colors',
      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink',
      'focus-visible:shadow-[0_0_0_5px_#15110F]',
      'disabled:cursor-not-allowed disabled:opacity-50',
      radiusClasses[radius],
      sizeClasses[size],
      variantClasses[variant],
      alignClasses[align],
      className,
    ]
      .filter(Boolean)
      .join(' ')

    return <button {...props} ref={ref} type={type} className={classes} />
  },
)

Button.displayName = 'Button'

export { Button }
