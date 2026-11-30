import React, { useCallback } from 'react'
import { set, unset, useFormValue } from 'sanity'
import type { ArrayOfPrimitivesInputProps } from 'sanity'
import { valueLabel } from '../lib/attributeData'
import { toggleSelectedValue } from '../lib/productOptions'
import { Button, Note, Swatch, containerStyle, rowStyle } from './ui'
import useAttributes from './useAttributes'

/** Selected value `_key`s of a product attribute, as checkboxes of the attribute values */
export default function AttributeValuesInput(props: ArrayOfPrimitivesInputProps) {
	const { value, path, readOnly, onChange, elementProps } = props
	// the sibling reference
	const reference = useFormValue([...path.slice(0, -1), 'attribute']) as
		{ _ref?: string } | undefined
	const ref = reference?._ref
	const { status, attributes, retry } = useAttributes(ref ? [ref] : [])
	const attribute = ref ? attributes[ref] : undefined
	const values = attribute?.values ?? []
	const selected = (value ?? []) as string[]

	// Only reported once it is certain that the attribute does not have them
	const unknown = status === 'ready'
		? Array.from(new Set(selected)).filter(key => !values.some(item => item._key === key))
		: []

	const toggle = useCallback(
		(key: string, checked: boolean) => {
			const order = (attribute?.values ?? []).map(item => item._key)
			const next = toggleSelectedValue((value ?? []) as string[], key, checked, order)
			onChange(next.length ? set(next) : unset())
		},
		[attribute, value, onChange]
	)

	const renderStatus = () => {
		if (!ref) return <Note>Choose an attribute first</Note>
		if (status === 'loading') return <Note>Loading values…</Note>
		if (status === 'error') {
			return (
				<div style={rowStyle}>
					<Note>Could not load the attribute</Note>
					<Button text="Retry" onClick={retry} />
				</div>
			)
		}
		if (!attribute) return <Note>Attribute not found</Note>
		if (!values.length) return <Note>This attribute has no values yet</Note>
		return null
	}

	return (
		// Cast: the local pnpm tree has two copies of `@types/react`
		<div {...(elementProps as object)} tabIndex={-1} style={containerStyle}>
			{renderStatus()}
			{values.map(item => (
				<label key={item._key} style={{ ...rowStyle, cursor: readOnly ? 'default' : 'pointer' }}>
					<input
						type="checkbox"
						checked={selected.includes(item._key)}
						disabled={readOnly}
						onChange={event => toggle(item._key, event.currentTarget.checked)}
					/>
					<Swatch value={item} displayType={attribute?.displayType} />
					<span>{valueLabel(item) ?? item._key}</span>
				</label>
			))}
			{unknown.map(key => (
				<div key={key} style={rowStyle}>
					<span>Selected value is not in this attribute: {key}</span>
					<Button text="Remove" disabled={readOnly} onClick={() => toggle(key, false)} />
				</div>
			))}
		</div>
	)
}
