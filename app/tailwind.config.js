/** @type {import('tailwindcss').Config} */
// HypertrophyOS design system — warm-dark theme, Fraunces serif display, blue/green/orange
// accents. Semantic tokens so the palette lives in one place.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#1A1614', // app background
        'base-deep': '#15110F', // deepest wells (inputs, behind cards)
        surface: '#231F1C', // cards / list rows
        'surface-2': '#2C2623', // raised surfaces (pills, hover)
        raised: '#3A322E', // borders / dividers on dark
        ink: '#F2EDE8', // primary text
        muted: '#B8ADA4', // secondary text
        'muted-deep': '#A2968E', // tertiary text / icons
        accent: '#86B0FF', // blue — primary actions, active, in-progress
        'accent-ink': '#0F1830', // text on accent fills
        success: '#5BD58A', // green — goal met / positive
        brand: '#E85D00', // orange — logo, focus / intensity accents
        focus: '#2F3037', // blue-tinted surface for the focus card
        /*
         * Destructive / error. This family was the one gap in the token set: the danger button was
         * `bg-rose-600 text-white`, error text was `text-rose-400` in some places and `text-rose-300`
         * in others, and the discard-workout dialog used `bg-rose-50/40` - a near-WHITE pink from
         * the light end of Tailwind's default ramp - which composited to rgb(118,110,109) over the
         * dark base and left its body text at 1.74:1 contrast. Those are stock Tailwind values, not
         * this palette: `rose-600` is far more saturated than the deliberately soft `accent` and
         * `success`, and `text-white` is harsher than `ink`. Tuned to the same lightness family as
         * the other accents so a destructive control reads as urgent without being the loudest
         * thing on the screen.
         */
        danger: '#FF8F8B', // soft red — destructive actions, error text
        'danger-ink': '#3A1113', // text on a danger fill
        'danger-surface': '#2A1A19', // red-tinted well, the danger counterpart of `focus`
        /*
         * The middle of the status scale. Six widgets rendered a traffic light with raw Tailwind
         * (`emerald-500` / `amber-500` / `rose-500`) even though `success` was already defined here,
         * so the app showed two different greens for "good": the soft mint of this palette and
         * emerald-500's harder, more saturated green. With `danger` above and `warning` here the
         * whole scale resolves to tokens.
         */
        warning: '#F5C26B', // soft amber — partial progress, needs attention
      },
      fontFamily: {
        display: ['Fraunces', 'ui-serif', 'Georgia', 'serif'],
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // Role-keyed type tokens. Components consume these through the ol-* classes in index.css;
      // keeping the values here makes the scale inspectable without coupling call sites to px.
      fontSize: {
        // 34px matches the iOS Large Title convention and design/HypertrophyOS.html, whose
        // phone-frame screen title measures 34px / -0.68px tracking. Line box widened to 40px so
        // descenders are not clipped at the larger size.
        'screen-title': ['2.125rem', { lineHeight: '2.5rem' }],
        'card-title': ['1.25rem', { lineHeight: '1.75rem' }],
        'row-label': ['0.875rem', { lineHeight: '1.25rem' }],
        secondary: ['0.75rem', { lineHeight: '1.25rem' }],
        eyebrow: ['0.6875rem', { lineHeight: '1rem' }],
        'numeric-readout': ['2rem', { lineHeight: '2.5rem' }],
        'button-label': ['0.875rem', { lineHeight: '1.25rem' }],
      },
      borderRadius: {
        card: '15px',
      },
      letterSpacing: {
        label: '0.08em',
      },
    },
  },
  plugins: [],
}
