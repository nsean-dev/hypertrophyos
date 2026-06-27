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
        'muted-deep': '#8A7E76', // tertiary text / icons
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
