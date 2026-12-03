import { valueLabel } from './attributeData'
import type { AttributeValueData } from './attributeData'

/** How many options of a variant get their label resolved */
const OPTION_SLOTS = 5

const slots = Array.from({ length: OPTION_SLOTS }, (_, index) => index)

/**
 * `preview.select` of a variant. `attribute.values` follows the reference of the option,
 * which reads the published attribute.
 */
export const variantPreviewSelect = () => {
	const select: Record<string, string> = {
		price: 'price',
		inStock: 'inStock',
		// a bare array index (`gallery.0`) is not resolved by the preview of 3.2.4
		media: 'gallery.0.asset',
		extraValueKey: `options.${OPTION_SLOTS}.valueKey`,
	}
	for (const index of slots) {
		select[`valueKey${index}`] = `options.${index}.valueKey`
		select[`values${index}`] = `options.${index}.attribute.values`
	}
	return select
}

export const formatVariantTitle = (variant: {
	labels: string[]
	price?: number
	inStock?: boolean
}) => [
	variant.labels.join(' / ') || 'No options',
	typeof variant.price === 'number' ? `${variant.price} грн` : 'no price',
	variant.inStock ? '✓' : '✗',
].join(' — ')

/** `preview.prepare` of a variant */
export const prepareVariantPreview = (selection: Record<string, any>) => {
	const labels = slots
		// an empty slot: the variant has fewer options
		.filter(index => selection[`valueKey${index}`] || selection[`values${index}`])
		.map(index => {
			const values = (selection[`values${index}`] ?? []) as AttributeValueData[]
			const value = values.find(item => item._key === selection[`valueKey${index}`])
			return valueLabel(value) ?? '?'
		})
	if (selection.extraValueKey) labels.push('…')

	return {
		title: formatVariantTitle({ labels, price: selection.price, inStock: selection.inStock }),
		media: selection.media,
	}
}
