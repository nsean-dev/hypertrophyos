import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import { buttonClassName, type ButtonStyleProps } from './buttonStyle'
export type { ButtonAlign, ButtonRadius, ButtonSize, ButtonVariant } from './buttonStyle'

export interface ButtonProps extends ButtonStyleProps, ButtonHTMLAttributes<HTMLButtonElement> {}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, radius, align, type = 'button', ...props }, ref) => (
    <button
      {...props}
      ref={ref}
      type={type}
      className={buttonClassName({ className, variant, size, radius, align })}
    />
  ),
)

Button.displayName = 'Button'

export type LinkButtonProps = ButtonStyleProps & LinkProps

/** A `Button`-styled internal navigation link. Use this instead of hand-styling a `Link`/`NavLink`. */
const LinkButton = forwardRef<HTMLAnchorElement, LinkButtonProps>(
  ({ className, variant, size, radius, align, ...props }, ref) => (
    <Link {...props} ref={ref} className={buttonClassName({ className, variant, size, radius, align })} />
  ),
)

LinkButton.displayName = 'LinkButton'

export type AnchorButtonProps = ButtonStyleProps & AnchorHTMLAttributes<HTMLAnchorElement>

/** A `Button`-styled plain anchor, for in-page (`#id`) jumps rather than router navigation. */
const AnchorButton = forwardRef<HTMLAnchorElement, AnchorButtonProps>(
  ({ className, variant, size, radius, align, ...props }, ref) => (
    <a {...props} ref={ref} className={buttonClassName({ className, variant, size, radius, align })} />
  ),
)

AnchorButton.displayName = 'AnchorButton'

export { Button, LinkButton, AnchorButton }
