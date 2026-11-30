import { describe, expect, it } from 'vitest'
import { COLOR_MAP, getColor } from './colorMap'
import { assertSafeMutations, buildGuardContext, planMigration, targetIds } from './planMigration'
import type { AppDoc, ExistingDoc, MagazineDoc, MigrationInput, Mutation } from './planMigration'

const image = (id: string, key?: string) => ({
	...(key && { _key: key }),
	_type: 'image',
	asset: { _type: 'reference', _ref: `image-${id}-100x100-png` },
})

const colorItem = (color: string, extra: Record<string, unknown> = {}) => ({
	_key: `key-${color}`,
	_type: 'colorMagazine',
	color,
	price: 690,
	sku: 7001,
	isProductActive: true,
	gallery: [image(`${color}1`, 'g1')],
	...extra,
})

const magazine = (
	name: string,
	lang: string,
	extra: Record<string, unknown> = {}
): MagazineDoc => ({
	_id: lang === 'ua' ? `id-${name}` : `id-${name}__i18n_${lang}`,
	_type: 'magazine',
	__i18n_lang: lang,
	name,
	colorTitle: lang === 'ua' ? 'Оберіть колір' : 'pick your color',
	button: `button ${lang}`,
	info: { size: `size ${lang}` },
	description: [{ _key: 'd1', _type: 'block', children: [] }],
	metaTags: { _type: 'metaTags', title: name, description: 'text', image: image('meta') },
	svg: image(`svg-${lang}`),
	home_image: image(`home-${lang}`),
	colorMagazines: [colorItem('Black'), colorItem('Olive')],
	...extra,
})

const listRef = (id: string, key = id) => ({ _key: key, _ref: id, _type: 'magazine', _weak: true })

const app = (lang: string, refs: string[], extra: Record<string, unknown> = {}): AppDoc => ({
	_id: lang === 'ua' ? 'app' : `app__i18n_${lang}`,
	_type: 'app',
	_rev: `rev-${lang}`,
	__i18n_lang: lang,
	content: [
		{ _key: 'intro1', _type: 'intro' },
		{ _key: 'mags1', _type: 'magazines', list: refs.map(id => listRef(id)) },
	],
	...extra,
})

const input = (overrides: Partial<MigrationInput> = {}): MigrationInput => ({
	magazines: [
		magazine('ak30', 'ua'),
		magazine('ak30', 'en'),
		magazine('ar30', 'ua', { colorMagazines: [colorItem('Tan'), colorItem('Black')] }),
		magazine('ar30', 'en', { colorMagazines: [colorItem('Tan'), colorItem('Black')] }),
	],
	apps: [
		app('ua', ['id-ar30', 'id-ak30']),
		// the en list points at a ua id too
		app('en', ['id-ar30', 'id-ak30__i18n_en']),
	],
	existing: [],
	...overrides,
})

const plan = (overrides: Partial<MigrationInput> = {}, force = false) =>
	planMigration(input(overrides), { force })

const productOf = (result: ReturnType<typeof planMigration>, name: string) => {
	const found = result.products.find(product => product.name === name)
	if (!found) throw new Error(`no product ${name}`)
	return found
}

const single = (ua: Record<string, unknown>, en?: Record<string, unknown>) =>
	plan({
		magazines: [magazine('ak30', 'ua', ua), ...(en ? [magazine('ak30', 'en', en)] : [])],
		apps: [],
	})

describe('colorMap', () => {
	it('has exactly the agreed values', () => {
		expect(COLOR_MAP).toEqual({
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
			Random: { color: '#060606' },
		})
	})

	it('throws on an unknown color, including object prototype names', () => {
		expect(() => getColor('Green')).toThrow(/Unknown color "Green"/)
		expect(() => getColor('black')).toThrow(/Unknown color/)
		expect(() => getColor('constructor')).toThrow(/Unknown color/)
	})
})

describe('planMigration: attribute', () => {
	it('builds attribute-color with values ordered by the ua app list, then by name', () => {
		const result = plan({
			magazines: [
				magazine('zz', 'ua', { colorMagazines: [colorItem('Pink')] }),
				magazine('aa', 'ua', { colorMagazines: [colorItem('Black/Red'), colorItem('Black')] }),
				magazine('ak30', 'ua', { colorMagazines: [colorItem('Black'), colorItem('Olive')] }),
				magazine('ar30', 'ua', { colorMagazines: [colorItem('Tan'), colorItem('Black')] }),
			],
			apps: [app('ua', ['id-ar30', 'id-ak30'])],
		})

		expect(result.attribute.action).toBe('create')
		expect(result.products.map(product => product.name)).toEqual(['ar30', 'ak30', 'aa', 'zz'])
		expect(result.attribute.doc).toEqual({
			_id: 'attribute-color',
			_type: 'attribute',
			title: 'Color',
			slug: { _type: 'slug', current: 'color' },
			displayType: 'color',
			selectTitle: { ua: 'Оберіть колір' },
			cardTitle: { ua: 'Доступно в кольорах', en: 'Available in colors' },
			values: [
				{ _type: 'attributeValue', _key: 'tan', slug: 'tan', label: { ua: 'Tan', en: 'Tan' }, color: '#756851' },
				{ _type: 'attributeValue', _key: 'black', slug: 'black', label: { ua: 'Black', en: 'Black' }, color: '#222222' },
				{ _type: 'attributeValue', _key: 'olive', slug: 'olive', label: { ua: 'Olive', en: 'Olive' }, color: '#3e4d38' },
				{
					_type: 'attributeValue',
					_key: 'black-red',
					slug: 'black-red',
					label: { ua: 'Black/Red', en: 'Black/Red' },
					color: '#222222',
					accentColor: '#FF3333',
				},
				{ _type: 'attributeValue', _key: 'pink', slug: 'pink', label: { ua: 'Pink', en: 'Pink' }, color: '#cf4a7f' },
			],
		})
	})

	it('takes selectTitle from colorTitle and logs products that differ', () => {
		const result = plan({
			magazines: [
				...input().magazines.slice(0, 2),
				magazine('ar30', 'ua', { colorTitle: 'Колір' }),
				magazine('ar30', 'en'),
			],
		})

		// ar30 is first in the ua app list
		expect(result.attribute.doc.selectTitle).toEqual({ ua: 'Колір', en: 'pick your color' })
		expect(result.discrepancies).toContainEqual(expect.stringMatching(/colorTitle \(ua\).*ak30.*Оберіть колір/))
	})

	it('throws on an unknown color: nothing is planned', () => {
		expect(() => single({ colorMagazines: [colorItem('Green')] })).toThrow(/Unknown color "Green"/)
	})

	it('throws when the existing attribute lacks a value a new product needs', () => {
		const existing: ExistingDoc[] = [
			{ _id: 'attribute-color', _type: 'attribute', slug: 'color', valueKeys: ['black'] },
		]
		expect(() => plan({ existing })).toThrow(/attribute-color has no value.*tan/)
		// --force replaces the attribute, so the values will be there
		expect(plan({ existing }, true).attribute.action).toBe('replace')
	})

	it('warns about values --force would drop', () => {
		const existing: ExistingDoc[] = [
			{ _id: 'attribute-color', _type: 'attribute', slug: 'color', valueKeys: ['custom'] },
		]
		expect(plan({ existing }, true).warnings).toContainEqual(expect.stringMatching(/removes values.*custom/))
	})
})

describe('planMigration: source documents', () => {
	it('ignores drafts and pl documents', () => {
		const result = plan({
			magazines: [
				...input().magazines,
				{ ...magazine('ak30', 'ua', { button: 'draft' }), _id: 'drafts.id-ak30' },
				magazine('ak30', 'pl', { colorMagazines: [colorItem('FDE')] }),
				magazine('only-pl', 'pl'),
			],
		})

		expect(result.products.map(product => product.name)).toEqual(['ar30', 'ak30'])
		expect(productOf(result, 'ak30').doc.ua?.button).toBe('button ua')
		expect(result.attribute.doc.values.map(value => value._key)).not.toContain('fde')
	})

	it('warns about a published magazine without a language', () => {
		const result = plan({
			magazines: [...input().magazines, magazine('lost', 'ua', { __i18n_lang: undefined })],
		})
		expect(result.warnings).toContainEqual(expect.stringMatching(/id-lost.*no language/))
	})

	it('throws on two documents with the same name and language', () => {
		const magazines = [...input().magazines, { ...magazine('ak30', 'ua'), _id: 'other' }]
		expect(() => plan({ magazines })).toThrow(/ak30.*ua.*id-ak30.*other/)
	})

	it.each([undefined, '', 'AK30', 'ak 30', 'ak.30', 'ak/30', ' ak30'])(
		'throws on the unsafe name %j',
		name => {
			expect(() => plan({ magazines: [magazine('x', 'ua', { name })], apps: [] })).toThrow(/name/)
		}
	)

	it('throws when there is no ua or en magazine at all', () => {
		expect(() => plan({ magazines: [magazine('ak30', 'pl')] })).toThrow(/No published ua\/en magazine/)
	})
})

describe('planMigration: product document', () => {
	it('writes the agreed shape', () => {
		const doc = productOf(plan(), 'ak30').doc
		const attribute = { _type: 'reference', _ref: 'attribute-color' }

		expect(doc).toEqual({
			_id: 'product-ak30',
			_type: 'product',
			slug: { _type: 'slug', current: 'ak30' },
			svg: image('svg-ua'),
			home_image: image('home-ua'),
			ua: { info: { size: 'size ua' }, description: [{ _key: 'd1', _type: 'block', children: [] }], button: 'button ua' },
			en: { info: { size: 'size en' }, description: [{ _key: 'd1', _type: 'block', children: [] }], button: 'button en' },
			metaTags: {
				ua: { _type: 'metaTags', title: 'ak30', description: 'text', image: image('meta') },
				en: { _type: 'metaTags', title: 'ak30', description: 'text', image: image('meta') },
			},
			attributes: [
				{ _type: 'productAttribute', _key: 'color', attribute, values: ['black', 'olive'] },
			],
			variants: ['black', 'olive'].map(slug => ({
				_type: 'variant',
				_key: slug,
				options: [{ _type: 'variantOption', _key: 'color', attribute, valueKey: slug }],
				price: 690,
				sku: '7001',
				inStock: true,
				gallery: [image(`${slug === 'black' ? 'Black' : 'Olive'}1`, 'g1')],
			})),
		})
	})

	it('falls back to en for neutral fields and copies gallery_list to bottomGallery', () => {
		const gallery = [{ ...image('bottom', 'b1'), hotspot: { x: 0.5 }, crop: { top: 0.1 } }]
		const result = single(
			{ svg: undefined, home_image: undefined, gallery_list: [] },
			{ home_image: undefined, gallery_list: gallery }
		)
		const product = productOf(result, 'ak30')

		expect(product.doc.svg).toEqual(image('svg-en'))
		expect(product.doc).not.toHaveProperty('home_image')
		expect(product.doc.bottomGallery).toEqual(gallery)
		expect(product.sources).toEqual({ svg: 'en', bottomGallery: 'en' })
	})

	it('omits an empty gallery_list in both versions', () => {
		const doc = productOf(single({ gallery_list: [] }, { gallery_list: [] }), 'ak30').doc
		expect(doc).not.toHaveProperty('bottomGallery')
	})

	it('omits sku and gallery when absent, and reads inStock as a boolean', () => {
		const doc = productOf(
			single({
				colorMagazines: [
					colorItem('Black', { sku: undefined, gallery: [], isProductActive: undefined }),
				],
			}),
			'ak30'
		).doc

		expect(doc.variants[0]).not.toHaveProperty('sku')
		expect(doc.variants[0]).not.toHaveProperty('gallery')
		expect(doc.variants[0].inStock).toBe(false)
	})

	it.each([undefined, 0, -1])('warns about the price %j', price => {
		const result = single({ colorMagazines: [colorItem('Black', { price })] })
		expect(result.warnings).toContainEqual(expect.stringMatching(/ak30.*black.*price/))
	})

	it('takes variants from en only when there is no ua document', () => {
		const result = plan({ magazines: [magazine('ak30', 'en')], apps: [] })
		const product = productOf(result, 'ak30')

		expect(product.doc.variants.map(variant => variant._key)).toEqual(['black', 'olive'])
		expect(product.doc).not.toHaveProperty('ua')
		expect(product.languages).toEqual(['en'])
		expect(result.warnings).toContainEqual(expect.stringMatching(/ak30.*no ua/))
	})

	it('warns when en is missing', () => {
		expect(single({}).warnings).toContainEqual(expect.stringMatching(/ak30.*no en/))
	})

	it('does not use en variants when ua has none', () => {
		expect(() => single({ colorMagazines: [] }, {})).toThrow(/ak30.*no color/)
	})

	it.each(['title', 'description', 'image'])('omits metaTags without %s and warns', field => {
		const metaTags = { _type: 'metaTags', title: 't', description: 'd', image: image('m'), [field]: undefined }
		const result = single({ metaTags }, {})

		expect(productOf(result, 'ak30').doc.metaTags).toEqual({
			en: expect.objectContaining({ title: 'ak30' }),
		})
		expect(result.warnings).toContainEqual(expect.stringMatching(/ak30.*metaTags \(ua\)/))
	})

	it('omits metaTags completely when neither version has them', () => {
		const result = single({ metaTags: undefined }, { metaTags: undefined })
		expect(productOf(result, 'ak30').doc).not.toHaveProperty('metaTags')
	})

	it('throws on a duplicate color', () => {
		expect(() => single({ colorMagazines: [colorItem('Black'), colorItem('Black')] }))
			.toThrow(/ak30.*Black.*twice/)
	})

	it('throws on a missing color', () => {
		expect(() => single({ colorMagazines: [colorItem('Black', { color: undefined })] }))
			.toThrow(/ak30.*without a color/)
	})

	it('throws on an array item without _key', () => {
		expect(() => single({ gallery_list: [image('x')] })).toThrow(/ak30.*bottomGallery.*_key/)
		expect(() => single({ description: [{ _type: 'block' }] })).toThrow(/ak30.*description.*_key/)
		expect(() => single({ colorMagazines: [colorItem('Black', { gallery: [image('x')] })] }))
			.toThrow(/ak30.*gallery.*_key/)
	})

	it('logs every ua/en discrepancy', () => {
		const result = single(
			{ colorMagazines: [colorItem('Black'), colorItem('Olive')] },
			{
				colorMagazines: [
					colorItem('Black', { price: 1, sku: 2, isProductActive: false, gallery: [] }),
					colorItem('Tan'),
				],
			}
		)

		expect(result.discrepancies).toEqual([
			'ak30: color "Olive" only in ua',
			'ak30: color "Tan" only in en',
			'ak30 "Black": price ua=690 en=1',
			'ak30 "Black": sku ua=7001 en=2',
			'ak30 "Black": isProductActive ua=true en=false',
			'ak30 "Black": gallery differs ua=[image-Black1-100x100-png] en=[]',
		])
		// ua wins, and an en-only color never gets into the data
		expect(productOf(result, 'ak30').doc.variants.map(variant => variant.price)).toEqual([690, 690])
		expect(result.attribute.doc.values.map(value => value._key)).toEqual(['black', 'olive'])
	})
})

describe('planMigration: app', () => {
	const products = (names: string[]) =>
		names.map(name => ({ _type: 'product', _key: name, _ref: `product-${name}`, _weak: true }))
	const appPatches = (mutations: Mutation[]) =>
		mutations.flatMap(mutation => ('patch' in mutation ? [mutation.patch] : []))

	it('sets products in the order of list, resolving en lists through all magazines', () => {
		expect(appPatches(plan().mutations)).toEqual(
			['ua', 'en'].map(lang => ({
				id: lang === 'ua' ? 'app' : 'app__i18n_en',
				ifRevisionID: `rev-${lang}`,
				setIfMissing: { 'content[_key=="mags1"].products': products(['ar30', 'ak30']) },
			}))
		)
	})

	it('resolves names through pl documents and deduplicates', () => {
		const result = plan({
			magazines: [...input().magazines, magazine('ar30', 'pl')],
			apps: [app('ua', ['id-ar30__i18n_pl', 'id-ar30', 'id-ak30'])],
		})
		expect(appPatches(result.mutations)[0].setIfMissing).toEqual({
			'content[_key=="mags1"].products': products(['ar30', 'ak30']),
		})
	})

	it('warns and skips unresolvable refs', () => {
		const result = plan({
			magazines: [...input().magazines, magazine('only-pl', 'pl')],
			apps: [app('ua', ['gone', 'id-only-pl__i18n_pl', 'id-ak30'])],
		})

		expect(appPatches(result.mutations)[0].setIfMissing).toEqual({
			'content[_key=="mags1"].products': products(['ak30']),
		})
		expect(result.warnings).toContainEqual(expect.stringMatching(/app .*gone/))
		expect(result.warnings).toContainEqual(expect.stringMatching(/app .*id-only-pl__i18n_pl/))
	})

	it('does not touch pl or draft app documents', () => {
		const result = plan({
			apps: [
				app('pl', ['id-ak30']),
				app('ua', ['id-ak30'], { _id: 'drafts.app' }),
			],
		})
		expect(appPatches(result.mutations)).toEqual([])
		expect(result.apps).toEqual([])
	})

	it('does not mutate a block that already has products, even an empty array', () => {
		const withProducts = (value: unknown[]) =>
			app('ua', ['id-ak30'], {
				content: [{ _key: 'mags1', _type: 'magazines', list: [listRef('id-ak30')], products: value }],
			})

		expect(appPatches(plan({ apps: [withProducts([])] }).mutations)).toEqual([])
		const result = plan({ apps: [withProducts(products(['ar30']))] })
		expect(appPatches(result.mutations)).toEqual([])
		expect(result.apps[0]).toMatchObject({ existing: ['product-ar30'], changes: false })
		expect(result.warnings).toContainEqual(expect.stringMatching(/app .*already has products.*differ/))
	})

	it('puts every block of one document into a single patch', () => {
		const block = (_key: string, id: string) => ({ _key, _type: 'magazines', list: [listRef(id)] })
		const result = plan({
			apps: [app('ua', [], { content: [block('one', 'id-ak30'), block('two', 'id-ar30')] })],
		})

		expect(appPatches(result.mutations)).toEqual([{
			id: 'app',
			ifRevisionID: 'rev-ua',
			setIfMissing: {
				'content[_key=="one"].products': products(['ak30']),
				'content[_key=="two"].products': products(['ar30']),
			},
		}])
	})

	it('does not set an empty list', () => {
		const result = plan({ apps: [app('ua', ['gone'])] })
		expect(appPatches(result.mutations)).toEqual([])
		expect(result.warnings).toContainEqual(expect.stringMatching(/app .*nothing to set/))
	})

	it('throws on a block key that cannot be put into a patch path', () => {
		const content = [{ _key: 'a"]', _type: 'magazines', list: [listRef('id-ak30')] }]
		expect(() => plan({ apps: [app('ua', [], { content })] })).toThrow(/_key/)
	})
})

// What the dataset looks like after the transaction
const applied = (before: MigrationInput, mutations: Mutation[]): MigrationInput => {
	const apps = structuredClone(before.apps)
	const existing: ExistingDoc[] = [...before.existing]
	for (const mutation of mutations) {
		if ('patch' in mutation) {
			const doc = apps.find(item => item._id === mutation.patch.id)!
			for (const [path, value] of Object.entries(mutation.patch.setIfMissing)) {
				const key = /_key=="(.+)"/.exec(path)![1]
				const block = doc.content!.find(item => item._key === key)!
				block.products ??= value
			}
		} else {
			const doc = 'createIfNotExists' in mutation ? mutation.createIfNotExists : mutation.createOrReplace
			existing.push({
				_id: doc._id,
				_type: doc._type,
				slug: (doc.slug as { current: string }).current,
				valueKeys: (doc.values as { _key: string }[] | undefined)?.map(value => value._key),
			})
		}
	}
	return { ...before, apps, existing }
}

describe('planMigration: idempotency', () => {
	it('creates the attribute first, then the products, then patches app', () => {
		expect(
			plan().mutations.map(mutation =>
				'patch' in mutation ? `patch ${mutation.patch.id}` : Object.entries(mutation).map(
					([operation, doc]) => `${operation} ${(doc as { _id: string })._id}`
				)[0]
			)
		).toEqual([
			'createIfNotExists attribute-color',
			'createIfNotExists product-ar30',
			'createIfNotExists product-ak30',
			'patch app',
			'patch app__i18n_en',
		])
	})

	it('plans exactly 0 mutations on the second run', () => {
		const second = planMigration(applied(input(), plan().mutations), { force: false })

		expect(second.mutations).toEqual([])
		expect(second.attribute.action).toBe('skip')
		expect(second.products.map(product => product.action)).toEqual(['skip', 'skip'])
	})

	it('replaces attribute and products with --force, and leaves a filled app alone', () => {
		const second = planMigration(applied(input(), plan().mutations), { force: true })

		expect(second.mutations.map(mutation => Object.keys(mutation)[0])).toEqual([
			'createOrReplace', 'createOrReplace', 'createOrReplace',
		])
		expect(second.products.map(product => product.action)).toEqual(['replace', 'replace'])
		expect(second.warnings[0]).toMatch(/--force.*OVERWRITES.*Studio/)
	})

	it('throws when a target id is taken by another type', () => {
		const existing: ExistingDoc[] = [{ _id: 'product-ak30', _type: 'magazine' }]
		expect(() => plan({ existing })).toThrow(/product-ak30.*magazine/)
	})

	it('warns about another document with the same slug', () => {
		const existing: ExistingDoc[] = [{ _id: 'manual', _type: 'product', slug: 'ak30' }]
		expect(plan({ existing }).warnings).toContainEqual(expect.stringMatching(/manual.*slug "ak30"/))
	})
})

describe('planMigration: drafts', () => {
	it('reports drafts of app, magazine and target ids', () => {
		const result = plan({
			magazines: [...input().magazines, { ...magazine('ak30', 'ua'), _id: 'drafts.id-ak30' }],
			apps: [...input().apps, { ...app('ua', []), _id: 'drafts.app' }],
			existing: [
				{ _id: 'drafts.product-ak30', _type: 'product', slug: 'ak30' },
				{ _id: 'drafts.attribute-color', _type: 'attribute', slug: 'color' },
				{ _id: 'drafts.unrelated', _type: 'product', slug: 'other' },
			],
		})

		expect(result.drafts).toEqual([
			'drafts.app',
			'drafts.id-ak30',
			'drafts.attribute-color',
			'drafts.product-ak30',
		])
		expect(result.warnings).toContainEqual(expect.stringMatching(/drafts\.app.*removes `products`/))
		// drafts neither count as existing documents nor get patched
		expect(productOf(result, 'ak30').action).toBe('create')
		expect(result.warnings.join()).not.toMatch(/same slug/)
	})
})

describe('targetIds', () => {
	it('lists the ids the migration may create, and their drafts', () => {
		const ids = targetIds([...input().magazines, magazine('only-pl', 'pl')])
		expect(ids).toEqual([
			'attribute-color', 'product-ak30', 'product-ar30',
			'drafts.attribute-color', 'drafts.product-ak30', 'drafts.product-ar30',
		])
	})
})

describe('assertSafeMutations', () => {
	const context = {
		appIds: ['app', 'app__i18n_en'],
		documents: [
			{ _id: 'mag1', _type: 'magazine' },
			{ _id: 'drafts.mag2', _type: 'magazine' },
			// a magazine that happens to sit on a target id
			{ _id: 'product-mag', _type: 'magazine' },
			{ _id: 'app', _type: 'app' },
			{ _id: 'product-other', _type: 'basket' },
		],
		force: false,
	}
	const guard = (mutation: unknown, force = false) => () =>
		assertSafeMutations([mutation] as Mutation[], { ...context, force })
	const create = (_type: string, _id: string) => ({ createIfNotExists: { _type, _id } })
	const patch = (id: string, extra: Record<string, unknown> = {}) => ({
		patch: { id, ifRevisionID: 'r', setIfMissing: { 'content[_key=="abc"].products': [] }, ...extra },
	})

	it('accepts the plan', () => {
		const result = plan()
		expect(() => assertSafeMutations(result.mutations, buildGuardContext(input(), false))).not.toThrow()
		const forced = plan({}, true)
		expect(() => assertSafeMutations(forced.mutations, buildGuardContext(input(), true))).not.toThrow()
	})

	it('allows only published ua/en app documents in the context', () => {
		const apps = [...input().apps, app('pl', []), { ...app('ua', []), _id: 'drafts.app' }]
		expect(buildGuardContext(input({ apps }), false).appIds).toEqual(['app', 'app__i18n_en'])
	})

	it('accepts allowed mutations', () => {
		expect(guard(create('attribute', 'attribute-color'))).not.toThrow()
		expect(guard(create('product', 'product-ak30_pnk'))).not.toThrow()
		expect(guard(patch('app'))).not.toThrow()
		expect(guard({ createOrReplace: { _type: 'product', _id: 'product-ak30' } }, true)).not.toThrow()
	})

	it.each([
		['create of type magazine', create('magazine', 'product-ak30')],
		['replace of type magazine', { createOrReplace: { _type: 'magazine', _id: 'x' } }],
		['product over a magazine id', create('product', 'mag1')],
		['product over a magazine on a target id', create('product', 'product-mag')],
		['patch of a magazine', patch('mag1')],
		['patch of a magazine draft', patch('drafts.mag1')],
		['patch of the published id of a draft-only magazine', patch('mag2')],
		['patch of a draft magazine id', patch('drafts.mag2')],
	])('throws on %s and names magazine', (_, mutation) => {
		expect(guard(mutation, true)).toThrow(/magazine/)
	})

	it('throws on a magazine even if it is listed as an app id', () => {
		expect(() => assertSafeMutations(
			[patch('mag1')] as Mutation[],
			{ ...context, appIds: ['mag1'] }
		)).toThrow(/magazine/)
	})

	it.each([
		['another type', create('basket', 'product-x')],
		['an attribute with another id', create('attribute', 'attribute-size')],
		['a product with the attribute id', create('product', 'attribute-color')],
		['an attribute with a product id', create('attribute', 'product-x')],
		['a product id without the prefix', create('product', 'x')],
		['a bare prefix', create('product', 'product-')],
		['a draft product', create('product', 'drafts.product-x')],
		['a dotted id', create('product', 'product-x.y')],
		['a create without an id', { createIfNotExists: { _type: 'product' } }],
		['a create over another type', create('product', 'product-other')],
		['createOrReplace without --force', { createOrReplace: { _type: 'product', _id: 'product-x' } }],
		['a plain create', { create: { _type: 'product', _id: 'product-x' } }],
		['a delete', { delete: { id: 'product-x' } }],
		['two operations in one', { ...create('product', 'product-x'), delete: { id: 'app' } }],
		['an empty mutation', {}],
		['null', null],
		['a patch of an unknown id', patch('app__i18n_pl')],
		['a patch of an app draft', patch('drafts.app')],
		['a patch of a product', patch('product-x')],
		['a patch by query', { patch: { query: '*', setIfMissing: { 'content[_key=="a"].products': [] } } }],
		['a patch with a query next to the id', patch('app', { query: '*' })],
		['set', patch('app', { set: { title: 'x' } })],
		['unset', patch('app', { unset: ['content'] })],
		['insert', patch('app', { insert: {} })],
		['no revision guard', patch('app', { ifRevisionID: undefined })],
		['an empty setIfMissing', patch('app', { setIfMissing: {} })],
		['no setIfMissing', patch('app', { setIfMissing: undefined })],
		['the list path', patch('app', { setIfMissing: { 'content[_key=="a"].list': [] } })],
		['the content path', patch('app', { setIfMissing: { content: [] } })],
		['a deeper path', patch('app', { setIfMissing: { 'content[_key=="a"].products[0]': {} } })],
		['a wildcard path', patch('app', { setIfMissing: { 'content[_type=="magazines"].products': [] } })],
		['one good and one bad path', patch('app', {
			setIfMissing: { 'content[_key=="a"].products': [], title: 'x' },
		})],
	])('throws on %s', (_, mutation) => {
		expect(guard(mutation)).toThrow(/Unsafe mutation/)
	})

	it('checks every mutation of the list', () => {
		expect(() => assertSafeMutations(
			[create('product', 'product-a'), patch('mag1')] as Mutation[],
			context
		)).toThrow(/magazine/)
	})
})
