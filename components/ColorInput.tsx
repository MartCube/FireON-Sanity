import React, { useCallback } from 'react'
import { set } from 'sanity'
import type { StringInputProps } from 'sanity'
import { HEX_COLOR, toPickerColor } from '../lib/hexColor'

const SIZE = 33

/** Hex color string: the default text input, a native color picker and a swatch */
export default function ColorInput(props: StringInputProps) {
	const { value, readOnly, schemaType, onChange, renderDefault } = props
	const isValid = !!value && HEX_COLOR.test(value)

	const handlePick = useCallback(
		(event: React.ChangeEvent<HTMLInputElement>) => onChange(set(event.currentTarget.value)),
		[onChange]
	)

	return (
		<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
			{/* Keeps the form wiring (`elementProps`); empty text unsets the value */}
			{/* Cast: the local pnpm tree has two copies of `@types/react` */}
			<div style={{ flex: 1 }}>{renderDefault(props) as React.ReactNode}</div>
			<input
				type="color"
				aria-label={`${schemaType.title ?? schemaType.name} picker`}
				value={toPickerColor(value)}
				disabled={readOnly}
				onChange={handlePick}
				style={{ width: SIZE * 1.5, height: SIZE, padding: 0 }}
			/>
			{/* Dashed and empty while there is no valid color; the picker shows black then */}
			<span
				aria-hidden="true"
				style={{
					width: SIZE,
					height: SIZE,
					boxSizing: 'border-box',
					borderRadius: '50%',
					border: isValid ? '1px solid rgba(128, 128, 128, 0.5)' : '1px dashed gray',
					background: isValid ? value : 'transparent',
				}}
			/>
		</div>
	)
}
