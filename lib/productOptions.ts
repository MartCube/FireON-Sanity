import type { CombinationOption } from './combinations'
import type { ProductAttributeData } from './variantValidation'

export interface VariantOption {
	_type?: string
	_key: string
	attribute?: { _type?: string, _ref?: string, _weak?: boolean, _strengthenOnPublish?: unknown }
	valueKey?: string
}

export type OptionChange =
	| { type: 'remove', key: string }
	| { type: 'replace', item: VariantOption }
	| { type: 'insert', position: 'before' | 'after', reference: { _key: string } | -1, item: VariantOption }

/**
 * Selection after a value is checked or unchecked. The order of the selected keys is the order
 * on the shop, so it is never reshuffled: a new key goes before the first selected key that
 * comes later in the attribute, or to the end.
 */
export const toggleSelectedValue = (
	selected: string[],
	key: string,
	checked: boolean,
	attributeOrder: string[]
) => {
	if (!checked) return selected.filter(item => item !== key)
	if (selected.includes(key)) return selected

	const rank = attributeOrder.indexOf(key)
	const found = rank < 0 ? -1 : selected.findIndex(item => attributeOrder.indexOf(item) > rank)
	const index = found < 0 ? selected.length : found
	return [...selected.slice(0, index), key, ...selected.slice(index)]
}

/** Attributes of a product in their order, each once, with the selected value keys */
export const groupAttributes = (attributes: ProductAttributeData[]) => {
	const groups = new Map<string, string[]>()
	for (const { attribute, values = [] } of attributes) {
		const ref = attribute?._ref
		if (!ref) continue
		groups.set(ref, Array.from(new Set([...groups.get(ref) ?? [], ...values])))
	}
	return Array.from(groups, ([ref, valueKeys]) => ({ ref, valueKeys }))
}

export const buildVariantOption = (attributeRef: string, valueKey: string, _key: string) => ({
	_type: 'variantOption',
	_key,
	// strong reference: no `_weak`
	attribute: { _type: 'reference', _ref: attributeRef },
	valueKey,
})

/**
 * The single change that gives a variant this value for this attribute (empty value: none).
 * Other options are not touched. `attributeRefs` is the product order of attributes.
 */
export const planOptionChange = (
	options: VariantOption[],
	attributeRefs: string[],
	attributeRef: string,
	valueKey: string,
	createKey: () => string
): OptionChange | null => {
	const current = options.find(option => option.attribute?._ref === attributeRef)

	if (!valueKey) return current ? { type: 'remove', key: current._key } : null
	if (current) {
		if (current.valueKey === valueKey) return null
		return { type: 'replace', item: buildVariantOption(attributeRef, valueKey, current._key) }
	}

	const item = buildVariantOption(attributeRef, valueKey, createKey())
	const rank = attributeRefs.indexOf(attributeRef)
	const next = options.find(
		option => attributeRefs.indexOf(option.attribute?._ref ?? '') > rank
	)
	return next
		? { type: 'insert', position: 'before', reference: { _key: next._key }, item }
		: { type: 'insert', position: 'after', reference: -1, item }
}

/** Options no select stands for: attribute not in the product, or a second one for an attribute */
export const findUnusedOptions = (options: VariantOption[], attributeRefs: string[]) => {
	const seen = new Set<string>()
	return options.filter(option => {
		const ref = option.attribute?._ref
		if (!ref || !attributeRefs.includes(ref) || seen.has(ref)) return true
		seen.add(ref)
		return false
	})
}

/** New variants for the generate button: no price, out of stock */
export const buildVariants = (combinations: CombinationOption[][], createKey: () => string) =>
	combinations.map(options => ({
		_type: 'variant',
		_key: createKey(),
		options: options.map(
			({ attributeRef, valueKey }) => buildVariantOption(attributeRef, valueKey, createKey())
		),
		inStock: false,
	}))
