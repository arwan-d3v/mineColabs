import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        palette: {
          ice: '#E3F2FD',
          sky: '#90CAF9',
          blue: '#2196F3',
          navy: '#0D47A1',
        },
        mc: {
          bg: 'var(--mc-bg)',
          surface: 'var(--mc-surface)',
          subtle: 'var(--mc-subtle)',
          hover: 'var(--mc-hover)',
          border: 'var(--mc-border)',
          'border-strong': 'var(--mc-border-strong)',
          text: 'var(--mc-text)',
          'text-secondary': 'var(--mc-text-secondary)',
          'text-muted': 'var(--mc-text-muted)',
          primary: 'var(--mc-primary)',
          'primary-hover': 'var(--mc-primary-hover)',
          deep: 'var(--mc-deep)',
          soft: 'var(--mc-soft)',
          mid: 'var(--mc-mid)',
        },
      },
    },
  },
  plugins: [],
};

export default config;
