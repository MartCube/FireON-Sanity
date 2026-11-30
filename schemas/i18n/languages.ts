// Keep this file free of React imports (only type imports from 'sanity'):
// scripts and tests import it outside the Studio.
import type { FieldDefinition, FieldGroupDefinition, Rule } from 'sanity'

export const LANGUAGES = [
	{ id: 'ua', title: 'Українська', isDefault: true },
	{ id: 'en', title: 'English' },
] as const

interface LocalizedStringOptions {
	description?: string
	/** Requires the default language only */
	required?: boolean
}

/** Object with one string field per language, rendered in one row */
export const localizedString = (
	name: string,
	title: string,
	{ description, required = false }: LocalizedStringOptions = {}
): FieldDefinition => ({
	name,
	title,
	description,
	type: 'object',
	options: { columns: LANGUAGES.length },
	fields: LANGUAGES.map(language => ({
		name: language.id,
		title: language.title,
		type: 'string',
		validation: required && 'isDefault' in language
			? (rule: Rule) => rule.required()
			: undefined,
	})),
	// Without it nested rules are skipped while the whole object is empty
	validation: required ? (rule: Rule) => rule.required() : undefined,
})

/** Field groups (tabs), one per language */
export const localeGroups = (): FieldGroupDefinition[] =>
	LANGUAGES.map(({ id, title }) => ({ name: id, title }))
