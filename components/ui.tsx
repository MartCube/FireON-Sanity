// Plain elements: `@sanity/ui` is not a dependency of this project
import React from 'react'
import type { AttributeValueData } from '../lib/attributeData'

const BORDER = '1px solid rgba(128, 128, 128, 0.5)'
const SWATCH_SIZE = 28

export const containerStyle: React.CSSProperties = {
	display: 'flex',
	flexDirection: 'column',
	gap: 8,
	color: 'var(--card-fg-color)',
	fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
	fontSize: 13,
}

export const rowStyle: React.CSSProperties = {
	display: 'flex',
	flexWrap: 'wrap',
	alignItems: 'center',
	gap: 8,
}

export const controlStyle: React.CSSProperties = {
	font: 'inherit',
	color: 'var(--card-fg-color)',
	background: 'var(--card-bg-color)',
	border: BORDER,
	borderRadius: 3,
	padding: '6px 10px',
}

export function Button(props: {
	text: string
	disabled?: boolean
	onClick: () => void
}) {
	return (
		<button
			type="button"
			disabled={props.disabled}
			onClick={props.onClick}
			style={{
				...controlStyle,
				cursor: props.disabled ? 'default' : 'pointer',
				opacity: props.disabled ? 0.5 : 1,
			}}
		>
			{props.text}
		</button>
	)
}

export function Note(props: { children: React.ReactNode }) {
	return <div role="status" style={{ opacity: 0.7 }}>{props.children}</div>
}

/** Image or color (with the accent dot) of an attribute value */
export function Swatch(props: { value: AttributeValueData, displayType?: string }) {
	const { color, accentColor, imageUrl } = props.value
	const style: React.CSSProperties = {
		position: 'relative',
		display: 'inline-block',
		flexShrink: 0,
		width: SWATCH_SIZE,
		height: SWATCH_SIZE,
		boxSizing: 'border-box',
		border: BORDER,
		borderRadius: 3,
	}

	if (props.displayType === 'image') {
		return imageUrl
			? <img alt="" src={`${imageUrl}?w=64&h=64&fit=crop`} style={style} />
			: <span aria-hidden="true" style={style} />
	}

	return (
		<span aria-hidden="true" style={{ ...style, background: color }}>
			{accentColor && (
				<span
					style={{
						position: 'absolute',
						top: '10%',
						right: '10%',
						width: '35%',
						height: '35%',
						borderRadius: '50%',
						background: accentColor,
					}}
				/>
			)}
		</span>
	)
}
