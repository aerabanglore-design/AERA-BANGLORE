import next from 'eslint-config-next/core-web-vitals';

export default [
  ...next,
  { ignores: ['.next/**', 'node_modules/**', 'e2e/**', 'coverage/**'] },
  {
    rules: {
      // The ported screens are dense, compact JSX; keep the checks that catch real bugs as errors.
      'react/display-name': 'off',
      'react/no-unescaped-entities': 'off',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      '@next/next/no-html-link-for-pages': 'off',
      'import/no-anonymous-default-export': 'off',
    },
  },
];
