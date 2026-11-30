export interface ColorDefinition {
	color: string
	accentColor?: string
}

/** Color names of `magazine.colorMagazines[].color`, hex values of the shop's `colors.scss` */
export const COLOR_MAP: Record<string, ColorDefinition> = {
	Black: { color: '#222222' },
	Tan: { color: '#756851' },
	Olive: { color: '#3e4d38' },
	Coyote: { color: '#81613c' },
	Sand: { color: '#ae9e7d' },
	Polygrey: { color: '#7d7d7d' },
	FDE: { color: '#60573a' },
	Urban: { color: '#60573a' },
	Pink: { color: '#cf4a7f' },
	'Black/Red': { color: '#222222', accentColor: '#FF3333' },
	// renders as an empty swatch today
	Random: { color: '#060606' },
}

/** Throws on an unknown name: partial data must never be written */
export const getColor = (name: string) => {
	if (!Object.prototype.hasOwnProperty.call(COLOR_MAP, name)) {
		throw new Error(`Unknown color "${name}": add it to migrations/colorMap.ts`)
	}
	return COLOR_MAP[name]
}
