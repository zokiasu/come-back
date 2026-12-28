import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type { PaginationFields } from '~/types/api'

export function useCatalogPagination<T extends { id: string }>(
	filterKey: () => string,
	fetchPage: (page: number) => Promise<PaginationFields & { items: T[] }>,
) {
	const items = shallowRef<T[]>([])
	const total = ref(0)
	const loading = ref(false)
	const failed = ref(false)
	const nextPage = ref(1)
	const lastPage = ref(0)
	const activeKey = ref<string>()
	const hasMore = computed(
		() =>
			activeKey.value === filterKey() &&
			!failed.value &&
			nextPage.value <= lastPage.value,
	)
	const firstLoad = computed(() => nextPage.value === 1)
	let version = 0
	let disposed = false
	onScopeDispose(() => {
		disposed = true
		version++
	})

	async function request() {
		const current = ++version
		const page = nextPage.value
		loading.value = true
		failed.value = false
		try {
			const result = await fetchPage(page)
			if (current !== version) return false
			const { totalPages, limit } = result
			if (
				result.page !== page ||
				!Number.isSafeInteger(totalPages) ||
				totalPages < 0 ||
				!Number.isSafeInteger(result.total) ||
				result.total < 0 ||
				!Number.isSafeInteger(limit) ||
				limit <= 0 ||
				(result.total > 0
					? totalPages !== Math.ceil(result.total / limit)
					: totalPages > 1)
			) {
				throw new Error('Invalid catalog pagination')
			}

			const merged = new Map(items.value.map((item) => [item.id, item]))
			for (const item of result.items) merged.set(item.id, item)
			if (
				merged.size === items.value.length &&
				page <= totalPages &&
				result.total > items.value.length
			) {
				throw new Error('Catalog page made no progress')
			}
			items.value = [...merged.values()]
			total.value = result.total
			// A growing catalog must not extend a running Load all indefinitely.
			lastPage.value =
				items.value.length >= result.total
					? page
					: page === 1
						? totalPages
						: Math.min(lastPage.value, totalPages)
			nextPage.value = page + 1
			return true
		} catch {
			if (current === version) failed.value = true
			return false
		} finally {
			if (current === version) loading.value = false
		}
	}

	function refresh() {
		const key = filterKey()
		if (disposed || activeKey.value === key) return
		activeKey.value = key
		items.value = []
		total.value = 0
		nextPage.value = 1
		lastPage.value = 0
		return request()
	}

	function retry() {
		if (disposed || loading.value || !failed.value || activeKey.value !== filterKey())
			return
		return request()
	}

	function loadNext() {
		if (disposed || loading.value || !hasMore.value) return
		return request()
	}

	async function loadAll() {
		const key = activeKey.value
		while (key === activeKey.value && hasMore.value) {
			if (!(await loadNext())) break
		}
	}

	return {
		items,
		total,
		loading,
		failed,
		firstLoad,
		hasMore,
		refresh,
		retry,
		loadNext,
		loadAll,
	}
}
