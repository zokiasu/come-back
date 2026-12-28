import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFeedRefresh } from '../../../app/utils/feedRefresh'

describe('homepage realtime refresh', () => {
	let page: EventTarget & { hidden: boolean }
	let controller: AbortController

	beforeEach(() => {
		vi.useFakeTimers()
		controller = new AbortController()
		page = Object.assign(new EventTarget(), { hidden: false })
	})

	afterEach(() => {
		controller.abort()

		vi.useRealTimers()
	})

	it('batches bursts independently and bounds continuous updates without starvation', async () => {
		const news = vi.fn(async () => [])
		const artists = vi.fn(async () => [])
		const invalidate = createFeedRefresh(page, controller.signal, news, vi.fn())
		createFeedRefresh(page, controller.signal, artists, vi.fn())()
		for (let i = 0; i < 100; i++) {
			invalidate()
			await vi.advanceTimersByTimeAsync(100)
		}
		expect(artists).toHaveBeenCalledTimes(1)
		expect(news).toHaveBeenCalledTimes(2)
		await vi.advanceTimersByTimeAsync(500)
		expect(news).toHaveBeenCalledTimes(3)
	})

	it('serializes slow loads and keeps a single trailing refresh', async () => {
		let finish!: (value: number) => void
		const load = vi
			.fn(async () => 2)
			.mockImplementationOnce(
				() =>
					new Promise<number>((resolve) => {
						finish = resolve
					}),
			)
		const apply = vi.fn()
		const invalidate = createFeedRefresh(page, controller.signal, load, apply)
		invalidate()
		await vi.advanceTimersByTimeAsync(500)
		invalidate()
		invalidate()
		await vi.advanceTimersByTimeAsync(10000)
		expect(load).toHaveBeenCalledTimes(1)
		finish(1)
		await vi.advanceTimersByTimeAsync(500)
		expect(apply.mock.calls).toEqual([[1], [2]])
	})

	it('defers both scheduled and new work while hidden and skips clean resumes', async () => {
		const load = vi.fn(async () => [])
		const invalidate = createFeedRefresh(page, controller.signal, load, vi.fn())
		invalidate()
		page.hidden = true
		await vi.advanceTimersByTimeAsync(500)
		invalidate()
		await vi.advanceTimersByTimeAsync(10000)
		expect(load).not.toHaveBeenCalled()
		page.hidden = false
		page.dispatchEvent(new Event('visibilitychange'))
		await vi.advanceTimersByTimeAsync(500)
		page.dispatchEvent(new Event('visibilitychange'))
		await vi.advanceTimersByTimeAsync(10000)
		expect(load).toHaveBeenCalledTimes(1)
	})

	it('cancels timers and ignores late responses and events on unmount', async () => {
		let finish!: () => void
		const apply = vi.fn()
		const load = vi.fn(async () => [])
		createFeedRefresh(
			page,
			controller.signal,
			() =>
				new Promise<void>((resolve) => {
					finish = resolve
				}),
			apply,
		)()
		await vi.advanceTimersByTimeAsync(500)
		const invalidate = createFeedRefresh(page, controller.signal, load, apply)
		invalidate()
		controller.abort()
		finish()
		invalidate()
		page.dispatchEvent(new Event('visibilitychange'))
		expect(vi.getTimerCount()).toBe(0)
		await vi.advanceTimersByTimeAsync(10000)
		expect(apply).not.toHaveBeenCalled()
		expect(load).not.toHaveBeenCalled()
	})
})
