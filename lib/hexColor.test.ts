import { describe, expect, it } from 'vitest'
import { HEX_COLOR, toPickerColor } from './hexColor'

describe('HEX_COLOR', () => {
	it('matches #rrggbb only', () => {
		expect(['#1a2b3c', '#1A2B3C'].every(value => HEX_COLOR.test(value))).toBe(true)
		expect(['#fff', '1a2b3c', '#1a2b3', 'red', ''].some(value => HEX_COLOR.test(value))).toBe(false)
	})
})

describe('toPickerColor', () => {
	it('passes a hex color in lowercase', () => {
		expect(toPickerColor('#1A2b3C')).toBe('#1a2b3c')
	})

	it('falls back to black for an empty or invalid value', () => {
		for (const value of [undefined, '', '#fff', '1a2b3c', '#1a2b3', 'red']) {
			expect(toPickerColor(value)).toBe('#000000')
		}
	})
})
