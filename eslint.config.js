import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/** Phase 11: one ESLint configuration for backend, frontend and gateway agent. */
const unused = ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }];

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/uploads/**', 'gateway-agent/data/**', 'frontend/e2e/screenshots/**', '**/*.min.js'] },
  js.configs.recommended,
  {
    files: ['backend/**/*.js', 'gateway-agent/**/*.js', 'tools/**/*.mjs', 'eslint.config.js', 'frontend/vite.config.js', 'frontend/e2e/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-unused-vars': unused, 'no-console': 'off', 'no-control-regex': 'off' /* sanitizers deliberately match control characters */, eqeqeq: ['error', 'smart'], 'no-var': 'error', 'prefer-const': 'error' },
  },
  {
    // In-page scripts of the e2e test run in the browser.
    files: ['frontend/e2e/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['frontend/src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser } },
    settings: { react: { version: '19' } },
    rules: {
      'no-unused-vars': unused,
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/jsx-no-target-blank': 'error',
      'react/no-danger': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['frontend/src/**/*.test.js', 'frontend/src/**/*.test.jsx'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['frontend/public/push-sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  {
    // MongoDB shell (mongosh) init scripts
    files: ['deploy/mongo-init/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { db: 'readonly', print: 'readonly', process: 'readonly' } },
  },
  {
    files: ['gateway-agent/src/preview.js'],
    languageOptions: { globals: { ...globals.node } },
  },
];
