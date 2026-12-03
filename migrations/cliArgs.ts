// Command line of the migration. Anything unexpected throws: a typo must never become a real run.

export interface Flags {
	dryRun: boolean
	force: boolean
	verbose: boolean
}

const FLAGS: Record<string, keyof Flags> = {
	'--dry-run': 'dryRun',
	'--force': 'force',
	'--verbose': 'verbose',
}
const SCRIPT = /(^|[\\/])magazines-to-products(\.ts)?$/
const EXEC_FLAGS = ['--with-user-token', '--mock-browser-env', '--debug', '-d']

/** Everything after the script path in `process.argv` must be a known flag */
export const parseArgs = (argv: string[]): Flags => {
	const script = argv.findIndex(arg => SCRIPT.test(arg))
	if (script < 0) throw new Error('Cannot find the script path in the arguments')

	const flags: Flags = { dryRun: false, force: false, verbose: false }
	for (const arg of argv.slice(script + 1)) {
		if (arg === '--') continue
		if (!Object.prototype.hasOwnProperty.call(FLAGS, arg)) {
			throw new Error(`Unknown argument ${JSON.stringify(arg)}, use ${Object.keys(FLAGS).join(' ')}`)
		}
		flags[FLAGS[arg]] = true
	}
	return flags
}

/**
 * `sanity exec` (3.2.4) passes only what follows `--` to the script and silently drops other
 * arguments, so `exec <script> --dry-run` would be a real run. The only place to see them is
 * the command line of the parent process.
 */
export const assertFlagsAfterSeparator = (parentCommand: string) => {
	const tokens = parentCommand.trim().split(/\s+/)
	const exec = tokens.indexOf('exec')
	if (exec < 0) {
		throw new Error(`Run this script with \`npx sanity exec\`, not from: ${parentCommand}`)
	}
	const separator = tokens.indexOf('--', exec)
	const dropped = tokens
		.slice(exec + 1, separator < 0 ? undefined : separator)
		.filter(token => !SCRIPT.test(token) && !EXEC_FLAGS.includes(token))
	if (dropped.length) {
		throw new Error(
			`sanity exec drops ${dropped.join(' ')}: put the script flags after \`--\`, ` +
			'e.g. ... --with-user-token -- --dry-run'
		)
	}
}
