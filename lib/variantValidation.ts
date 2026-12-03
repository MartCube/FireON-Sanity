export interface ProductAttributeData {
	attribute?: { _ref?: string }
	/** `_key`s of the selected attribute values */
	values?: string[]
}

export interface VariantData {
	_key: string
	options?: { attribute?: { _ref?: string }, valueKey?: string }[]
}

/** Identity of the option combination of a variant, independent of the option order */
export const combinationId = (variant: Pick<VariantData, 'options'>) =>
	(variant.options ?? [])
		.map(option => `${option.attribute?._ref}:${option.valueKey}`)
		.sort()
		.join('|')

// An option without an attribute or a value: the variant is not a combination yet
const isUnfilled = (variant: VariantData) =>
	(variant.options ?? []).some(option => !option.attribute?._ref || !option.valueKey)

/** `_key`s of variants that repeat the option combination of an earlier variant */
export const findDuplicateVariants = (variants: VariantData[]) => {
	const seen = new Set<string>()
	return variants
		.filter(variant => {
			if (isUnfilled(variant)) return false
			const id = combinationId(variant)
			if (seen.has(id)) return true
			seen.add(id)
			return false
		})
		.map(variant => variant._key)
}

/**
 * `_key`s of variants that do not have exactly one option for every product attribute,
 * each with a value selected for that attribute
 */
export const findIncompleteVariants = (
	variants: VariantData[],
	attributes: ProductAttributeData[]
) =>
	variants
		.filter(variant => {
			const options = variant.options ?? []
			const isComplete = options.length === attributes.length && attributes.every(item => {
				const matches = options.filter(option => option.attribute?._ref === item.attribute?._ref)
				const valueKey = matches[0]?.valueKey
				return matches.length === 1 && !!valueKey && !!item.values?.includes(valueKey)
			})
			return !isComplete
		})
		.map(variant => variant._key)
