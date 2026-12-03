/** `_key` for a new array item: 12 hex characters */
export const randomKey = () =>
	Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
