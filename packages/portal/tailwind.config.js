/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Monokai-inspired dark theme
        'tempo': {
          'bg': '#1e1f1c',
          'surface': '#272822',
          'surface-2': '#3e3d32',
          'border': '#49483e',
          'text': '#f8f8f2',
          'text-dim': '#75715e',
          'accent': '#a6e22e',   // Green - success, ready
          'warning': '#fd971f', // Orange - warnings
          'error': '#f92672',   // Pink/red - errors
          'info': '#66d9ef',    // Cyan - info
          'purple': '#ae81ff',  // Purple - idle
        }
      },
      fontFamily: {
        'mono': ['JetBrains Mono', 'Fira Code', 'Monaco', 'Consolas', 'monospace'],
        'sans': ['IBM Plex Sans', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
