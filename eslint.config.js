import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly', Buffer: 'readonly' } },
    rules: {
      // stdout carries the MCP protocol: a stray console.log corrupts it.
      'no-console': ['error', { allow: ['error'] }],
    },
  },
  { files: ['scripts/**'], rules: { 'no-console': 'off' } }
)
