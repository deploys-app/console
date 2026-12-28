import js from '@eslint/js'
import svelte from 'eslint-plugin-svelte'
import globals from 'globals'
import tsParser from '@typescript-eslint/parser'
import tsPlugin from '@typescript-eslint/eslint-plugin'

export default [
	js.configs.recommended,
	...svelte.configs['flat/recommended'],
	{
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node
			}
		}
	},
	{
		ignores: ['build/', '.svelte-kit/', 'package/']
	},
	{
		// `bun fmt` owns formatting (see bunfig.toml); do not add layout rules it covers.
		rules: {
			'svelte/no-navigation-without-resolve': 'off',
			'no-var': 'warn',
			'object-shorthand': ['warn', 'properties'],

			'accessor-pairs': ['error', { setWithoutGet: true, enforceForClassMembers: true }],
			'array-callback-return': [
				'error',
				{
					allowImplicit: false,
					checkForEach: false
				}
			],
			camelcase: [
				'error',
				{
					allow: ['^UNSAFE_'],
					properties: 'never',
					ignoreGlobals: true,
					ignoreImports: true
				}
			],
			'constructor-super': 'error',
			curly: ['error', 'multi-line'],
			'default-case-last': 'error',
			'dot-notation': ['error', { allowKeywords: true }],
			eqeqeq: ['error', 'always', { null: 'ignore' }],
			'lines-between-class-members': ['error', 'always', { exceptAfterSingleLine: true }],
			'new-cap': ['error', { newIsCap: true, capIsNew: false, properties: true }],
			'no-array-constructor': 'error',
			'no-async-promise-executor': 'error',
			'no-caller': 'error',
			'no-case-declarations': 'error',
			'no-class-assign': 'error',
			'no-compare-neg-zero': 'error',
			'no-cond-assign': 'error',
			'no-const-assign': 'error',
			'no-constant-condition': ['error', { checkLoops: false }],
			'no-control-regex': 'error',
			'no-debugger': 'error',
			'no-delete-var': 'error',
			'no-dupe-args': 'error',
			'no-dupe-class-members': 'error',
			'no-dupe-keys': 'error',
			'no-duplicate-case': 'error',
			'no-useless-backreference': 'error',
			'no-empty': ['error', { allowEmptyCatch: true }],
			'no-empty-character-class': 'error',
			'no-empty-pattern': 'error',
			'no-eval': 'error',
			'no-ex-assign': 'error',
			'no-extend-native': 'error',
			'no-extra-bind': 'error',
			'no-extra-boolean-cast': 'error',
			'no-fallthrough': 'error',
			'no-func-assign': 'error',
			'no-global-assign': 'error',
			'no-implied-eval': 'error',
			'no-import-assign': 'error',
			'no-invalid-regexp': 'error',
			'no-irregular-whitespace': 'error',
			'no-iterator': 'error',
			'no-labels': ['error', { allowLoop: false, allowSwitch: false }],
			'no-lone-blocks': 'error',
			'no-loss-of-precision': 'error',
			'no-misleading-character-class': 'error',
			'no-prototype-builtins': 'error',
			'no-useless-catch': 'error',
			'no-multi-str': 'error',
			'no-new': 'error',
			'no-new-func': 'error',
			'no-new-object': 'error',
			'no-new-symbol': 'error',
			'no-new-wrappers': 'error',
			'no-obj-calls': 'error',
			'no-octal': 'error',
			'no-octal-escape': 'error',
			'no-proto': 'error',
			'no-redeclare': ['error', { builtinGlobals: false }],
			'no-regex-spaces': 'error',
			'no-self-assign': ['error', { props: true }],
			'no-self-compare': 'error',
			'no-shadow-restricted-names': 'error',
			'no-sparse-arrays': 'error',
			'no-template-curly-in-string': 'error',
			'no-this-before-super': 'error',
			'no-throw-literal': 'error',
			'no-undef': 'error',
			'no-undef-init': 'error',
			'no-unexpected-multiline': 'error',
			'no-unmodified-loop-condition': 'error',
			'no-unneeded-ternary': ['error', { defaultAssignment: false }],
			'no-unreachable': 'error',
			'no-unreachable-loop': 'error',
			'no-unsafe-finally': 'error',
			'no-unsafe-negation': 'error',
			'no-unused-vars': [
				'error',
				{
					args: 'none',
					caughtErrors: 'none',
					ignoreRestSiblings: true,
					vars: 'all'
				}
			],
			'no-use-before-define': ['error', { functions: false, classes: false, variables: false }],
			'no-useless-call': 'error',
			'no-useless-computed-key': 'error',
			'no-useless-constructor': 'error',
			'no-useless-escape': 'error',
			'no-useless-rename': 'error',
			'no-useless-return': 'error',
			'no-void': 'error',
			'no-with': 'error',
			'one-var': ['error', { initialized: 'never' }],
			'prefer-const': ['error', { destructuring: 'all' }],
			'prefer-promise-reject-errors': 'error',
			'prefer-regex-literals': ['error', { disallowRedundantWrapping: true }],
			'spaced-comment': [
				'error',
				'always',
				{
					line: { markers: ['*package', '!', '/', ',', '='] },
					block: {
						balanced: true,
						markers: ['*package', '!', ',', ':', '::', 'flow-include'],
						exceptions: ['*']
					}
				}
			],
			'symbol-description': 'error',
			'unicode-bom': ['error', 'never'],
			'use-isnan': [
				'error',
				{
					enforceForSwitchCase: true,
					enforceForIndexOf: true
				}
			],
			'valid-typeof': ['error', { requireStringLiterals: true }],
			yoda: ['error', 'never']
		}
	},
	{
		// TypeScript sources. Wire the TS parser and defer identifier/type-aware
		// checks to typescript-eslint; the core rules above still apply.
		files: ['**/*.ts'],
		languageOptions: {
			parser: tsParser
		},
		plugins: {
			'@typescript-eslint': tsPlugin
		},
		rules: {
			// core no-unused-vars can't see type-only references; defer to the
			// TS-aware version for .ts files.
			'no-unused-vars': 'off',
			'@typescript-eslint/no-unused-vars': [
				'error',
				{
					args: 'none',
					caughtErrors: 'none',
					ignoreRestSiblings: true,
					vars: 'all'
				}
			],
			// TypeScript resolves identifiers and types itself; core no-undef
			// gives false positives on type names and ambient globals.
			'no-undef': 'off'
		}
	},
	{
		// Parse <script lang="ts"> blocks in Svelte components with the TS parser.
		files: ['**/*.svelte'],
		languageOptions: {
			parserOptions: {
				parser: tsParser
			}
		},
		rules: {
			// svelte-check type-checks components; core no-undef otherwise flags
			// ambient type names (e.g. the global `Api` namespace) in lang="ts".
			'no-undef': 'off'
		}
	}
]
