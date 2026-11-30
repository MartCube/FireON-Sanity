import { combinationId } from './variantValidation'
import type { ProductAttributeData, VariantData } from './variantValidation'

export interface CombinationOption {
	attributeRef: string
	valueKey: string
}

/**
 * Selected value keys per attribute ref, without repeats, in order of first appearance.
 * `null` if any attribute has no reference or no selected values.
 */
const selectedValues = (attributes: ProductAttributeData[]) => {
	const selected = new Map<string, Set<string>>()
	for (const { attribute, values = [] } of attributes) {
		const ref = attribute?._ref
		if (!ref || !values.length) return null
		selected.set(ref, new Set([...Array.from(selected.get(ref) ?? []), ...values]))
	}
	return selected
}

const toVariantOptions = (options: CombinationOption[]) =>
	options.map(({ attributeRef, valueKey }) => ({ attribute: { _ref: attributeRef }, valueKey }))

/**
 * Combinations of the selected attribute values that no existing variant has.
 * The first attribute is the outermost one.
 */
export const generateMissingVariants = (
	attributes: ProductAttributeData[],
	existing: VariantData[]
): CombinationOption[][] => {
	const selected = selectedValues(attributes)
	if (!selected?.size) return []

	const combinations = Array.from(selected).reduce<CombinationOption[][]>(
		(partial, [attributeRef, valueKeys]) => partial.flatMap(options =>
			Array.from(valueKeys, valueKey => [...options, { attributeRef, valueKey }])
		),
		[[]]
	)
	const covered = new Set(existing.map(combinationId))

	return combinations.filter(
		options => !covered.has(combinationId({ options: toVariantOptions(options) }))
	)
}
