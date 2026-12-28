import { expect, test } from '@playwright/test'

for (const catalog of ['musics', 'companies']) {
	test(catalog + ' pagination waits for Retry on the failed page', async ({ page }) => {
		const music = catalog === 'musics'
		const limit = music ? 30 : 24
		const requests: number[] = []
		let failed = false
		await page.route('**/*', async (route) => {
			const url = new URL(route.request().url())
			if (url.hostname !== '127.0.0.1') return route.abort()
			if (url.pathname === '/api/' + catalog + '/paginated') {
				const n = Number(url.searchParams.get('page'))
				requests.push(n)
				if (n === 2 && !failed) {
					failed = true
					return route.fulfill({
						status: music ? 429 : 503,
						json: { message: 'Unavailable' },
					})
				}
				return route.fulfill({
					json: {
						page: n,
						total: limit + 1,
						totalPages: 2,
						limit,
						[catalog]: Array.from({ length: n === 1 ? limit : 1 }, (_, i) => ({
							id: n + '-' + i,
							name: 'Entry ' + n + '-' + i,
							artists: [],
							thumbnails: [],
							type: 'LABEL',
						})),
					},
				})
			}
			if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] })
			return route.continue()
		})
		await page.goto(music ? '/music' : '/company')
		if (music) await page.getByRole('button', { name: /Load all/ }).click()
		else {
			await expect(page.getByText('Entry 1-0', { exact: true }).first()).toBeVisible()
			await page.keyboard.press('End')
		}
		const retry = page.getByRole('button', { name: 'Retry', exact: true })
		await expect(retry).toBeVisible()
		await page.mouse.wheel(0, 1000)
		await expect(retry).toBeVisible()
		expect(requests).toEqual([1, 2])
		await retry.click()
		await expect(page.getByText('Entry 2-0', { exact: true }).first()).toBeVisible()
		expect(requests).toEqual([1, 2, 2])
	})
}
