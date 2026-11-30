import { defineArrayMember, defineField, defineType } from 'sanity'
import type { SanityDocument, ValidationContext } from 'sanity'
import type { ProductAttributeData, VariantData } from '../../lib/variantValidation'
import { localizedString } from '../i18n/languages'

interface ProductUsage {
	_id: string
	slug?: string
	attributes?: ProductAttributeData[]
	variants?: VariantData[]
}

// Lists products that still point to a value which is no longer in this attribute
const checkRemovedValues = async (
	document: SanityDocument | undefined,
	context: ValidationContext
) => {
	if (!document) return true

	const publishedId = document._id.replace(/^drafts\./, '')
	const ids = [publishedId, `drafts.${publishedId}`]
	let products: ProductUsage[]
	try {
		products = await context.getClient({ apiVersion: '2022-09-09' }).fetch<ProductUsage[]>(
			`*[_type == "product" && references($ids)]{
				_id,
				"slug": slug.current,
				attributes[]{ attribute, values },
				variants[]{ _key, options }
			}`,
			{ ids }
		)
	} catch {
		// A thrown error would become a blocking error marker instead of a warning
		return 'Could not check whether removed values are still used by products'
	}

	const keys = new Set(((document.values ?? []) as { _key: string }[]).map(value => value._key))
	const isOwn = (item: { attribute?: { _ref?: string } }) => ids.includes(item.attribute?._ref ?? '')

	const affected = products.filter(product => {
		const used = [
			...(product.attributes ?? []).filter(isOwn).flatMap(item => item.values ?? []),
			...(product.variants ?? [])
				.flatMap(variant => variant.options ?? [])
				.filter(isOwn)
				.map(option => option.valueKey),
		]
		return used.some(key => !!key && !keys.has(key))
	})
	if (!affected.length) return true

	// A draft and its published version share the slug
	const slugs = Array.from(new Set(affected.map(product => product.slug ?? product._id)))
	return `Removed values are still used by products: ${slugs.join(', ')}`
}

export default defineType({
	name: 'attribute',
	title: 'Attribute',
	type: 'document',
	fields: [
		defineField({
			name: 'title',
			title: 'Title',
			type: 'string',
			description: 'Option name shown to customers in the basket and e-mails, e.g. Color',
			validation: Rule => Rule.required(),
		}),
		defineField({
			name: 'slug',
			title: 'Slug',
			type: 'slug',
			description: 'Key in the URL: color, size, engraving',
			validation: Rule => Rule.required().custom(slug => {
				const current = slug?.current ?? ''
				return current === current.toLowerCase() || 'Must be all lowercase letters'
			}),
		}),
		defineField({
			name: 'displayType',
			title: 'Display Type',
			type: 'string',
			options: {
				list: [
					{ title: 'Color', value: 'color' },
					{ title: 'Image', value: 'image' },
				],
				layout: 'radio',
			},
			validation: Rule => Rule.required(),
		}),
		localizedString('selectTitle', 'Select Title', {
			description: 'Column title on the product page, e.g. Pick your color',
		}),
		localizedString('cardTitle', 'Card Title', {
			description: 'Caption in the home page card, e.g. Available in colors',
		}),
		defineField({
			name: 'values',
			title: 'Values',
			type: 'array',
			of: [
				defineArrayMember({
					type: 'attributeValue',
				}),
			],
		}),
	],
	validation: Rule => Rule.custom(checkRemovedValues).warning(),
})
