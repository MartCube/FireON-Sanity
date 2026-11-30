import { defineArrayMember, defineField, defineType } from 'sanity'
import type { SanityDocument } from 'sanity'
import AttributeValuesInput from '../../components/AttributeValuesInput'
import VariantOptionsInput from '../../components/VariantOptionsInput'
import VariantsInput from '../../components/VariantsInput'
import { prepareVariantPreview, variantPreviewSelect } from '../../lib/variantPreview'
import { findDuplicateVariants, findIncompleteVariants } from '../../lib/variantValidation'
import type { ProductAttributeData, VariantData } from '../../lib/variantValidation'
import { LANGUAGES, localeGroups } from '../i18n/languages'

const getVariants = (document?: SanityDocument) => (document?.variants ?? []) as VariantData[]

const variantsError = (message: string, keys: string[]) =>
	keys.length ? { message, paths: keys.map(_key => ['variants', { _key }]) } : true

const imageList = (name: string, title: string) =>
	defineField({
		name,
		title,
		type: 'array',
		group: 'main',
		of: [
			defineArrayMember({
				name: 'image',
				title: 'Image',
				type: 'image',
				options: { hotspot: true, },
			})
		],
	})

// Long content, one tab per language
const localeContent = LANGUAGES.map(language =>
	defineField({
		name: language.id,
		title: language.title,
		type: 'object',
		group: language.id,
		fields: [
			defineField({
				name: 'info',
				title: 'Info',
				type: 'object',
				fields: [
					defineField({
						name: 'size',
						title: 'Size',
						type: 'string',
					}),
					defineField({
						name: 'rem',
						title: 'REM',
						type: 'string',
					}),
					defineField({
						name: 'blk',
						title: 'BLK',
						type: 'string',
					}),
				],
				options: {
					collapsible: true,
					collapsed: true,
				},
			}),
			defineField({
				name: 'description',
				title: 'Description',
				type: 'array',
				of: [
					defineArrayMember({
						name: 'block',
						title: 'Block',
						type: 'block',
						styles: [
							{ title: 'Title', value: 'h4' },
							{ title: 'Normal', value: 'normal' },
						],
						lists: [{ title: 'Bullet', value: 'bullet' }],
					}),
					defineArrayMember({
						name: 'youtube',
						title: 'Youtube',
						type: 'object',
						fields: [
							defineField({
								name: 'id',
								title: 'Video ID',
								type: 'string',
								validation: Rule => Rule.required()
							})
						],
						preview: {
							prepare() {
								return {
									title: 'Youtube Video'
								}
							},
						}
					}),
				],
			}),
			defineField({
				name: 'button',
				title: 'Button',
				type: 'string',
				description: 'Add To Basket'
			}),
		],
	})
)

export default defineType({
	name: 'product',
	title: 'Product',
	type: 'document',
	groups: [
		{ name: 'main', title: 'Main', default: true },
		...localeGroups(),
		{ name: 'variants', title: 'Variants' },
		{ name: 'seo', title: 'SEO' },
	],
	fields: [
		defineField({
			name: 'slug',
			title: 'Slug',
			type: 'slug',
			group: 'main',
			description: 'Product URL',
			validation: Rule => Rule.required().custom(slug => {
				const current = slug?.current ?? ''
				return current === current.toLowerCase() || 'Must be all lowercase letters'
			}),
		}),
		defineField({
			name: 'svg',
			title: 'Name as SVG',
			type: 'image',
			group: 'main',
			options: { hotspot: true, },
		}),
		defineField({
			name: 'home_image',
			title: 'Image for the home page',
			type: 'image',
			group: 'main',
		}),
		imageList('gallery', 'Gallery'),
		imageList('bottomGallery', 'Bottom Gallery'),
		...localeContent,
		defineField({
			name: 'metaTags',
			title: 'Meta Tags',
			type: 'object',
			group: 'seo',
			fields: LANGUAGES.map(language =>
				defineField({
					name: language.id,
					title: language.title,
					type: 'metaTags',
				})
			),
		}),
		defineField({
			name: 'attributes',
			title: 'Attributes',
			type: 'array',
			group: 'variants',
			description: 'The order is the order of columns on the product page',
			of: [
				defineArrayMember({
					name: 'productAttribute',
					title: 'Product Attribute',
					type: 'object',
					fields: [
						defineField({
							name: 'attribute',
							title: 'Attribute',
							type: 'reference',
							to: [{ type: 'attribute' }],
							validation: Rule => Rule.required(),
						}),
						defineField({
							name: 'values',
							title: 'Values',
							type: 'array',
							of: [
								defineArrayMember({
									type: 'string',
								})
							],
							components: { input: AttributeValuesInput },
						}),
					],
					preview: {
						select: {
							title: 'attribute.title',
						},
					},
				})
			],
			validation: Rule => Rule.custom(attributes => {
				const items = (attributes ?? []) as ProductAttributeData[]
				const refs = items.map(item => item.attribute?._ref).filter(Boolean)
				return new Set(refs).size === refs.length || 'Each attribute can be added only once'
			}),
		}),
		defineField({
			name: 'variants',
			title: 'Variants',
			type: 'array',
			group: 'variants',
			components: { input: VariantsInput },
			of: [
				defineArrayMember({
					name: 'variant',
					title: 'Variant',
					type: 'object',
					fields: [
						defineField({
							name: 'options',
							title: 'Options',
							type: 'array',
							components: { input: VariantOptionsInput },
							of: [
								defineArrayMember({
									name: 'variantOption',
									title: 'Option',
									type: 'object',
									fields: [
										defineField({
											// strong reference: a used attribute cannot be deleted
											name: 'attribute',
											title: 'Attribute',
											type: 'reference',
											to: [{ type: 'attribute' }],
											validation: Rule => Rule.required(),
										}),
										defineField({
											name: 'valueKey',
											title: 'Value Key',
											type: 'string',
											validation: Rule => Rule.required(),
										}),
									],
									preview: {
										select: {
											title: 'attribute.title',
											subtitle: 'valueKey',
										},
									},
								})
							],
						}),
						defineField({
							name: 'price',
							title: 'Price',
							type: 'number',
							description: 'Ukrainian hryvnia',
							validation: Rule => Rule.required().greaterThan(0),
						}),
						defineField({
							name: 'sku',
							title: 'SKU',
							type: 'string',
						}),
						defineField({
							name: 'inStock',
							title: 'In Stock',
							type: 'boolean',
							initialValue: false,
						}),
						defineField({
							name: 'gallery',
							title: 'Gallery',
							type: 'array',
							of: [
								defineArrayMember({
									name: 'image',
									title: 'Image',
									type: 'image',
									options: { hotspot: true, },
								})
							],
						}),
					],
					preview: {
						select: variantPreviewSelect(),
						prepare: prepareVariantPreview,
					},
				})
			],
		}),
	],
	validation: Rule => [
		Rule.custom(document =>
			getVariants(document).length > 0 ||
			{ message: 'Add at least one variant', paths: [['variants']] }
		),
		Rule.custom(document => variantsError(
			'Several variants have the same combination of values',
			findDuplicateVariants(getVariants(document))
		)),
		Rule.custom(document => variantsError(
			'Variant needs exactly one selected value for every product attribute',
			findIncompleteVariants(
				getVariants(document),
				(document?.attributes ?? []) as ProductAttributeData[]
			)
		)),
	],
	preview: {
		select: {
			title: 'slug.current',
			media: 'home_image',
		},
	},
})
