// Human-readable migration plan
import type { MigrationPlan, PlannedAppBlock, PlannedProduct } from './planMigration'

interface FormatOptions {
	hasToken: boolean
	verbose: boolean
}

const table = (rows: string[][]) => {
	const widths = rows[0].map((_, column) => Math.max(...rows.map(row => row[column].length)))
	return rows.map(row =>
		`  ${row.map((cell, column) => cell.padEnd(widths[column])).join('  ')}`.trimEnd()
	)
}

const text = (value: unknown) => value === undefined ? '-' : String(value)
const list = (items: string[]) => items.join(', ') || '-'

const formatAttribute = ({ action, doc }: MigrationPlan['attribute']) => [
	`--- Attribute ${doc._id}: ${action} ---`,
	`title: ${doc.title} | slug: ${doc.slug.current} | displayType: ${doc.displayType}`,
	`selectTitle: ua=${text(doc.selectTitle?.ua)} | en=${text(doc.selectTitle?.en)}`,
	`cardTitle: ua=${doc.cardTitle.ua} | en=${doc.cardTitle.en}`,
	...table([
		['value', 'label', 'color', 'accentColor'],
		...doc.values.map(value => [value._key, value.label.ua, value.color, value.accentColor ?? '']),
	]),
]

const formatProduct = ({ action, doc, languages, sources }: PlannedProduct) => [
	'',
	`${doc._id}: ${action}`,
	`  svg: ${text(sources.svg)} | home_image: ${text(sources.home_image)} | ` +
		`bottomGallery: ${text(sources.bottomGallery)}`,
	`  languages: ${list(languages)}`,
	...languages.map(lang => {
		const parts = [...Object.keys(doc[lang] ?? {}), ...(doc.metaTags?.[lang] ? ['metaTags'] : [])]
		return `  ${lang}: ${list(parts)}`
	}),
	...table([
		['value', 'price', 'sku', 'inStock', 'gallery'],
		...doc.variants.map(variant => [
			variant._key,
			text(variant.price),
			text(variant.sku),
			variant.inStock ? 'yes' : 'no',
			String(variant.gallery?.length ?? 0),
		]),
	]),
]

const formatAppBlock = ({ id, lang, blockKey, before, existing, after, changes }: PlannedAppBlock) => [
	`${id} (${lang}), block ${blockKey}: ${changes ? 'setIfMissing products' : 'no change'}`,
	`  before (list): ${list(before)}`,
	`  before (products): ${existing ? list(existing) : 'not set'}`,
	`  after (products): ${list(changes ? after.map(item => item._ref) : existing ?? [])}`,
]

const formatDrafts = (drafts: string[], hasToken: boolean) => {
	if (!hasToken) {
		return ['Drafts: NOT CHECKED, the draft check needs --with-user-token']
	}
	return drafts.length ? ['Drafts:', ...drafts.map(id => `  ${id}`)] : ['Drafts: none']
}

const section = (title: string, items: string[]) => [
	`--- ${title} (${items.length}) ---`,
	...(items.length ? items.map(item => `- ${item}`) : ['none']),
]

/** The last line is always `Mutations: N` */
export const formatPlan = (plan: MigrationPlan, { hasToken, verbose }: FormatOptions) => [
	...formatAttribute(plan.attribute),
	'',
	`--- Products (${plan.products.length}) ---`,
	...plan.products.flatMap(formatProduct),
	'',
	'--- App ---',
	...plan.apps.flatMap(formatAppBlock),
	'',
	'--- Drafts ---',
	...formatDrafts(plan.drafts, hasToken),
	'',
	...section('Discrepancies', plan.discrepancies),
	'',
	...section('Warnings', plan.warnings),
	...(verbose
		? [
			'',
			'--- Documents ---',
			JSON.stringify([plan.attribute.doc, ...plan.products.map(product => product.doc)], null, 2),
			'--- Mutations ---',
			JSON.stringify(plan.mutations, null, 2),
		]
		: []),
	'',
	`Mutations: ${plan.mutations.length}`,
].join('\n')
