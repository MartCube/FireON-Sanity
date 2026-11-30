import { describe, expect, it, vi } from 'vitest'
import { assertFlagsAfterSeparator, parseArgs } from './cliArgs'
import type { AppDoc, MagazineDoc, Mutation } from './planMigration'
import { runMigration } from './runMigration'

const SCRIPT = '/work/FireOn-Sanity/migrations/magazines-to-products.ts'
const argv = (...flags: string[]) => ['/usr/local/bin/node', SCRIPT, ...flags]
const parent = (rest: string) =>
	`node /work/node_modules/.bin/../sanity/bin/sanity exec migrations/magazines-to-products.ts ${rest}`

describe('parseArgs', () => {
	it('reads the flags after the script path', () => {
		expect(parseArgs(argv())).toEqual({ dryRun: false, force: false, verbose: false })
		expect(parseArgs(argv('--dry-run'))).toEqual({ dryRun: true, force: false, verbose: false })
		expect(parseArgs(argv('--force', '--verbose', '--dry-run')))
			.toEqual({ dryRun: true, force: true, verbose: true })
	})

	it('finds them whatever comes before the script, and skips a literal --', () => {
		expect(parseArgs(['node', '-r', 'esbuild.js', SCRIPT, '--', '--dry-run']).dryRun).toBe(true)
	})

	it.each(['--dryrun', '--dry-run=false', '--dry-run=true', '-n', 'dry-run', '—dry-run', '--Force', ''])(
		'throws on %j',
		flag => {
			expect(() => parseArgs(argv('--dry-run', flag))).toThrow(/Unknown argument/)
		}
	)

	it('throws when the script path is not in argv', () => {
		expect(() => parseArgs(['node', '--dry-run'])).toThrow(/script path/)
	})
})

describe('assertFlagsAfterSeparator', () => {
	it.each([
		'--with-user-token',
		'--with-user-token -- --dry-run',
		'--with-user-token -- --force --verbose',
		'--debug --mock-browser-env -- --dry-run',
		'-- --anything-is-checked-by-parseArgs',
		'',
	])('accepts %j', rest => {
		expect(() => assertFlagsAfterSeparator(parent(rest))).not.toThrow()
	})

	it.each([
		'--with-user-token --dry-run',
		'--dry-run --with-user-token',
		'--with-user-token --force -- --dry-run',
		'--with-user-token dry-run',
		'--with-user-token —dry-run',
		'--with-user-token —- --dry-run',
		'--dryrun',
	])('throws on %j, which sanity exec would silently drop', rest => {
		expect(() => assertFlagsAfterSeparator(parent(rest))).toThrow(/after `--`/)
	})

	it('accepts exec flags before the script', () => {
		expect(() => assertFlagsAfterSeparator(
			'node sanity exec --with-user-token migrations/magazines-to-products.ts -- --dry-run'
		)).not.toThrow()
	})

	it('throws when the parent is not `sanity exec`', () => {
		expect(() => assertFlagsAfterSeparator('-zsh')).toThrow(/sanity exec/)
	})
})

const image = { _type: 'image', asset: { _type: 'reference', _ref: 'image-a-1x1-png' } }
const magazine: MagazineDoc = {
	_id: 'mag1',
	_type: 'magazine',
	__i18n_lang: 'ua',
	name: 'ak30',
	colorTitle: 'Колір',
	svg: image,
	colorMagazines: [{ _key: 'c1', color: 'Black', price: 1, gallery: [{ _key: 'g', ...image }] }],
}
const appDoc: AppDoc = {
	_id: 'app',
	_type: 'app',
	_rev: 'r1',
	__i18n_lang: 'ua',
	content: [{ _key: 'm1', _type: 'magazines', list: [{ _key: 'l', _ref: 'mag1' }] }],
}

const setup = (flags: string[], { hasToken = true, existing = [] as unknown[] } = {}) => {
	const output: string[] = []
	const commit = vi.fn(async (_mutations: Mutation[]) => ({ transactionId: 'trx1' }))
	const fetch = vi.fn(async (query: string, _params?: Record<string, unknown>) => {
		if (query.includes('"magazine"')) return [magazine]
		if (query.includes('"app"')) return [appDoc]
		return existing
	})
	const run = () => runMigration({
		argv: argv(...flags),
		parentCommand: parent(`--with-user-token -- ${flags.join(' ')}`),
		projectId: 'okruw9dl',
		dataset: 'production',
		hasToken,
		fetch: fetch as <T>(query: string, params?: Record<string, unknown>) => Promise<T>,
		commit,
		log: line => output.push(line),
	})
	return { run, commit, fetch, output: () => output.join('\n') }
}

describe('runMigration', () => {
	it('prints the plan and commits nothing on --dry-run', async () => {
		const { run, commit, output } = setup(['--dry-run'])
		await run()

		expect(commit).not.toHaveBeenCalled()
		expect(output().split('\n').slice(0, 4)).toEqual([
			'mode:      DRY RUN (nothing will be written)',
			'projectId: okruw9dl',
			'dataset:   production',
			'flags:     --dry-run',
		])
		expect(output()).toMatch(/attribute-color: create/)
		expect(output()).toMatch(/black +Black +#222222/)
		expect(output()).toMatch(/product-ak30: create/)
		expect(output()).toMatch(/svg: ua \| home_image: - \| bottomGallery: -/)
		expect(output()).toMatch(/black +1 +- +no +1/)
		expect(output()).toMatch(/before \(list\): ak30/)
		expect(output()).toMatch(/after \(products\): product-ak30/)
		expect(output()).not.toMatch(/"createIfNotExists"/)
		expect(output().split('\n').pop()).toBe('Mutations: 3')
	})

	it('prints full document JSON with --verbose', async () => {
		const { run, output } = setup(['--dry-run', '--verbose'])
		await run()

		expect(output()).toMatch(/"_id": "product-ak30"/)
		expect(output()).toMatch(/"_id": "attribute-color"/)
		expect(output().split('\n').pop()).toBe('Mutations: 3')
	})

	it('commits the whole list once on a real run', async () => {
		const { run, commit, output } = setup([])
		await run()

		expect(commit).toHaveBeenCalledTimes(1)
		expect(commit.mock.calls[0][0].map(mutation => Object.keys(mutation)[0]))
			.toEqual(['createIfNotExists', 'createIfNotExists', 'patch'])
		expect(output()).toMatch(/^mode: +REAL/)
		expect(output()).toMatch(/flags: +\(none\)/)
		expect(output()).toMatch(/Committed transaction trx1/)
	})

	it('warns about --force in the header, before the plan', async () => {
		const { run, output } = setup(['--dry-run', '--force'])
		await run()

		expect(output().split('\n')[4]).toMatch(/!!! --force.*OVERWRITES.*Studio edits/)
	})

	it('asks for target ids and their drafts', async () => {
		const { run, fetch } = setup(['--dry-run'])
		await run()

		expect(fetch.mock.calls[2][1]).toEqual({
			ids: ['attribute-color', 'product-ak30', 'drafts.attribute-color', 'drafts.product-ak30'],
		})
	})

	it('says that drafts need a token when there is none', async () => {
		const without = setup(['--dry-run'], { hasToken: false })
		await without.run()
		expect(without.output()).toMatch(/draft check needs --with-user-token/)

		const withToken = setup(['--dry-run'])
		await withToken.run()
		expect(withToken.output()).not.toMatch(/draft check needs/)
		expect(withToken.output()).toMatch(/Drafts: none/)
	})

	it.each([['--dryrun'], ['--dry-run', '--yes']])('fetches and writes nothing on %j', async (...flags) => {
		const { run, commit, fetch } = setup(flags)

		await expect(run()).rejects.toThrow(/Unknown argument/)
		expect(fetch).not.toHaveBeenCalled()
		expect(commit).not.toHaveBeenCalled()
	})

	it('commits nothing when a flag was given before --', async () => {
		const { commit, fetch } = setup([])
		await expect(runMigration({
			argv: argv(),
			parentCommand: parent('--with-user-token --dry-run'),
			projectId: 'p',
			dataset: 'd',
			hasToken: true,
			fetch: fetch as <T>(query: string, params?: Record<string, unknown>) => Promise<T>,
			commit,
			log: vi.fn(),
		})).rejects.toThrow(/after `--`/)
		expect(commit).not.toHaveBeenCalled()
	})

	it('guards in dry-run too', async () => {
		// an app document sitting where the guard expects a magazine
		const existing = [{ _id: 'app', _type: 'magazine' }]
		for (const flags of [['--dry-run'], []]) {
			const { run, commit } = setup(flags, { existing })
			await expect(run()).rejects.toThrow(/magazine/)
			expect(commit).not.toHaveBeenCalled()
		}
	})

	it('does not commit an empty transaction', async () => {
		const existing = [
			{ _id: 'attribute-color', _type: 'attribute', slug: 'color', valueKeys: ['black'] },
			{ _id: 'product-ak30', _type: 'product', slug: 'ak30' },
		]
		const content = appDoc.content!
		appDoc.content = [{ ...content[0], products: [{ _ref: 'product-ak30' }] }]
		const { run, commit, output } = setup([], { existing })
		await run()
		appDoc.content = content

		expect(commit).not.toHaveBeenCalled()
		expect(output()).toMatch(/^Mutations: 0$/m)
		expect(output()).toMatch(/Nothing to write/)
	})
})
