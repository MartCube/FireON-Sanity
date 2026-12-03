import { describe, expect, it } from 'vitest'
import {
	attributeQueryIds,
	findUnpublishedValues,
	indexAttributes,
	isPublishedValue,
	valueLabel,
} from './attributeData'

const value = (_key: string, ua: string) => ({ _key, label: { ua } })

describe('attributeQueryIds', () => {
	it('asks for the published and the draft document of every attribute', () => {
		expect(attributeQueryIds(['a', 'b'])).toEqual(['a', 'drafts.a', 'b', 'drafts.b'])
	})
})

describe('indexAttributes', () => {
	it('prefers the draft over the published document, whatever the order', () => {
		const published = { _id: 'color', title: 'Color', values: [value('black', 'Black')] }
		const draft = { _id: 'drafts.color', title: 'Colour', values: [value('red', 'Red')] }

		for (const docs of [[published, draft], [draft, published]]) {
			expect(indexAttributes(docs)).toEqual({
				color: {
					title: 'Colour',
					values: [value('red', 'Red')],
					isPublished: true,
					publishedValueKeys: ['black'],
				},
			})
		}
	})

	it('marks an attribute that exists only as a draft as not published', () => {
		expect(indexAttributes([{ _id: 'drafts.size', title: 'Size', values: null }])).toEqual({
			size: { title: 'Size', values: [], isPublished: false, publishedValueKeys: [] },
		})
	})

	it('takes the published value keys from the published document without a draft too', () => {
		const published = { _id: 'color', values: [value('black', 'Black')] }

		expect(indexAttributes([published]).color.publishedValueKeys).toEqual(['black'])
		expect(indexAttributes([{ _id: 'color', values: null }]).color.publishedValueKeys).toEqual([])
	})

	it('has no entry for an attribute without documents', () => {
		expect(indexAttributes([])).toEqual({})
	})
})

describe('valueLabel', () => {
	it('uses the ua label, then the slug', () => {
		expect(valueLabel({ _key: 'k', slug: 'black', label: { ua: 'Чорний' } })).toBe('Чорний')
		expect(valueLabel({ _key: 'k', slug: 'black' })).toBe('black')
		expect(valueLabel({ _key: 'k' })).toBeUndefined()
		expect(valueLabel(undefined)).toBeUndefined()
	})
})

// `sand` is only in the draft, `red` is removed in the draft but still published
const attributes = indexAttributes([
	{ _id: 'color', title: 'Color', values: [value('black', 'Black'), value('red', 'Red')] },
	{ _id: 'drafts.color', title: 'Color', values: [value('black', 'Black'), value('sand', 'Sand')] },
])

describe('isPublishedValue', () => {
	it('accepts a value that is published and still in the attribute', () => {
		expect(isPublishedValue(attributes.color, 'black')).toBe(true)
	})

	it('rejects draft only, removed and unknown values', () => {
		expect(isPublishedValue(attributes.color, 'sand')).toBe(false)
		expect(isPublishedValue(attributes.color, 'red')).toBe(false)
		expect(isPublishedValue(attributes.color, 'gone')).toBe(false)
		expect(isPublishedValue(undefined, 'black')).toBe(false)
	})

	it('rejects every value of an attribute that is only a draft', () => {
		const draft = indexAttributes([{ _id: 'drafts.size', values: [value('m', 'M')] }])

		expect(isPublishedValue(draft.size, 'm')).toBe(false)
	})
})

describe('findUnpublishedValues', () => {
	it('names the selected values that cannot be used, by label where known', () => {
		const selection = [{ ref: 'color', valueKeys: ['black', 'sand', 'gone'] }]

		expect(findUnpublishedValues(selection, attributes))
			.toEqual(['Color: Sand', 'Color: gone'])
	})

	it('returns nothing when every selected value is published', () => {
		expect(findUnpublishedValues([{ ref: 'color', valueKeys: ['black'] }], attributes)).toEqual([])
	})

	it('leaves an attribute that could not be read to the attribute check', () => {
		expect(findUnpublishedValues([{ ref: 'size', valueKeys: ['m'] }], attributes)).toEqual([])
	})
})
