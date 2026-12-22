/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        relata: {
          navy: '#0a1128',
          red: '#dc2626',
          'red-light': '#ef4444',
          'red-dark': '#b91c1c',
          eyebrow: '#f87171',
          blue: '#2563eb',
          white: '#ffffff',
          text: {
            primary: '#111827',
            body: '#374151',
            secondary: '#6b7280',
          },
          border: {
            subtle: '#e5e7eb',
            default: '#d1d5db',
          },
          surface: {
            canvas: '#f8fafc',
            panel: '#f9fafb',
            hover: '#f1f5f9',
            card: '#ffffff',
          },
          dark: {
            canvas: '#0b1a33',
            grid: '#3b5478',
          },
        },
        callout: {
          info: {
            border: '#2563eb',
            bg: '#eff6ff',
            text: '#1e40af',
          },
          tip: {
            border: '#16a34a',
            bg: '#f0fdf4',
            text: '#166534',
          },
          warning: {
            border: '#d97706',
            bg: '#fffbeb',
            text: '#92400e',
          },
          danger: {
            border: '#dc2626',
            bg: '#fef2f2',
            text: '#991b1b',
          },
        },
        canvas: {
          bg: 'var(--canvas-bg)',
          grid: 'var(--canvas-grid)',
          border: 'var(--canvas-border)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
