const batchMs = 500
const minIntervalMs = 5000

// One queue per feed. A fixed batching window also flushes under continuous writes.
export function createFeedRefresh<T>(
	page: EventTarget & { readonly hidden: boolean },
	signal: AbortSignal,
	load: () => Promise<T>,
	apply: (data: T) => void,
) {
	let pending = false
	let running = false
	let nextStart = 0
	let timer: ReturnType<typeof setTimeout> | undefined

	function schedule() {
		if (!pending || running || timer !== undefined || page.hidden || signal.aborted)
			return
		timer = setTimeout(flush, Math.max(batchMs, nextStart - Date.now()))
	}

	async function flush() {
		timer = undefined
		if (page.hidden || signal.aborted) return
		pending = false
		running = true
		nextStart = Date.now() + minIntervalMs
		try {
			const data = await load()
			if (!signal.aborted) apply(data)
		} catch (error) {
			if (!signal.aborted) console.error('Error refreshing homepage feed:', error)
		} finally {
			running = false
			schedule()
		}
	}

	page.addEventListener('visibilitychange', schedule, { signal })
	signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

	return () => {
		pending = true
		schedule()
	}
}
