// Migrates `magazine` documents to `attribute-color` + `product-*` and fills `products` in `app`.
// Never mutates `magazine`. The dataset is LIVE: dry run first, then a backup, then the real run.
//
//   npx sanity exec migrations/magazines-to-products.ts --with-user-token -- --dry-run [--verbose]
//   npx sanity dataset export production backups/production-<date>.tar.gz
//   npx sanity exec migrations/magazines-to-products.ts --with-user-token
//
// Script flags go after `--`: --dry-run, --force (overwrites Studio edits), --verbose.
import { execFileSync } from 'child_process'
import { getCliClient } from 'sanity/cli'
import { runMigration } from './runMigration'

const main = async () => {
	const client = getCliClient({ apiVersion: '2022-09-09', useCdn: false })
	const { projectId, dataset, token } = client.config()

	await runMigration({
		argv: process.argv,
		parentCommand: execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(process.ppid)])
			.toString(),
		projectId,
		dataset,
		hasToken: Boolean(token),
		fetch: (query, params = {}) => client.fetch(query, params),
		commit: mutations => client.transaction(mutations).commit(),
		log: line => console.log(line),
	})
}

main().catch(error => {
	console.error(`\nMigration aborted: ${error.message}`)
	process.exitCode = 1
})
