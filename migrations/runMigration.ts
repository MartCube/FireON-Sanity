// fetch -> plan -> print -> guard -> commit. The client is injected, so this runs in tests.
import { assertFlagsAfterSeparator, parseArgs } from './cliArgs'
import { formatPlan } from './formatPlan'
import { assertSafeMutations, buildGuardContext, planMigration, targetIds } from './planMigration'
import type { AppDoc, ExistingDoc, MagazineDoc, MigrationInput, Mutation } from './planMigration'

export const QUERIES = {
	magazines: '*[_type == "magazine"]',
	apps: '*[_type == "app"]',
	existing: `*[_id in $ids || _type in ["attribute", "product"]]{
		_id,
		_type,
		"slug": slug.current,
		"valueKeys": values[]._key
	}`,
}

export interface MigrationEnvironment {
	argv: string[]
	/** Command line of the `sanity exec` process */
	parentCommand: string
	projectId?: string
	dataset?: string
	hasToken: boolean
	fetch: <T>(query: string, params?: Record<string, unknown>) => Promise<T>
	/** Sends all mutations in one transaction */
	commit: (mutations: Mutation[]) => Promise<{ transactionId: string }>
	log: (line: string) => void
}

export const runMigration = async ({
	argv,
	parentCommand,
	projectId,
	dataset,
	hasToken,
	fetch,
	commit,
	log,
}: MigrationEnvironment) => {
	// before anything else: bad arguments stop the run
	assertFlagsAfterSeparator(parentCommand)
	const { dryRun, force, verbose } = parseArgs(argv)
	const flags = [dryRun && '--dry-run', force && '--force', verbose && '--verbose'].filter(Boolean)

	log(`mode:      ${dryRun ? 'DRY RUN (nothing will be written)' : 'REAL (writes to the dataset)'}`)
	log(`projectId: ${projectId}`)
	log(`dataset:   ${dataset}`)
	log(`flags:     ${flags.join(' ') || '(none)'}`)
	if (force) {
		log('!!! --force: createOrReplace OVERWRITES attribute and products, all Studio edits are LOST !!!')
	}
	log('')

	const magazines = await fetch<MagazineDoc[]>(QUERIES.magazines)
	const input: MigrationInput = {
		magazines,
		apps: await fetch<AppDoc[]>(QUERIES.apps),
		existing: await fetch<ExistingDoc[]>(QUERIES.existing, { ids: targetIds(magazines) }),
	}
	const plan = planMigration(input, { force })
	log(formatPlan(plan, { hasToken, verbose }))

	assertSafeMutations(plan.mutations, buildGuardContext(input, force))
	if (dryRun) return

	if (!plan.mutations.length) {
		log('Nothing to write')
		return
	}
	const { transactionId } = await commit(plan.mutations)
	log(`Committed transaction ${transactionId}`)
}
