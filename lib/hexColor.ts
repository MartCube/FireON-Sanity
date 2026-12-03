export const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** Value for a native color input, which accepts `#rrggbb` only */
export const toPickerColor = (value?: string) =>
	value && HEX_COLOR.test(value) ? value.toLowerCase() : '#000000'
