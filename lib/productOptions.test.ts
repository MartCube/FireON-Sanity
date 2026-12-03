import { describe, expect, it } from 'vitest'
import {
	buildVariants,
	findUnusedOptions,
	groupAttributes,
	planOptionChange,
	toggleSelectedValue,
} from './productOptions'

const order = ['black', 'red', 'olive', 'sand']

describe('toggleSelectedValue', () => {
	it('inserts a checked key before the first selected key that comes later', () => {
		expect(toggleSelectedValue(['black', 'olive'], 'red', true, order))
			.toEqual(['black', 'red', 'olive'])
	})

	it('follows the attribute order for a new product', () => {
		let selected: string[] = []
		for (const key of ['olive', 'black', 'sand', 'red']) {
			selected = toggleSelectedValue(selected, key, true, order)
		}
		expect(selected).toEqual(order)
	})

	it('never reshuffles the existing keys', () => {
		expect(toggleSelectedValue(['sand', 'black'], 'olive', true, order))
			.toEqual(['olive', 'sand', 'black'])
		expect(toggleSelectedValue(['olive', 'black'], 'sand', true, order))
			.toEqual(['olive', 'black', 'sand'])
	})

	it('keeps unknown keys and does not treat them as later ones', () => {
		expect(toggleSelectedValue(['gone', 'olive'], 'red', true, order))
			.toEqual(['gone', 'red', 'olive'])
		expect(toggleSelectedValue(['gone'], 'red', true, order)).toEqual(['gone', 'red'])
	})

	it('appends a key that is not in the attribute', () => {
		expect(toggleSelectedValue(['black'], 'gone', true, order)).toEqual(['black', 'gone'])
	})

	it('does not add a selected key twice', () => {
		expect(toggleSelectedValue(['red', 'black'], 'black', true, order)).toEqual(['red', 'black'])
	})

	it('removes an unchecked key only', () => {
		expect(toggleSelectedValue(['sand', 'gone', 'black'], 'gone', false, order))
			.toEqual(['sand', 'black'])
		expect(toggleSelectedValue(['black'], 'black', false, order)).toEqual([])
	})
})

const productAttribute = (ref: string, ...values: string[]) => ({ attribute: { _ref: ref }, values })

describe('groupAttributes', () => {
	it('keeps the product order and merges a repeated attribute', () => {
		const attributes = [
			productAttribute('color', 'black'),
			{ values: ['x'] },
			productAttribute('size', 'm'),
			productAttribute('color', 'black', 'red'),
		]

		expect(groupAttributes(attributes)).toEqual([
			{ ref: 'color', valueKeys: ['black', 'red'] },
			{ ref: 'size', valueKeys: ['m'] },
		])
	})
})

const option = (_key: string, ref: string, valueKey: string) => ({
	_type: 'variantOption',
	_key,
	attribute: { _type: 'reference', _ref: ref },
	valueKey,
})

const refs = ['color', 'size', 'engraving']
const createKey = () => 'new'

describe('planOptionChange', () => {
	it('replaces the value of the existing option and keeps its key', () => {
		const options = [option('1', 'color', 'black'), option('2', 'size', 'm')]

		expect(planOptionChange(options, refs, 'color', 'red', createKey))
			.toEqual({ type: 'replace', item: option('1', 'color', 'red') })
	})

	it('writes a strong reference even if the existing one is weak', () => {
		const options = [{
			_key: '1',
			attribute: { _ref: 'color', _weak: true, _strengthenOnPublish: { type: 'attribute' } },
			valueKey: 'black',
		}]

		expect(planOptionChange(options, refs, 'color', 'red', createKey))
			.toStrictEqual({ type: 'replace', item: option('1', 'color', 'red') })
	})

	it('inserts a new option before the first option of a later product attribute', () => {
		const options = [option('1', 'engraving', 'logo')]

		expect(planOptionChange(options, refs, 'size', 'm', createKey)).toEqual({
			type: 'insert',
			position: 'before',
			reference: { _key: '1' },
			item: option('new', 'size', 'm'),
		})
	})

	it('appends otherwise', () => {
		const append = { type: 'insert', position: 'after', reference: -1 }

		expect(planOptionChange([], refs, 'color', 'black', createKey))
			.toEqual({ ...append, item: option('new', 'color', 'black') })
		expect(planOptionChange([option('1', 'gone', 'x')], refs, 'size', 'm', createKey))
			.toEqual({ ...append, item: option('new', 'size', 'm') })
	})

	it('removes the option when the value is cleared', () => {
		const options = [option('1', 'color', 'black')]

		expect(planOptionChange(options, refs, 'color', '', createKey))
			.toEqual({ type: 'remove', key: '1' })
	})

	it('changes nothing when there is nothing to change', () => {
		expect(planOptionChange([option('1', 'color', 'black')], refs, 'color', 'black', createKey))
			.toBeNull()
		expect(planOptionChange([], refs, 'color', '', createKey)).toBeNull()
	})
})

describe('findUnusedOptions', () => {
	it('returns options of other attributes, repeated and empty ones', () => {
		const options = [
			option('1', 'color', 'black'),
			option('2', 'gone', 'x'),
			option('3', 'color', 'red'),
			{ _key: '4' },
		]

		expect(findUnusedOptions(options, refs).map(item => item._key)).toEqual(['2', '3', '4'])
	})

	it('does not report an option because of its value', () => {
		expect(findUnusedOptions([option('1', 'color', 'gone')], refs)).toEqual([])
	})
})

describe('buildVariants', () => {
	it('builds variants without a price, out of stock, with strong references and unique keys', () => {
		let next = 0
		const variants = buildVariants(
			[
				[{ attributeRef: 'color', valueKey: 'black' }, { attributeRef: 'size', valueKey: 'm' }],
				[{ attributeRef: 'color', valueKey: 'red' }, { attributeRef: 'size', valueKey: 'm' }],
			],
			() => `k${++next}`
		)

		expect(variants).toStrictEqual([
			{
				_type: 'variant',
				_key: 'k1',
				options: [option('k2', 'color', 'black'), option('k3', 'size', 'm')],
				inStock: false,
			},
			{
				_type: 'variant',
				_key: 'k4',
				options: [option('k5', 'color', 'red'), option('k6', 'size', 'm')],
				inStock: false,
			},
		])
	})
})
