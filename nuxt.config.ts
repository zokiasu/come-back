// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'

const isDev = process.env.NODE_ENV === 'development'
const isPwaDevEnabled = process.env.PWA_DEV_ENABLED === 'true'
const siteUrl = (
	process.env.NUXT_PUBLIC_SITE_URL ?? 'https://come-back.netlify.app'
).replace(/\/$/, '')
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY ?? ''

// Fail the production build fast when the service-role key is missing, instead
// of booting a broken server that 500s on every Supabase-backed request.
if (!supabaseSecretKey && process.env.NODE_ENV === 'production') {
	throw new Error(
		'SUPABASE_SECRET_KEY is required for production builds. Set it in the deployment environment variables.',
	)
}

export default defineNuxtConfig({
	compatibilityDate: '2025-05-27',

	modules: [
		'@pinia/nuxt',
		'pinia-plugin-persistedstate/nuxt',
		'@nuxt/image',
		'@nuxt/ui',
		'@nuxtjs/supabase',
		'@nuxt/eslint',
		'@vite-pwa/nuxt',
	],

	colorMode: {
		preference: 'dark',
	},

	css: ['~/assets/css/tailwind.css'],

	ssr: true,

	imports: {
		dirs: ['composables', 'composables/*', 'composables/*/*', 'types'],
	},

	devtools: { enabled: isDev },

	vite: {
		plugins: [tailwindcss()],
		build: {
			chunkSizeWarningLimit: 1600,
		},
	},

	runtimeConfig: {
		SUPABASE_SECRET_KEY: supabaseSecretKey,
		YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY,
		VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
		VAPID_SUBJECT: process.env.VAPID_SUBJECT ?? 'mailto:admin@come-back.app',
		CRON_SECRET: process.env.CRON_SECRET,
		public: {
			SUPABASE_URL: process.env.SUPABASE_URL,
			SUPABASE_KEY: process.env.NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
			VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
		},
	},

	supabase: {
		url: process.env.SUPABASE_URL,
		key: process.env.NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
		secretKey: supabaseSecretKey,
		redirect: false,
		types: '~/types/supabase.ts',
		// Enable SSR cookie handling to persist the session.
		// httpOnly must stay false: the @supabase/ssr browser client reads the
		// session with document.cookie and cannot authenticate with an httpOnly
		// cookie. XSS exposure is mitigated by the global security headers below.
		cookieOptions: {
			secure: process.env.NODE_ENV === 'production',
			sameSite: 'lax',
			maxAge: 60 * 60 * 24 * 365, // 1 an
		},
	},

	nitro: {
		externals: {
			// Keep Nuxt's Unhead legacy entry bundled: its deduped Windows path is otherwise
			// emitted outside the project and breaks SSR navigation in development.
			inline: [/@unhead\/vue/],
		},
		experimental: {
			wasm: true,
		},
		compressPublicAssets: true,
	},

	routeRules: {
		'/**': {
			headers: {
				'Content-Security-Policy':
					"base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
				'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
				'Referrer-Policy': 'strict-origin-when-cross-origin',
				'X-Content-Type-Options': 'nosniff',
				'X-Frame-Options': 'DENY',
			},
		},
		...(!isDev
			? {
					// Page of accueil : ISR with cache of 1 heure
					'/': { isr: 3600 },

					// Calendrier : SSG (peu of changements)
					'/calendar': { prerender: true },
				}
			: {}),

		// Authentication pages: SPA
		'/auth/callback': { ssr: false },

		// admin dashboard: SPA (sensitive data + interactive UI)
		'/dashboard/**': { ssr: false },
		'/music': { ssr: false },
		'/mvs': { ssr: false },

		// Edit pages: SPA (auth required, no SEO)
		'/artist/create': { ssr: false },
		'/artist/edit/**': { ssr: false },

		// Settings pages: hybrid
		'/settings': { ssr: true },
		'/settings/notification': { ssr: false },
		'/settings/**': { ssr: true },
		'/notifications': { ssr: false },

		// Default to no-store: endpoints serving private/user data are protected by
		// default. Public read-only endpoints override this with their own Cache-Control.
		'/api/**': {
			headers: {
				'Cache-Control': 'no-store',
			},
		},

		// Legacy client-side release creation page: redirect to the admin flow
		'/release/create': { redirect: '/dashboard/release' },
	},

	typescript: {
		strict: true,
		typeCheck: false,
	},

	build: {
		transpile: ['swiper', 'tslib'],
	},

	pwa: {
		strategies: 'injectManifest',
		srcDir: '../public',
		filename: 'sw.ts',
		registerType: 'autoUpdate',
		manifest: {
			name: 'Comeback',
			short_name: 'Comeback',
			description: 'Track every next release by your favorite artists.',
			theme_color: '#9E0102',
			background_color: '#121212',
			display: 'standalone',
			start_url: '/',
			scope: '/',
			orientation: 'portrait',
			icons: [
				{ src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
				{
					src: '/icons/icon-512x512.png',
					sizes: '512x512',
					type: 'image/png',
					purpose: 'any maskable',
				},
			],
		},
		injectManifest: {
			// Nuxt adds build metadata and prerendered payloads. Cache chunks on demand.
			globPatterns: [
				'favicon.ico',
				'icons/*.png',
				'default.png',
				'slider-placeholder.webp',
			],
		},
		client: {
			installPrompt: true,
		},
		devOptions: {
			enabled: isPwaDevEnabled,
			suppressWarnings: true,
			type: 'module',
		},
	},

	app: {
		head: {
			htmlAttrs: {
				lang: 'fr',
			},
			link: [
				{
					rel: 'icon',
					type: 'image/x-icon',
					href: '/favicon.ico',
				},
				{
					rel: 'preconnect',
					href: 'https://fonts.googleapis.com',
				},
				{
					rel: 'preconnect',
					href: 'https://fonts.gstatic.com',
					crossorigin: 'anonymous',
				},
				{
					rel: 'stylesheet',
					href: 'https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap',
				},
			],
			meta: [
				{ charset: 'utf-8' },
				{ name: 'robots', content: isDev ? 'noindex,nofollow' : 'index,follow' },
				{ name: 'viewport', content: 'width=device-width, initial-scale=1' },
				{ name: 'theme-color', content: '#9E0102' },
				{
					'http-equiv': 'Cross-Origin-Opener-Policy',
					content: 'same-origin-allow-popups',
				},
				{
					name: 'description',
					content:
						"Don't miss any Comeback. Track every next release by your favorite artists.",
				},
				{
					property: 'og:site_name',
					content: 'Comeback - Track every next release by your favorite artists.',
				},
				{
					property: 'og:type',
					content: 'website',
				},
				{
					property: 'og:title',
					content: 'Comeback - Track every next release by your favorite artists.',
				},
				{
					property: 'og:description',
					content:
						"Don't miss any Comeback. Track every next release by your favorite artists.",
				},
				{
					property: 'og:url',
					content: `${siteUrl}/`,
				},
				{
					property: 'og:image',
					content: `${siteUrl}/ogp.png`,
				},
			],
			title: 'Comeback',
		},
	},

	vue: {
		compilerOptions: {
			isCustomElement: (tag) => ['swiper-container', 'swiper-slide'].includes(tag),
		},
	},

	image: {
		domains: ['lh3.googleusercontent.com', 'i.ibb.co'],
		format: ['webp', 'jpg', 'jpeg', 'png'],
		provider: 'none',
		screens: {
			xs: 320,
			sm: 640,
			md: 768,
			lg: 1024,
			xl: 1280,
			xxl: 1536,
		},
	},
})
