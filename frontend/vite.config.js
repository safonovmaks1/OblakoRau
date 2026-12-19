import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import handlebars from 'vite-plugin-handlebars';
import mockApi from './mock-api/server.js';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
	plugins: [mockApi(), handlebars({ partialDirectory: resolve(rootDir, 'src/partials'), context: { siteName: 'OBLAKO RAI' } })],
	server: { host: '127.0.0.1', port: 5173, strictPort: true },
	build: {
		outDir: 'dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: true,
		rollupOptions: { input: {
			main: resolve(rootDir, 'index.html'), admin: resolve(rootDir, 'admin.html'), catalog: resolve(rootDir, 'catalog.html'),
			product: resolve(rootDir, 'product.html'), favorites: resolve(rootDir, 'favorites.html'),
			cart: resolve(rootDir, 'cart.html'), checkout: resolve(rootDir, 'checkout.html'),
			account: resolve(rootDir, 'account.html'), auth: resolve(rootDir, 'auth.html'), registration: resolve(rootDir, 'registration.html'), resetPassword: resolve(rootDir, 'reset-password.html'),
			legacyProduct: resolve(rootDir, 'cart-page.html'), legacyProductAlt: resolve(rootDir, 'cart-page-2.html'),
			catalogPage: resolve(rootDir, 'catalog-page.html'), catalogPageMd: resolve(rootDir, 'catalog-page-md.html'), catalogPageLine: resolve(rootDir, 'catalog-page-line.html'), favoriteAlias: resolve(rootDir, 'favorite.html'), help: resolve(rootDir, 'help.html'), checkoutRegister: resolve(rootDir, 'checkout-register.html'), checkoutSuccess: resolve(rootDir, 'checkout-success.html'),
			info: resolve(rootDir, 'info.html'), politics: resolve(rootDir, 'politics.html'), notFound: resolve(rootDir, '404.html'),
			user: resolve(rootDir, 'user.html'), userProfile: resolve(rootDir, 'user-profile.html'), userCurrentOrder: resolve(rootDir, 'user-current-order.html'),
			userHistoryOrder: resolve(rootDir, 'user-history-order.html'), userSubscribe: resolve(rootDir, 'user-subscribe.html'), orderDetails: resolve(rootDir, 'order-details.html'), orderCanceled: resolve(rootDir, 'order-canceled.html'), about: resolve(rootDir, 'about.html'),
			payment: resolve(rootDir, 'payment.html'), delivery: resolve(rootDir, 'delivery.html'),
			brands: resolve(rootDir, 'brands.html'), contacts: resolve(rootDir, 'contacts.html'),
			policy: resolve(rootDir, 'policy.html'), reviews: resolve(rootDir, 'reviews.html'),
			faq: resolve(rootDir, 'faq.html'), warranty: resolve(rootDir, 'warranty.html'),
			blog: resolve(rootDir, 'blog.html'), blogCapsule: resolve(rootDir, 'blog/capsule-wardrobe.html'),
			blogCare: resolve(rootDir, 'blog/care-for-clothes.html'), valentino: resolve(rootDir, 'brands/valentino.html'),
			uiKit: resolve(rootDir, 'src/pages/ui-kit/index.html'),
		} },
	},
});
