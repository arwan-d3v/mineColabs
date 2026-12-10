import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-ibm-plex-sans)', 'IBM Plex Sans', 'system-ui', 'sans-serif'],
        mono: ['var(--font-ibm-plex-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        ctrl: '6px',
        card: '10px',
        panel: '14px',
        overlay: '16px',
      },
      colors: {
        mc: {
          bg: 'var(--mc-bg)',
          surface: 'var(--mc-surface)',
          secondary: 'var(--mc-surface-secondary)',
          hover: 'var(--mc-hover)',
          border: 'var(--mc-border)',
          'border-strong': 'var(--mc-border-strong)',
          text: 'var(--mc-text-primary)',
          'text-secondary': 'var(--mc-text-secondary)',
          'text-muted': 'var(--mc-text-muted)',
          accent: 'var(--mc-accent)',
          'accent-hover': 'var(--mc-accent-hover)',
          'accent-soft': 'var(--mc-accent-soft)',
          'accent-fg': 'var(--mc-accent-fg)',
        },
        status: {
          success: 'var(--mc-success)',
          'success-bg': 'var(--mc-success-bg)',
          'success-border': 'var(--mc-success-border)',
          warning: 'var(--mc-warning)',
          'warning-bg': 'var(--mc-warning-bg)',
          'warning-border': 'var(--mc-warning-border)',
          critical: 'var(--mc-critical)',
          'critical-bg': 'var(--mc-critical-bg)',
          'critical-border': 'var(--mc-critical-border)',
          info: 'var(--mc-info)',
          'info-bg': 'var(--mc-info-bg)',
          'info-border': 'var(--mc-info-border)',
          neutral: 'var(--mc-neutral)',
          'neutral-bg': 'var(--mc-neutral-bg)',
          'neutral-border': 'var(--mc-neutral-border)',
        },
      },
    },
  },
  plugins: [],
};

export default config;
