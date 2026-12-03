import { describe, expect, it, vi } from 'vitest'
import attribute from './attribute'

// The Studio package cannot be loaded in node; the schema helpers only return their argument
vi.mock('sanity', () => ({
	defineArrayMember: (member: unknown) => member,
	defineField: (field: unknown) => field,
	defineType: (type: unknown) => type,
}))

// Runs the document rule that warns about removed values
const validateDocument = (fetch: () => Promise<unknown>) => {
	let check: any
	const rule = {
		custom: (fn: unknown) => {
			check = fn
			return rule
		},
		warning: () => rule,
	}
	;(attribute as any).validation(rule)

	const document = { _id: 'drafts.attribute-color', values: [{ _key: 'black' }] }
	return check(document, { getClient: () => ({ fetch }) })
}

describe('attribute removed values rule', () => {
	it('names the products that use a removed value', async () => {
		const result = await validateDocument(async () => [{
			_id: 'product-one',
			slug: 'one',
			attributes: [{ attribute: { _ref: 'attribute-color' }, values: ['red'] }],
		}])

		expect(result).toBe('Removed values are still used by products: one')
	})

	it('only reports that the check failed when the query throws', async () => {
		const result = await validateDocument(async () => {
			throw new Error('network')
		})

		expect(result).toBe('Could not check whether removed values are still used by products')
	})
})
