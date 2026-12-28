// Run after npm run build with node --test tests/pwa.mjs.
// The regular Playwright dev server disables the service worker.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import test from 'node:test'
import { chromium } from '@playwright/test'

test(
	'the built worker installs without fetching bundles and caches them on demand',
	{ timeout: 30000 },
	async (t) => {
		const worker = await readFile('.output/public/sw.js')
		const requests = new Set()
		const server = createServer(({ url }, response) => {
			requests.add(url)
			if (url === '/sw.js') {
				response.setHeader('Content-Type', 'text/javascript')
				response.end(worker)
			} else {
				response.setHeader('Content-Type', url === '/' ? 'text/html' : 'text/plain')
				response.end('fixture')
			}
		})
		await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
		t.after(() => server.close())
		const browser = await chromium.launch()
		t.after(() => browser.close())
		const page = await browser.newPage()
		await page.goto(`http://127.0.0.1:${server.address().port}/`)
		await page.evaluate(async () => {
			await navigator.serviceWorker.register('/sw.js')
			await navigator.serviceWorker.ready
		})
		assert.ok(requests.has('/icons/icon-192x192.png'))
		assert.ok(requests.has('/icons/icon-512x512.png'))
		assert.ok(![...requests].some((url) => /\.(js|css)$/.test(url) && url !== '/sw.js'))

		await page.reload()
		const files = await readdir('.output/public/_nuxt')
		const js = '/_nuxt/' + files.find((file) => file.endsWith('.js'))
		const css = '/_nuxt/' + files.find((file) => file.endsWith('.css'))
		const urls = [js, css, '/api/profile', js + '?query', '/_nuxt/builds/private.json']
		await page.evaluate(async (paths) => {
			await Promise.all(paths.map((path) => fetch(path)))
		}, urls)
		await page.waitForFunction(
			async (paths) => {
				const cache = await caches.open('nuxt-bundles')
				return (await Promise.all(paths.map((path) => cache.match(path)))).every(Boolean)
			},
			[js, css],
		)
		await page.context().setOffline(true)
		const available = await page.evaluate(
			(paths) =>
				Promise.all(
					paths.map((path) =>
						fetch(path).then(
							(r) => r.ok,
							() => false,
						),
					),
				),
			urls,
		)
		assert.deepEqual(available, [true, true, false, false, false])
	},
)
