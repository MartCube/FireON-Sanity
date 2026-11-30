export interface AttributeValueData {
	_key: string
	slug?: string
	label?: { ua?: string, en?: string }
	color?: string
	accentColor?: string
	imageUrl?: string
}

export interface AttributeDocument {
	_id: string
	title?: string
	displayType?: string
	values?: AttributeValueData[] | null
}

export interface AttributeData {
	title?: string
	displayType?: string
	values: AttributeValueData[]
	/** A strong reference can only point to a published document */
	isPublished: boolean
	/** `_key`s of the values in the published document, which is all the shop can read */
	publishedValueKeys: string[]
}

const DRAFT_PREFIX = /^drafts\./

export const attributeQueryIds = (ids: string[]) => ids.flatMap(id => [id, `drafts.${id}`])

/** Attributes by published id; the content of a draft wins over the published one */
export const indexAttributes = (documents: AttributeDocument[]) => {
	const isDraft = (document: AttributeDocument) => DRAFT_PREFIX.test(document._id)
	// drafts last, so they overwrite
	const sorted = [...documents].sort((a, b) => Number(isDraft(a)) - Number(isDraft(b)))

	return sorted.reduce<Record<string, AttributeData>>((index, document) => {
		const { _id, values, ...content } = document
		const id = _id.replace(DRAFT_PREFIX, '')
		// drafts come last, so an existing entry of a draft is the published document
		const { isPublished, publishedValueKeys } = isDraft(document)
			? index[id] ?? { isPublished: false, publishedValueKeys: [] }
			: { isPublished: true, publishedValueKeys: (values ?? []).map(value => value._key) }
		return {
			...index,
			[id]: { ...content, values: values ?? [], isPublished, publishedValueKeys },
		}
	}, {})
}

export const valueLabel = (value?: Partial<AttributeValueData>) =>
	value?.label?.ua || value?.slug

/** Whether a variant may use the value: published, and not removed in a draft */
export const isPublishedValue = (attribute: AttributeData | undefined, key: string) =>
	!!attribute?.publishedValueKeys.includes(key) &&
	attribute.values.some(value => value._key === key)

/** Names of the selected values that variants may not use, as `Attribute: value` */
export const findUnpublishedValues = (
	selection: { ref: string, valueKeys: string[] }[],
	attributes: Record<string, AttributeData>
) =>
	selection.flatMap(({ ref, valueKeys }) => {
		const attribute = attributes[ref]
		if (!attribute) return []
		return valueKeys
			.filter(key => !isPublishedValue(attribute, key))
			.map(key => {
				const label = valueLabel(attribute.values.find(value => value._key === key))
				return `${attribute.title ?? ref}: ${label ?? key}`
			})
	})
