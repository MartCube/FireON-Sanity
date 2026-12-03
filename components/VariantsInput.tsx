import React, { useEffect, useRef, useState } from 'react'
import { insert, setIfMissing, useFormValue } from 'sanity'
import type { ArrayOfObjectsInputProps } from 'sanity'
import { findUnpublishedValues } from '../lib/attributeData'
import { generateMissingVariants } from '../lib/combinations'
import { buildVariants, groupAttributes } from '../lib/productOptions'
import { randomKey } from '../lib/randomKey'
import type { ProductAttributeData, VariantData } from '../lib/variantValidation'
import { Button, Note, containerStyle, rowStyle } from './ui'
import useAttributes from './useAttributes'

/** The default array input plus a button that adds the missing combinations */
export default function VariantsInput(props: ArrayOfObjectsInputProps) {
	const { value, readOnly, onChange, renderDefault } = props
	const productAttributes = (useFormValue(['attributes']) ?? []) as ProductAttributeData[]
	const groups = groupAttributes(productAttributes)
	const refs = groups.map(group => group.ref)
	const { status, attributes, retry } = useAttributes(refs)
	const missing = generateMissingVariants(productAttributes, (value ?? []) as VariantData[])
	const [added, setAdded] = useState<{ count: number, attributes: string } | null>(null)
	// Compared by content: a refetched document brings new objects
	const attributesId = JSON.stringify(productAttributes)

	// Guards against a second click before the new variants arrive in `value`
	const isAdding = useRef(false)
	useEffect(() => {
		isAdding.current = false
	}, [value])

	const isFilled = productAttributes.length > 0 &&
		productAttributes.every(item => item.attribute?._ref && item.values?.length)
	// A strong reference needs a published attribute
	const unpublished = status === 'ready'
		? refs.filter(ref => !attributes[ref]?.isPublished)
		: []
	// The shop cannot label a value that is not published
	const unpublishedValues = status === 'ready' ? findUnpublishedValues(groups, attributes) : []
	const canGenerate = !readOnly && isFilled && status === 'ready' &&
		!unpublished.length && !unpublishedValues.length && missing.length > 0

	const generate = () => {
		if (!canGenerate || isAdding.current) return
		isAdding.current = true
		const items = buildVariants(missing, randomKey)
		onChange([setIfMissing([]), insert(items, 'after', [-1])])
		setAdded({ count: items.length, attributes: attributesId })
	}

	const message = () => {
		if (!isFilled) return 'Сначала выберите атрибуты и их значения'
		if (status === 'loading') return 'Проверка атрибутов…'
		if (status === 'error') return 'Не удалось загрузить атрибуты'
		if (unpublished.length) {
			const titles = unpublished.map(ref => attributes[ref]?.title ?? ref).join(', ')
			return `Сначала опубликуйте атрибуты: ${titles}`
		}
		if (unpublishedValues.length) {
			return `Удалите или опубликуйте значения: ${unpublishedValues.join(', ')}`
		}
		if (missing.length) return `Не хватает вариаций: ${missing.length}`
		return added?.attributes === attributesId
			? `Добавлено вариаций: ${added.count}`
			: 'Недостающих вариаций нет'
	}

	return (
		<div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
			{/* Cast: the local pnpm tree has two copies of `@types/react` */}
			{renderDefault(props) as React.ReactNode}
			<div style={{ ...containerStyle, ...rowStyle, flexDirection: 'row' }}>
				<Button text="Сгенерировать вариации" disabled={!canGenerate} onClick={generate} />
				{isFilled && status === 'error' && <Button text="Повторить" onClick={retry} />}
				<Note>{message()}</Note>
			</div>
		</div>
	)
}
