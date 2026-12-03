import React, { useCallback } from 'react'
import { insert, set, setIfMissing, unset, useFormValue } from 'sanity'
import type { ArrayOfObjectsInputProps } from 'sanity'
import { isPublishedValue, valueLabel } from '../lib/attributeData'
import type { AttributeData } from '../lib/attributeData'
import { findUnusedOptions, groupAttributes, planOptionChange } from '../lib/productOptions'
import type { VariantOption } from '../lib/productOptions'
import { randomKey } from '../lib/randomKey'
import type { ProductAttributeData } from '../lib/variantValidation'
import { Button, Note, containerStyle, controlStyle, rowStyle } from './ui'
import useAttributes from './useAttributes'

const labelOf = (attribute: AttributeData | undefined, key: string) =>
	valueLabel(attribute?.values.find(item => item._key === key)) ?? `Unknown value (${key})`

/** Options of a variant: one select per product attribute. Writes only on a user action. */
export default function VariantOptionsInput(props: ArrayOfObjectsInputProps) {
	const { value, readOnly, onChange, elementProps } = props
	const productAttributes = (useFormValue(['attributes']) ?? []) as ProductAttributeData[]
	const groups = groupAttributes(productAttributes)
	const refs = groups.map(group => group.ref)
	const options = (value ?? []) as VariantOption[]
	const unused = findUnusedOptions(options, refs)
	const { status, attributes, retry } = useAttributes([
		...refs,
		...unused.map(option => option.attribute?._ref ?? '').filter(Boolean),
	])

	const remove = useCallback(
		// the last option takes the array with it
		(key: string) => onChange(options.length > 1 ? unset([{ _key: key }]) : unset()),
		[options.length, onChange]
	)

	const select = (ref: string, valueKey: string) => {
		// never write a value the shop cannot read
		if (valueKey && !isPublishedValue(attributes[ref], valueKey)) return
		const change = planOptionChange(options, refs, ref, valueKey, randomKey)
		if (!change) return
		if (change.type === 'remove') {
			remove(change.key)
		} else if (change.type === 'replace') {
			onChange(set(change.item, [{ _key: change.item._key }]))
		} else {
			onChange([setIfMissing([]), insert([change.item], change.position, [change.reference])])
		}
	}

	return (
		// Cast: the local pnpm tree has two copies of `@types/react`
		<div {...(elementProps as object)} tabIndex={-1} style={containerStyle}>
			{!groups.length && <Note>Add attributes to the product first</Note>}
			{status === 'loading' && <Note>Loading attributes…</Note>}
			{status === 'error' && (
				<div style={rowStyle}>
					<Note>Could not load the attributes</Note>
					<Button text="Retry" onClick={retry} />
				</div>
			)}

			{groups.map(({ ref, valueKeys }) => {
				const attribute = attributes[ref]
				const option = options.find(item => item.attribute?._ref === ref)
				const current = option?.valueKey ?? ''
				const isOutside = !!current && !valueKeys.includes(current)
				const text = (key: string) => {
					if (status !== 'ready') return key
					const label = labelOf(attribute, key)
					return isPublishedValue(attribute, key) ? label : `${label} (not published)`
				}

				return (
					<div key={ref} style={rowStyle}>
						<label style={rowStyle}>
							<span style={{ minWidth: 100 }}>{attribute?.title ?? 'Attribute'}</span>
							<select
								value={current}
								// A strong reference needs a published attribute
								disabled={readOnly || !attribute?.isPublished}
								onChange={event => select(ref, event.currentTarget.value)}
								style={controlStyle}
							>
								<option value="">— not selected —</option>
								{valueKeys.map(key => (
									<option key={key} value={key} disabled={!isPublishedValue(attribute, key)}>
										{text(key)}
									</option>
								))}
								{isOutside && (
									<option value={current}>{text(current)} (not selected in the product)</option>
								)}
							</select>
						</label>
						{isOutside && option && (
							<Button text="Remove" disabled={readOnly} onClick={() => remove(option._key)} />
						)}
						{status === 'ready' && !attribute && <Note>Attribute not found</Note>}
						{attribute && !attribute.isPublished && (
							<Note>Publish this attribute to choose its value</Note>
						)}
						{attribute?.isPublished && current && !isPublishedValue(attribute, current) && (
							<Note>This value is not published: publish it or choose another</Note>
						)}
					</div>
				)
			})}

			{unused.map(option => {
				const ref = option.attribute?._ref ?? ''
				const attribute = attributes[ref]
				const key = option.valueKey

				return (
					<div key={option._key} style={rowStyle}>
						<span>
							Extra option, not used by the product: {attribute?.title ?? (ref || 'no attribute')}
							{key ? ` — ${attribute ? labelOf(attribute, key) : key}` : ''}
						</span>
						<Button text="Remove" disabled={readOnly} onClick={() => remove(option._key)} />
					</div>
				)
			})}
		</div>
	)
}
