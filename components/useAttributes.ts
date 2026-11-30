import { useCallback, useEffect, useState } from 'react'
import { useClient } from 'sanity'
import { attributeQueryIds, indexAttributes } from '../lib/attributeData'
import type { AttributeData, AttributeDocument } from '../lib/attributeData'

// A constant keeps the client identity stable between renders
const CLIENT_OPTIONS = { apiVersion: '2022-09-09' }

const QUERY = `*[_id in $ids]{
	_id,
	title,
	displayType,
	values[]{ _key, slug, label, color, accentColor, "imageUrl": image.asset->url }
}`

interface State {
	key: string
	status: 'loading' | 'error' | 'ready'
	attributes: Record<string, AttributeData>
}

const LOADING: State = { key: '', status: 'loading', attributes: {} }
const NOTHING: State = { key: '', status: 'ready', attributes: {} }

/**
 * Attributes (drafts preferred) by published id, kept up to date while the input is open.
 * Data of previously requested ids is never returned.
 */
export default function useAttributes(refs: string[]) {
	const client = useClient(CLIENT_OPTIONS)
	const key = Array.from(new Set(refs)).sort().join(',')
	const [state, setState] = useState<State>(LOADING)
	const [attempt, setAttempt] = useState(0)

	useEffect(() => {
		if (!key) return undefined

		const params = { ids: attributeQueryIds(key.split(',')) }
		let isActive = true
		let latestRequest = 0

		const load = () => {
			const request = ++latestRequest
			// Responses of older requests and of other ids are dropped
			const isStale = () => !isActive || request !== latestRequest

			client.fetch<AttributeDocument[]>(QUERY, params).then(
				documents => {
					if (isStale()) return
					setState({ key, status: 'ready', attributes: indexAttributes(documents) })
				},
				error => {
					if (isStale()) return
					console.error(error)
					// A failed refresh keeps the data that is already shown
					setState(previous => previous.key === key && previous.status === 'ready'
						? previous
						: { key, status: 'error', attributes: {} }
					)
				}
			)
		}

		load()
		// An attribute can be edited or published next to the product
		const subscription = client
			.listen('*[_id in $ids]', params, {
				events: ['welcome', 'mutation'],
				includeResult: false,
				visibility: 'query',
			})
			.subscribe({ next: load, error: error => console.error(error) })

		return () => {
			isActive = false
			subscription.unsubscribe()
		}
	}, [client, key, attempt])

	const retry = useCallback(() => {
		setState(LOADING)
		setAttempt(previous => previous + 1)
	}, [])

	const current = !key ? NOTHING : state.key === key ? state : LOADING

	return { status: current.status, attributes: current.attributes, retry }
}
