import { describe, expect, it } from 'vitest'
import { formatVariantTitle, prepareVariantPreview, variantPreviewSelect } from './variantPreview'

describe('formatVariantTitle', () => {
	it('joins labels, price and stock mark', () => {
		expect(formatVariantTitle({ labels: ['Black', 'M', 'Logo'], price: 2500, inStock: true }))
			.toBe('Black / M / Logo — 2500 грн — ✓')
	})

	it('marks a variant that is not in stock', () => {
		expect(formatVariantTitle({ labels: ['Black'], price: 2500, inStock: false }))
			.toBe('Black — 2500 грн — ✗')
		expect(formatVariantTitle({ labels: ['Black'], price: 2500 })).toBe('Black — 2500 грн — ✗')
	})

	it('says what is missing', () => {
		expect(formatVariantTitle({ labels: [] })).toBe('No options — no price — ✗')
	})
})

describe('variantPreviewSelect', () => {
	it('resolves the values of five options through their attribute reference', () => {
		const select = variantPreviewSelect()

		expect(select).toMatchObject({
			price: 'price',
			inStock: 'inStock',
			// a bare array index is not resolved by the preview of 3.2.4
			media: 'gallery.0.asset',
			valueKey0: 'options.0.valueKey',
			values0: 'options.0.attribute.values',
			valueKey4: 'options.4.valueKey',
			values4: 'options.4.attribute.values',
			extraValueKey: 'options.5.valueKey',
		})
		expect(select).not.toHaveProperty('values5')
	})
})

const values = (...pairs: [string, string][]) =>
	pairs.map(([_key, ua]) => ({ _key, label: { ua } }))

describe('prepareVariantPreview', () => {
	it('resolves labels in the order of the variant options', () => {
		const media = { _type: 'image' }

		expect(prepareVariantPreview({
			valueKey0: 'm',
			values0: values(['s', 'S'], ['m', 'M']),
			valueKey1: 'black',
			values1: values(['black', 'Black']),
			price: 2500,
			inStock: true,
			media,
		})).toEqual({ title: 'M / Black — 2500 грн — ✓', media })
	})

	it('shows a question mark for a value that cannot be resolved', () => {
		expect(prepareVariantPreview({
			valueKey0: 'gone',
			values0: values(['black', 'Black']),
			// the attribute is not published, so nothing could be read
			valueKey1: 'm',
			// the value is not chosen yet
			values2: values(['logo', 'Logo']),
		}).title).toBe('? / ? / ? — no price — ✗')
	})

	it('shows that there are more options than it resolves', () => {
		expect(prepareVariantPreview({
			valueKey0: 'a',
			values0: values(['a', 'A']),
			extraValueKey: 'f',
		}).title).toBe('A / … — no price — ✗')
	})
})
