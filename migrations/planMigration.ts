// Pure planning and the safety guard of the magazines -> products migration. No client here.
import { getColor } from './colorMap'

type Lang = 'ua' | 'en'
const LANGS: Lang[] = ['ua', 'en']

const ATTRIBUTE_ID = 'attribute-color'
const PRODUCT_PREFIX = 'product-'
const CARD_TITLE = { ua: 'Доступно в кольорах', en: 'Available in colors' }

// Part of a document id and of the URL. A dot would make the document private.
const SAFE_NAME = /^[a-z0-9][a-z0-9_-]*$/
const SAFE_PRODUCT_ID = /^product-[a-z0-9][a-z0-9_-]*$/
const SAFE_KEY = /^[A-Za-z0-9_-]+$/
const PRODUCTS_PATH = /^content\[_key=="[A-Za-z0-9_-]+"\]\.products$/

interface ArrayItem {
	_key?: string
	[field: string]: unknown
}

interface Image {
	asset?: { _ref?: string }
	[field: string]: unknown
}

export interface ColorMagazine {
	_key?: string
	color?: string
	gallery?: (Image & ArrayItem)[]
	price?: number
	sku?: number | string
	isProductActive?: boolean
}

export interface MagazineDoc {
	_id: string
	_type: string
	__i18n_lang?: string
	name?: string
	svg?: Image
	home_image?: Image
	gallery_list?: (Image & ArrayItem)[]
	info?: Record<string, unknown>
	description?: ArrayItem[]
	button?: string
	colorTitle?: string
	metaTags?: { _type?: string, title?: string, description?: string, image?: Image }
	colorMagazines?: ColorMagazine[]
}

export interface Reference {
	_type: string
	_ref: string
	_key?: string
	_weak?: boolean
}

export interface ContentBlock {
	_key: string
	_type: string
	list?: { _key?: string, _ref?: string }[]
	products?: Partial<Reference>[] | null
}

export interface AppDoc {
	_id: string
	_type: string
	_rev?: string
	__i18n_lang?: string
	content?: ContentBlock[]
}

/** A document that may collide with the migration's targets */
export interface ExistingDoc {
	_id: string
	_type: string
	slug?: string | null
	valueKeys?: string[] | null
}

export interface MigrationInput {
	/** All `magazine` documents, drafts and other languages included */
	magazines: MagazineDoc[]
	/** All `app` documents */
	apps: AppDoc[]
	/** `attribute` and `product` documents, and whatever sits on a target id */
	existing: ExistingDoc[]
}

export interface AttributeValue {
	_type: 'attributeValue'
	_key: string
	slug: string
	label: { ua: string, en: string }
	color: string
	accentColor?: string
}

export interface AttributeDocument {
	_id: string
	_type: 'attribute'
	title: string
	slug: { _type: 'slug', current: string }
	displayType: 'color'
	selectTitle?: { ua?: string, en?: string }
	cardTitle: { ua: string, en: string }
	values: AttributeValue[]
}

export interface Variant {
	_type: 'variant'
	_key: string
	options: { _type: 'variantOption', _key: string, attribute: Reference, valueKey: string }[]
	price?: number
	sku?: string
	inStock: boolean
	gallery?: (Image & ArrayItem)[]
}

export interface LocaleContent {
	info?: Record<string, unknown>
	description?: ArrayItem[]
	button?: string
}

export interface ProductDocument {
	_id: string
	_type: 'product'
	slug: { _type: 'slug', current: string }
	svg?: Image
	home_image?: Image
	bottomGallery?: (Image & ArrayItem)[]
	ua?: LocaleContent
	en?: LocaleContent
	metaTags?: Partial<Record<Lang, Record<string, unknown>>>
	attributes: { _type: 'productAttribute', _key: string, attribute: Reference, values: string[] }[]
	variants: Variant[]
}

export interface ProductReference {
	_type: 'product'
	_key: string
	_ref: string
	_weak: true
}

export interface AppPatch {
	id: string
	ifRevisionID: string
	setIfMissing: Record<string, ProductReference[]>
}

type NewDocument = { _id: string, _type: string, [field: string]: unknown }

/** Mutations in the format of the Sanity API: what is guarded is exactly what is sent */
export type Mutation =
	| { createIfNotExists: NewDocument }
	| { createOrReplace: NewDocument }
	| { patch: AppPatch }

export type Action = 'create' | 'replace' | 'skip'
type NeutralField = 'svg' | 'home_image' | 'bottomGallery'

export interface PlannedProduct {
	name: string
	action: Action
	languages: Lang[]
	/** Which version each language-neutral field comes from */
	sources: Partial<Record<NeutralField, Lang>>
	doc: ProductDocument
}

export interface PlannedAppBlock {
	id: string
	lang: Lang
	blockKey: string
	/** `list` as product names, or the raw id when it cannot be resolved */
	before: string[]
	/** `products` the block already has */
	existing?: string[]
	after: ProductReference[]
	changes: boolean
}

export interface MigrationPlan {
	attribute: { action: Action, doc: AttributeDocument }
	products: PlannedProduct[]
	apps: PlannedAppBlock[]
	/** Ids of drafts of `app`, `magazine` and the target documents (visible with a token only) */
	drafts: string[]
	discrepancies: string[]
	warnings: string[]
	mutations: Mutation[]
}

interface Log {
	discrepancies: string[]
	warnings: string[]
}

interface SourceProduct {
	name: string
	ua?: MagazineDoc
	en?: MagazineDoc
}

const isDraft = (id: string) => id.startsWith('drafts.')
const publishedId = (id: string) => id.replace(/^drafts\./, '')
const published = <T extends { _id: string }>(documents: T[]) =>
	documents.filter(document => !isDraft(document._id))
const toLang = (value?: string) => LANGS.find(lang => lang === value)
const unique = <T>(items: T[]) => Array.from(new Set(items))

const isPresent = (value: unknown) =>
	value !== undefined && value !== null && !(Array.isArray(value) && !value.length)

// Array items without `_key` cannot be edited in the Studio
const checkKeys = <T extends ArrayItem[] | undefined>(items: T, where: string) => {
	if (items?.some(item => !item._key)) throw new Error(`${where}: array item without _key`)
	return items
}

/** Published ua/en magazines, grouped by name */
const groupMagazines = (magazines: MagazineDoc[]) => {
	const groups = new Map<string, SourceProduct>()
	for (const doc of published(magazines)) {
		const lang = toLang(doc.__i18n_lang)
		if (!lang) continue
		const { name } = doc
		if (!name || !SAFE_NAME.test(name)) {
			throw new Error(
				`${doc._id}: name ${JSON.stringify(name)} is not a safe lowercase id (a-z, 0-9, _ and -)`
			)
		}
		const group: SourceProduct = groups.get(name) ?? { name }
		const other = group[lang]
		if (other) {
			throw new Error(`Two magazines named ${name} in ${lang}: ${other._id} and ${doc._id}`)
		}
		group[lang] = doc
		groups.set(name, group)
	}
	return groups
}

/** Ids the migration may create, and their drafts */
export const targetIds = (magazines: MagazineDoc[]) => {
	const names = Array.from(groupMagazines(magazines).keys()).sort()
	const ids = [ATTRIBUTE_ID, ...names.map(name => PRODUCT_PREFIX + name)]
	return [...ids, ...ids.map(id => `drafts.${id}`)]
}

const magazineBlocks = (doc: AppDoc) =>
	(doc.content ?? []).filter(block => block._type === 'magazines')

/** Names behind the `list` refs. Any language: en lists point at ua ids too. */
const listNames = (magazines: MagazineDoc[]) =>
	new Map(published(magazines).map(doc => [doc._id, doc.name]))

/** Products of the ua home page first, in `list` order, then the rest by name */
const orderProducts = (
	groups: Map<string, SourceProduct>,
	{ magazines, apps }: MigrationInput
) => {
	const names = listNames(magazines)
	const listed = published(apps)
		.filter(doc => doc.__i18n_lang === 'ua')
		.flatMap(magazineBlocks)
		.flatMap(block => block.list ?? [])
		.map(item => names.get(item._ref ?? '') ?? '')
	const order = unique([...listed, ...Array.from(groups.keys()).sort()])
	return order.flatMap(name => groups.get(name) ?? [])
}

/** The version that provides the variants: ua, en only if there is no ua document */
const variantSource = ({ name, ua, en }: SourceProduct) => {
	const items = (ua ?? en)?.colorMagazines ?? []
	if (!items.length) throw new Error(`${name}: no color magazines, a product needs a variant`)

	const seen = new Set<string>()
	return items.map(item => {
		const { color } = item
		if (!color) throw new Error(`${name}: color magazine without a color`)
		if (seen.has(color)) throw new Error(`${name}: color "${color}" is listed twice`)
		seen.add(color)
		const definition = getColor(color)
		return { item, color, definition, slug: color.toLowerCase().replace(/\//g, '-') }
	})
}

const selectTitle = (products: SourceProduct[], log: Log) => {
	const title: { ua?: string, en?: string } = {}
	for (const lang of LANGS) {
		const titles = products.flatMap(product => {
			const value = product[lang]?.colorTitle
			return value ? [{ name: product.name, value }] : []
		})
		if (!titles.length) {
			log.warnings.push(`No colorTitle (${lang}): selectTitle.${lang} is omitted`)
			continue
		}
		const [first] = titles
		title[lang] = first.value
		for (const { name, value } of titles) {
			if (value !== first.value) {
				log.discrepancies.push(
					`colorTitle (${lang}) of ${name} is "${value}", used "${first.value}" of ${first.name}`
				)
			}
		}
	}
	return title.ua || title.en ? title : undefined
}

const buildAttribute = (products: SourceProduct[], log: Log): AttributeDocument => {
	const values = new Map<string, AttributeValue>()
	for (const product of products) {
		for (const { color, definition, slug } of variantSource(product)) {
			if (values.has(slug)) continue
			values.set(slug, {
				_type: 'attributeValue',
				_key: slug,
				slug,
				label: { ua: color, en: color },
				...definition,
			})
		}
	}
	const title = selectTitle(products, log)

	return {
		_id: ATTRIBUTE_ID,
		_type: 'attribute',
		title: 'Color',
		slug: { _type: 'slug', current: 'color' },
		displayType: 'color',
		...(title && { selectTitle: title }),
		cardTitle: CARD_TITLE,
		values: Array.from(values.values()),
	}
}

const assetList = (item: ColorMagazine) =>
	`[${(item.gallery ?? []).map(image => image.asset?._ref).join(', ')}]`

const compareColors = ({ name, ua, en }: SourceProduct, log: Log) => {
	if (!ua || !en) return
	const byColor = (doc: MagazineDoc) =>
		new Map((doc.colorMagazines ?? []).map(item => [item.color ?? '(no color)', item]))
	const uaItems = byColor(ua)
	const enItems = byColor(en)
	if (enItems.size !== (en.colorMagazines ?? []).length) {
		log.discrepancies.push(`${name}: en lists a color twice`)
	}

	uaItems.forEach((_, color) => {
		if (!enItems.has(color)) log.discrepancies.push(`${name}: color "${color}" only in ua`)
	})
	enItems.forEach((_, color) => {
		if (!uaItems.has(color)) log.discrepancies.push(`${name}: color "${color}" only in en`)
	})
	uaItems.forEach((uaItem, color) => {
		const enItem = enItems.get(color)
		if (!enItem) return
		const where = `${name} "${color}":`
		for (const field of ['price', 'sku', 'isProductActive'] as const) {
			const same = field === 'isProductActive'
				? Boolean(uaItem[field]) === Boolean(enItem[field])
				: uaItem[field] === enItem[field]
			if (!same) log.discrepancies.push(`${where} ${field} ua=${uaItem[field]} en=${enItem[field]}`)
		}
		if (assetList(uaItem) !== assetList(enItem)) {
			log.discrepancies.push(
				`${where} gallery differs ua=${assetList(uaItem)} en=${assetList(enItem)}`
			)
		}
	})
}

const localeContent = (doc: MagazineDoc, where: string): LocaleContent | undefined => {
	const description = checkKeys(doc.description, `${where} description`)
	const content: LocaleContent = {
		...(isPresent(doc.info) && { info: doc.info }),
		...(isPresent(description) && { description }),
		...(isPresent(doc.button) && { button: doc.button }),
	}
	return Object.keys(content).length ? content : undefined
}

const completeMetaTags = (doc: MagazineDoc) => {
	const { metaTags } = doc
	if (!metaTags?.title || !metaTags.description || !metaTags.image?.asset) return undefined
	return { ...metaTags, _type: 'metaTags' }
}

const buildProduct = (source: SourceProduct, log: Log) => {
	const { name, ua, en } = source
	const languages = LANGS.filter(lang => source[lang])
	const sources: PlannedProduct['sources'] = {}

	// ua, else en; omitted when neither has it
	const neutral = <T>(field: NeutralField, read: (doc: MagazineDoc) => T) => {
		const lang = languages.find(item => isPresent(read(source[item]!)))
		if (!lang) return undefined
		sources[field] = lang
		return read(source[lang]!)
	}
	const svg = neutral('svg', doc => doc.svg)
	const homeImage = neutral('home_image', doc => doc.home_image)
	const bottomGallery = checkKeys(
		neutral('bottomGallery', doc => doc.gallery_list),
		`${name} bottomGallery`
	)

	const content: Partial<Record<Lang, LocaleContent>> = {}
	const metaTags: Partial<Record<Lang, Record<string, unknown>>> = {}
	for (const lang of LANGS) {
		const doc = source[lang]
		if (!doc) {
			log.warnings.push(`${name}: no ${lang} version`)
			continue
		}
		const locale = localeContent(doc, `${name} (${lang})`)
		if (locale) content[lang] = locale
		const tags = completeMetaTags(doc)
		if (tags) metaTags[lang] = tags
		else log.warnings.push(`${name}: metaTags (${lang}) incomplete, omitted`)
	}

	const attribute: Reference = { _type: 'reference', _ref: ATTRIBUTE_ID }
	const colors = variantSource(source)
	const variants = colors.map(({ item, slug }): Variant => {
		const { price, sku } = item
		if (typeof price !== 'number' || !(price > 0)) {
			log.warnings.push(`${name} ${slug}: price is ${price ?? 'missing'}`)
		}
		const gallery = checkKeys(item.gallery, `${name} ${slug} gallery`)
		return {
			_type: 'variant',
			_key: slug,
			options: [{ _type: 'variantOption', _key: 'color', attribute, valueKey: slug }],
			...(isPresent(price) && { price }),
			...(isPresent(sku) && sku !== '' && { sku: String(sku) }),
			inStock: Boolean(item.isProductActive),
			...(isPresent(gallery) && { gallery }),
		}
	})
	compareColors(source, log)

	const doc: ProductDocument = {
		_id: PRODUCT_PREFIX + name,
		_type: 'product',
		slug: { _type: 'slug', current: name },
		...(svg && { svg }),
		...(homeImage && { home_image: homeImage }),
		...(bottomGallery && { bottomGallery }),
		...(ua && content.ua && { ua: content.ua }),
		...(en && content.en && { en: content.en }),
		...(Object.keys(metaTags).length && { metaTags }),
		attributes: [
			{ _type: 'productAttribute', _key: 'color', attribute, values: colors.map(({ slug }) => slug) },
		],
		variants,
	}
	return { name, languages, sources, doc }
}

const planAppBlock = (
	doc: AppDoc,
	lang: Lang,
	block: ContentBlock,
	names: Map<string, string | undefined>,
	productNames: Set<string>,
	log: Log
): PlannedAppBlock => {
	if (!SAFE_KEY.test(block._key ?? '')) {
		throw new Error(`${doc._id}: unexpected block _key ${JSON.stringify(block._key)}`)
	}
	const where = `${doc._id} (app ${lang}), block ${block._key}`
	const before: string[] = []
	const found: string[] = []
	for (const { _ref = '(no _ref)' } of block.list ?? []) {
		const name = names.get(_ref)
		before.push(name ?? _ref)
		if (name && productNames.has(name)) found.push(name)
		else log.warnings.push(`app ${where}: cannot resolve list ref ${_ref}, skipped`)
	}
	const after = unique(found).map((name): ProductReference => ({
		_type: 'product',
		_key: name,
		_ref: PRODUCT_PREFIX + name,
		_weak: true,
	}))
	const planned = { id: doc._id, lang, blockKey: block._key, before, after }

	// `setIfMissing` leaves an existing array alone, even an empty one
	if (block.products !== undefined && block.products !== null) {
		const existing = block.products.map(item => item._ref ?? '(no _ref)')
		if (existing.join() !== after.map(item => item._ref).join()) {
			log.warnings.push(`app ${where}: already has products that differ from \`list\`, left as is`)
		}
		return { ...planned, existing, changes: false }
	}
	if (!after.length) log.warnings.push(`app ${where}: nothing to set`)
	return { ...planned, changes: after.length > 0 }
}

const planApps = (input: MigrationInput, productNames: Set<string>, log: Log) => {
	const names = listNames(input.magazines)
	const blocks: PlannedAppBlock[] = []
	const patches: Mutation[] = []
	for (const doc of published(input.apps)) {
		const lang = toLang(doc.__i18n_lang)
		if (!lang) continue
		const planned = magazineBlocks(doc).map(block =>
			planAppBlock(doc, lang, block, names, productNames, log)
		)
		blocks.push(...planned)

		const changed = planned.filter(block => block.changes)
		if (!changed.length) continue
		if (!doc._rev) throw new Error(`${doc._id}: no _rev to guard the patch with`)
		const setIfMissing: AppPatch['setIfMissing'] = {}
		for (const { blockKey, after } of changed) {
			setIfMissing[`content[_key=="${blockKey}"].products`] = after
		}
		// one patch per document: a second one would fail its revision guard
		patches.push({ patch: { id: doc._id, ifRevisionID: doc._rev, setIfMissing } })
	}
	return { blocks, patches }
}

/** The published document on this id, which must be of the expected type */
const findTarget = (existing: ExistingDoc[], id: string, type: string) => {
	const found = existing.find(doc => doc._id === id)
	if (found && found._type !== type) {
		throw new Error(`${id} already exists with _type "${found._type}", expected "${type}"`)
	}
	return found
}

const toAction = (found: ExistingDoc | undefined, force: boolean): Action => {
	if (!found) return 'create'
	return force ? 'replace' : 'skip'
}

const checkSlug = (
	existing: ExistingDoc[],
	{ _id, _type, slug }: AttributeDocument | ProductDocument,
	log: Log
) => {
	for (const doc of published(existing)) {
		if (doc._id !== _id && doc._type === _type && doc.slug === slug.current) {
			log.warnings.push(`${doc._id} already uses the slug "${slug.current}" of ${_id}`)
		}
	}
}

// Products must never point to a value the attribute does not have
const checkExistingValues = (
	found: ExistingDoc | undefined,
	attribute: AttributeDocument,
	products: PlannedProduct[],
	force: boolean,
	log: Log
) => {
	if (!found) return
	const keys = found.valueKeys ?? []
	if (force) {
		const dropped = keys.filter(key => !attribute.values.some(value => value._key === key))
		if (dropped.length) {
			log.warnings.push(`--force removes values from ${ATTRIBUTE_ID}: ${dropped.join(', ')}`)
		}
		return
	}
	const missing = unique(
		products
			.filter(product => product.action !== 'skip')
			.flatMap(product => product.doc.attributes[0].values)
			.filter(key => !keys.includes(key))
	)
	if (missing.length) {
		throw new Error(
			`The existing ${ATTRIBUTE_ID} has no value with _key: ${missing.join(', ')}. ` +
			'Add it in the Studio (with exactly this _key) or run with --force'
		)
	}
}

const findDrafts = (input: MigrationInput, targets: string[], log: Log) => {
	const find = (documents: { _id: string }[]) =>
		documents.map(doc => doc._id).filter(isDraft).sort()
	const apps = find(input.apps)
	const magazines = find(input.magazines)
	const others = find(input.existing).filter(id => targets.includes(publishedId(id)))

	for (const id of apps) {
		log.warnings.push(
			`${id}: publishing a draft created before the migration removes \`products\``
		)
	}
	for (const id of magazines) {
		log.warnings.push(`${id}: unpublished changes are not migrated`)
	}
	for (const id of others) {
		log.warnings.push(`${id}: publishing this draft overwrites the migrated document`)
	}
	return [...apps, ...magazines, ...others]
}

export const planMigration = (
	input: MigrationInput,
	{ force }: { force: boolean }
): MigrationPlan => {
	const log: Log = { discrepancies: [], warnings: [] }
	if (force) {
		log.warnings.push(
			'--force: createOrReplace OVERWRITES attribute and products, every Studio edit in them is LOST'
		)
	}
	for (const doc of published(input.magazines)) {
		if (!doc.__i18n_lang) log.warnings.push(`${doc._id}: magazine with no language, not migrated`)
	}

	const sources = orderProducts(groupMagazines(input.magazines), input)
	if (!sources.length) throw new Error('No published ua/en magazine documents found')

	const existing = published(input.existing)
	const attributeDoc = buildAttribute(sources, log)
	const attributeFound = findTarget(existing, ATTRIBUTE_ID, 'attribute')
	const attribute = { action: toAction(attributeFound, force), doc: attributeDoc }
	checkSlug(input.existing, attributeDoc, log)

	const products = sources.map((source): PlannedProduct => {
		const product = buildProduct(source, log)
		const found = findTarget(existing, product.doc._id, 'product')
		checkSlug(input.existing, product.doc, log)
		return { ...product, action: toAction(found, force) }
	})
	checkExistingValues(attributeFound, attributeDoc, products, force, log)

	const app = planApps(input, new Set(sources.map(source => source.name)), log)
	const targets = [attributeDoc._id, ...products.map(product => product.doc._id)]
	const drafts = findDrafts(input, targets, log)

	// the attribute goes first: products reference it
	const creations = [attribute, ...products]
		.filter(item => item.action !== 'skip')
		.map(({ doc }): Mutation => {
			const document = doc as unknown as NewDocument
			return force ? { createOrReplace: document } : { createIfNotExists: document }
		})

	return {
		attribute,
		products,
		apps: app.blocks,
		drafts,
		...log,
		mutations: [...creations, ...app.patches],
	}
}

export interface GuardContext {
	/** Published `app` documents that may be patched */
	appIds: string[]
	/** Every fetched document, drafts included, to know what an id belongs to */
	documents: { _id: string, _type: string }[]
	force: boolean
}

export const buildGuardContext = (
	{ magazines, apps, existing }: MigrationInput,
	force: boolean
): GuardContext => ({
	appIds: published(apps).filter(doc => toLang(doc.__i18n_lang)).map(doc => doc._id),
	documents: [...magazines, ...apps, ...existing],
	force,
})

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value)

/** Why this mutation is not allowed, or `null` */
const findProblem = (mutation: unknown, { appIds, documents, force }: GuardContext) => {
	if (!isObject(mutation) || Object.keys(mutation).length !== 1) return 'not a single operation'
	const [[operation, body]] = Object.entries(mutation)
	if (!isObject(body)) return 'no operation body'

	// the published and the draft id are the same document
	const typesOf = (id: string) =>
		documents.filter(doc => publishedId(doc._id) === publishedId(id)).map(doc => doc._type)

	if (operation === 'createIfNotExists' || operation === 'createOrReplace') {
		const { _id, _type } = body
		if (typeof _id !== 'string' || typeof _type !== 'string') return 'no _id or _type'
		if (_type === 'magazine' || typesOf(_id).includes('magazine')) return 'targets a magazine'
		if (operation === 'createOrReplace' && !force) return 'createOrReplace without --force'
		const allowed =
			(_type === 'attribute' && _id === ATTRIBUTE_ID) ||
			(_type === 'product' && SAFE_PRODUCT_ID.test(_id))
		if (!allowed) return 'only attribute-color and product-* documents may be created'
		if (typesOf(_id).some(type => type !== _type)) return 'the id belongs to another type'
		return null
	}

	if (operation === 'patch') {
		const { id, ifRevisionID, setIfMissing, ...rest } = body
		if (typeof id === 'string' && typesOf(id).includes('magazine')) return 'targets a magazine'
		if (Object.keys(rest).length) return `operations not allowed: ${Object.keys(rest).join(', ')}`
		if (typeof id !== 'string' || isDraft(id) || !appIds.includes(id)) {
			return 'only a known published app document may be patched'
		}
		if (typesOf(id).some(type => type !== 'app')) return 'the id belongs to another type'
		if (typeof ifRevisionID !== 'string' || !ifRevisionID) return 'no revision guard'
		if (!isObject(setIfMissing) || !Object.keys(setIfMissing).length) return 'no setIfMissing'
		if (!Object.keys(setIfMissing).every(path => PRODUCTS_PATH.test(path))) {
			return 'only content[_key=="..."].products may be set'
		}
		return null
	}

	return `operation "${operation}" is not allowed`
}

/** Allow-list for the final mutation list. Throws before anything can be written. */
export const assertSafeMutations = (mutations: Mutation[], context: GuardContext) => {
	for (const mutation of mutations) {
		const problem = findProblem(mutation, context)
		if (problem) {
			throw new Error(`Unsafe mutation, ${problem}: ${JSON.stringify(mutation)?.slice(0, 300)}`)
		}
	}
}
