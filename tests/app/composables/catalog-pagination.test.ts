import { effectScope, ref } from 'vue'
import { it, expect, vi } from 'vitest'
import { useCatalogPagination } from '~/composables/useCatalogPagination'

function result(page: number, total = 3) {
	return { page, total, totalPages: total, limit: 1, items: [{ id: String(page) }] }
}
function setup() {
	const filter = ref('')
	const scope = effectScope()
	const fetch = vi.fn(async (page: number) => result(page))
	const catalog = scope.run(() => useCatalogPagination(() => filter.value, fetch))!
	return { catalog, scope, fetch, filter }
}
it.each([429, 503])('stops after %i and retries only the failed page', async (status) => {
	const { catalog, fetch } = setup()
	await catalog.refresh()
	fetch.mockRejectedValueOnce({ status })
	await Promise.all([catalog.loadAll(), catalog.loadAll(), catalog.loadNext()])
	await catalog.loadNext()
	await catalog.loadAll()
	expect(fetch.mock.calls).toEqual([[1], [2]])
	expect(catalog.failed.value).toBe(true)
	expect(catalog.items.value).toEqual([{ id: '1' }])
	await Promise.all([catalog.retry(), catalog.retry()])
	await catalog.loadAll()
	await catalog.loadNext()
	expect(fetch.mock.calls).toEqual([[1], [2], [2], [3]])
	expect(catalog.hasMore.value).toBe(false)
	expect(catalog.items.value).toHaveLength(3)
})
it('keeps the first page retryable and stops on empty results', async () => {
	const { catalog, fetch } = setup()
	fetch.mockRejectedValueOnce({ status: 429 })
	await catalog.refresh()
	await catalog.refresh()
	await catalog.loadAll()
	expect(fetch).toHaveBeenCalledTimes(1)
	fetch.mockResolvedValueOnce({ ...result(1, 0), items: [] })
	await catalog.retry()
	expect(catalog.failed.value).toBe(false)
	expect(catalog.hasMore.value).toBe(false)
	expect(fetch.mock.calls).toEqual([[1], [1]])
})
it('discards an old response when filters change during Load all', async () => {
	const { catalog, filter, fetch } = setup()
	await catalog.refresh()
	const batch = catalog.loadAll()
	filter.value = 'new'
	await catalog.loadNext()
	await catalog.refresh()
	await batch
	expect(fetch.mock.calls).toEqual([[1], [2], [1]])
	expect(catalog.items.value).toEqual([{ id: '1' }])
})
it('stops on navigation, including delayed refreshes', async () => {
	const { catalog, scope, fetch, filter } = setup()
	await catalog.refresh()
	const batch = catalog.loadAll()
	scope.stop()
	await batch
	filter.value = 'changed'
	await catalog.refresh()
	expect(fetch.mock.calls).toEqual([[1], [2]])
	expect(catalog.items.value).toHaveLength(1)
})
it('bounds a batch by the original page count', async () => {
	const { catalog, fetch } = setup()
	fetch.mockResolvedValueOnce(result(1, 2))
	await catalog.refresh()
	await catalog.loadAll()
	expect(fetch.mock.calls).toEqual([[1], [2]])
})
it.each([
	result(1),
	{ ...result(2), items: [] },
	{ ...result(2), items: [{ id: '1' }] },
	{ ...result(2), totalPages: Infinity },
])('stops on inconsistent pagination %#', async (response) => {
	const { catalog, fetch } = setup()
	await catalog.refresh()
	fetch.mockResolvedValueOnce(response)
	await catalog.loadAll()
	expect(catalog.failed.value).toBe(true)
	expect(fetch.mock.calls).toEqual([[1], [2]])
})
