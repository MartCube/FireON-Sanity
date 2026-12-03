import { createElement } from 'react'
import { defineField, defineType } from 'sanity'
import type { ValidationContext } from 'sanity'
import ColorInput from '../../components/ColorInput'
import { HEX_COLOR } from '../../lib/hexColor'
import { parseImageDimensions } from '../../lib/imageRef'
import { localizedString } from '../i18n/languages'

const HEX_MESSAGE = 'Use a hex color like #1a2b3c'
const MIN_IMAGE_SIZE = 100
const RECOMMENDED_IMAGE_SIZE = 200

// `displayType` lives on the parent `attribute` document
const isDisplayType = (context: ValidationContext, displayType: 'color' | 'image') =>
	context.document?.displayType === displayType

const imageDimensions = (image?: { asset?: { _ref?: string } }) =>
	image?.asset?._ref ? parseImageDimensions(image.asset._ref) : null

export default defineType({
	name: 'attributeValue',
	title: 'Attribute Value',
	type: 'object',
	fields: [
		defineField({
			name: 'slug',
			title: 'Slug',
			type: 'string',
			description: 'Value in the URL, e.g. black',
			validation: Rule => Rule.required().lowercase().custom((slug, context) => {
				const values = (context.document?.values ?? []) as { slug?: string }[]
				const isTaken = !!slug && values.filter(value => value.slug === slug).length > 1
				return isTaken ? 'Slug must be unique within the attribute' : true
			}),
		}),
		localizedString('label', 'Label', { required: true }),
		defineField({
			name: 'color',
			title: 'Color',
			type: 'string',
			description: 'Hex, e.g. #222222',
			components: { input: ColorInput },
			hidden: ({ document }) => document?.displayType !== 'color',
			validation: Rule => Rule.custom((color, context) => {
				if (!isDisplayType(context, 'color')) return true
				if (!color) return 'Required'
				return HEX_COLOR.test(color) || HEX_MESSAGE
			}),
		}),
		defineField({
			name: 'accentColor',
			title: 'Accent Color',
			type: 'string',
			description: 'Optional hex of the dot on top of the main color',
			components: { input: ColorInput },
			hidden: ({ document }) => document?.displayType !== 'color',
			validation: Rule => Rule.custom((color, context) => {
				if (!isDisplayType(context, 'color') || !color) return true
				return HEX_COLOR.test(color) || HEX_MESSAGE
			}),
		}),
		defineField({
			name: 'image',
			title: 'Image',
			type: 'image',
			description: `Square, at least ${MIN_IMAGE_SIZE}x${MIN_IMAGE_SIZE}, recommended ${RECOMMENDED_IMAGE_SIZE}x${RECOMMENDED_IMAGE_SIZE}`,
			hidden: ({ document }) => document?.displayType !== 'image',
			validation: Rule => [
				Rule.custom((image, context) => {
					if (!isDisplayType(context, 'image')) return true
					if (!image?.asset) return 'Required'
					const size = imageDimensions(image)
					if (!size) return true
					if (size.width !== size.height) return 'Image must be square'
					return size.width >= MIN_IMAGE_SIZE ||
						`Image must be at least ${MIN_IMAGE_SIZE}x${MIN_IMAGE_SIZE}`
				}),
				Rule.custom((image, context) => {
					const size = imageDimensions(image)
					if (!isDisplayType(context, 'image') || !size) return true
					// Below the minimum is already an error
					const side = Math.min(size.width, size.height)
					return side < MIN_IMAGE_SIZE || side >= RECOMMENDED_IMAGE_SIZE ||
						`Recommended size is ${RECOMMENDED_IMAGE_SIZE}x${RECOMMENDED_IMAGE_SIZE}`
				}).warning(),
			],
		}),
	],
	preview: {
		select: {
			title: 'label.ua',
			subtitle: 'slug',
			color: 'color',
			accentColor: 'accentColor',
			image: 'image',
		},
		prepare({ title, subtitle, color, accentColor, image }) {
			const accent = accentColor && createElement('span', {
				style: {
					position: 'absolute',
					top: '10%',
					right: '10%',
					width: '35%',
					height: '35%',
					borderRadius: '50%',
					background: accentColor,
				},
			})
			const swatch = color && createElement('span', {
				style: {
					position: 'relative',
					display: 'block',
					width: '100%',
					height: '100%',
					background: color,
				},
			}, accent)

			return {
				title,
				subtitle,
				media: image ?? swatch,
			}
		},
	},
})
