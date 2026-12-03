import { describe, expect, it } from 'vitest'
import { findDuplicateVariants } from './variantValidation'

const option = (ref: string, valueKey: string) => ({ attribute: { _ref: ref }, valueKey })

describe('findDuplicateVariants', () => {
	it('reports later variants with the same combination, whatever the option order', () => {
		const variants = [
			{ _key: 'v1', options: [option('color', 'black'), option('size', 'm')] },
			{ _key: 'v2', options: [option('size', 'm'), option('color', 'black')] },
			{ _key: 'v3', options: [option('color', 'red'), option('size', 'm')] },
		]

		expect(findDuplicateVariants(variants)).toEqual(['v2'])
	})

	it('reports option-less variants as duplicates (product without attributes)', () => {
		expect(findDuplicateVariants([{ _key: 'v1' }, { _key: 'v2', options: [] }])).toEqual(['v2'])
	})

	it('does not report variants whose options have no value yet', () => {
		const options = [option('color', 'black'), { attribute: { _ref: 'size' } }]
		const variants = [{ _key: 'v1', options }, { _key: 'v2', options }]

		expect(findDuplicateVariants(variants)).toEqual([])
	})

	it('does not report variants whose options have no attribute reference yet', () => {
		const variants = [
			{ _key: 'v1', options: [{ valueKey: 'black' }] },
			{ _key: 'v2', options: [{ valueKey: 'black' }] },
			{ _key: 'v3', options: [{}] },
			{ _key: 'v4', options: [{}] },
		]

		expect(findDuplicateVariants(variants)).toEqual([])
	})
})
