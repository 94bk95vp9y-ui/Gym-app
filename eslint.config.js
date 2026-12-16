// ESLint nur als Netz gegen echte Fehler (undefinierte Namen, Tippfehler,
// toter Code) – kein Stil-Regelwerk. Der Code nutzt ES-Module im Browser.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['js/vendor/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      // Geschützte Leerzeichen (U+00A0) in Texten sind gewollt („5 Min“)
      'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true }],
    },
  },
  {
    files: ['service-worker.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ['scripts/**', 'tests/**', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
];
