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
