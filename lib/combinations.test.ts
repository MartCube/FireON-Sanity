import { describe, expect, it } from 'vitest'
import { generateMissingVariants } from './combinations'
import type { VariantData } from './variantValidation'

const attribute = (ref: string, ...values: string[]) => ({ attribute: { _ref: ref }, values })

const option = (ref: string, valueKey: string) => ({ attribute: { _ref: ref }, valueKey })

const variant = (_key: string, ...options: NonNullable<VariantData['options']>) => ({
	_key,
	options,
})

const combination = (...pairs: [string, string][]) =>
	pairs.map(([attributeRef, valueKey]) => ({ attributeRef, valueKey }))

const color = attribute('color', 'black', 'red')
const size = attribute('size', 'm', 's')

describe('generateMissingVariants', () => {
	it('builds the cartesian product: first attribute outermost, values in the given order', () => {
		expect(generateMissingVariants([color, size], [])).toEqual([
			combination(['color', 'black'], ['size', 'm']),
			combination(['color', 'black'], ['size', 's']),
			combination(['color', 'red'], ['size', 'm']),
			combination(['color', 'red'], ['size', 's']),
		])
	})

	it('builds one option per variant for a single attribute', () => {
		expect(generateMissingVariants([color], [])).toEqual([
			combination(['color', 'black']),
			combination(['color', 'red']),
		])
	})

	it('skips existing combinations, whatever the option order inside the variant', () => {
		const existing = [
			variant('v1', option('color', 'black'), option('size', 's')),
			variant('v2', option('size', 'm'), option('color', 'red')),
		]

		expect(generateMissingVariants([color, size], existing)).toEqual([
			combination(['color', 'black'], ['size', 'm']),
			combination(['color', 'red'], ['size', 's']),
		])
	})

	it('returns nothing when every combination exists', () => {
		const existing = [
			variant('v1', option('color', 'black')),
			variant('v2', option('color', 'red')),
		]

		expect(generateMissingVariants([color], existing)).toEqual([])
	})

	it('does not modify its arguments', () => {
		const attributes = [color, size]
		const existing = [variant('v1', option('size', 's'), option('color', 'black'))]
		const snapshot = structuredClone({ attributes, existing })

		generateMissingVariants(attributes, existing)

		expect({ attributes, existing }).toEqual(snapshot)
	})

	it('returns nothing when there are no attributes', () => {
		expect(generateMissingVariants([], [])).toEqual([])
	})

	it('returns nothing when an attribute has no reference', () => {
		expect(generateMissingVariants([color, { values: ['m'] }], [])).toEqual([])
		expect(generateMissingVariants([color, { attribute: {}, values: ['m'] }], [])).toEqual([])
	})

	it('returns nothing when an attribute has no selected values', () => {
		expect(generateMissingVariants([color, attribute('size')], [])).toEqual([])
		expect(generateMissingVariants([color, { attribute: { _ref: 'size' } }], [])).toEqual([])
	})

	it('ignores repeated value keys', () => {
		expect(generateMissingVariants([attribute('color', 'black', 'red', 'black')], [])).toEqual([
			combination(['color', 'black']),
			combination(['color', 'red']),
		])
	})

	it('merges the values of a repeated attribute into one option', () => {
		const attributes = [
			attribute('color', 'black'),
			attribute('size', 'm'),
			attribute('color', 'black', 'red'),
		]

		expect(generateMissingVariants(attributes, [])).toEqual([
			combination(['color', 'black'], ['size', 'm']),
			combination(['color', 'red'], ['size', 'm']),
		])
	})

	it('does not count variants with fewer, more or unfilled options as covering', () => {
		const existing = [
			variant('fewer', option('color', 'black')),
			variant('more', option('color', 'black'), option('size', 'm'), option('engraving', 'logo')),
			variant('unfilled', option('color', 'black'), { attribute: { _ref: 'size' } }),
			{ _key: 'empty' },
		]

		expect(generateMissingVariants([attribute('color', 'black'), size], existing)).toEqual([
			combination(['color', 'black'], ['size', 'm']),
			combination(['color', 'black'], ['size', 's']),
		])
	})
})
