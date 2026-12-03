import { describe, expect, it } from 'vitest'
import { randomKey } from './randomKey'

describe('randomKey', () => {
	it('makes distinct 12 character hex keys', () => {
		const keys = Array.from({ length: 1000 }, () => randomKey())

		expect(keys.every(key => /^[0-9a-f]{12}$/.test(key))).toBe(true)
		expect(new Set(keys).size).toBe(keys.length)
	})
})
