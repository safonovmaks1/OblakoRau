// ДЕМО-КАТАЛОГ
// Все товары, цены и остатки ниже — тестовые данные для проверки интерфейса.
export const products = [
	{
		id: 'prod-louis-vuitton-bag', sku: '78020', title: 'Сумка Louis Vuitton',
		brand: 'Louis Vuitton', color: 'Черный', material: 'Натуральная кожа', category: 'bags', subcategory: 'handbags', categoryLabel: 'Женские сумки',
		price: 34000, image: '/images/catalog/women-bags.jpg', imageAlt: 'Женская сумка',
		description: 'Тестовая карточка товара. Характеристики и цена приведены для демонстрации.',
		variants: [{ id: 'var-lv-one-size', label: 'Единый размер', stock: 10 }],
	},
	{
		id: 'prod-chanel-dress', sku: '77200', title: 'Платье Chanel',
		brand: 'Chanel', color: 'Черный', material: 'Шелк', category: 'clothing', subcategory: 'dresses', categoryLabel: 'Женская одежда',
		price: 34000, image: '/images/catalog/women.jpg', imageAlt: 'Женская одежда',
		description: 'Тестовая карточка товара. Характеристики и цена приведены для демонстрации.',
		variants: [{ id: 'var-chanel-s', label: 'S (42)', stock: 5 }, { id: 'var-chanel-m', label: 'M (44)', stock: 5 }, { id: 'var-chanel-l', label: 'L (46)', stock: 3 }],
	},
	{
		id: 'prod-men-jacket', sku: 'M-1042', title: 'Куртка классическая',
		brand: 'OBLAKO RAI selection', color: 'Черный', material: 'Шерсть', category: 'men-clothing', subcategory: 'outerwear', categoryLabel: 'Мужская одежда',
		price: 28900, image: '/images/catalog/men.jpg', imageAlt: 'Мужская одежда',
		description: 'Демо-модель мужской верхней одежды.',
		variants: [{ id: 'var-men-m', label: 'M', stock: 4 }, { id: 'var-men-l', label: 'L', stock: 6 }],
	},
	{
		id: 'prod-women-shoes', sku: 'WS-204', title: 'Кожаные туфли',
		brand: 'Valentino', color: 'Черный', material: 'Натуральная кожа', category: 'women-shoes', subcategory: 'shoes', categoryLabel: 'Женская обувь',
		price: 41900, image: '/images/catalog/women-shoes.jpg', imageAlt: 'Женская обувь',
		description: 'Демо-модель женской обуви.',
		variants: [{ id: 'var-ws-37', label: '37', stock: 2 }, { id: 'var-ws-38', label: '38', stock: 3 }, { id: 'var-ws-39', label: '39', stock: 2 }],
	},
	{
		id: 'prod-men-shoes', sku: 'MS-115', title: 'Кеды повседневные',
		brand: 'OBLAKO RAI selection', color: 'Белый', material: 'Текстиль', category: 'men-shoes', subcategory: 'sneakers', categoryLabel: 'Мужская обувь',
		price: 15900, image: '/images/catalog/men-shoes.jpg', imageAlt: 'Мужская обувь',
		description: 'Демо-модель мужской обуви.',
		variants: [{ id: 'var-ms-42', label: '42', stock: 3 }, { id: 'var-ms-43', label: '43', stock: 3 }],
	},
	{
		id: 'prod-men-bag', sku: 'MB-011', title: 'Сумка через плечо',
		brand: 'OBLAKO RAI selection', color: 'Черный', material: 'Натуральная кожа', category: 'men-bags', subcategory: 'bags', categoryLabel: 'Мужские сумки',
		price: 12500, image: '/images/catalog/men-bags.jpg', imageAlt: 'Мужские сумки',
		description: 'Демо-модель мужской сумки.',
		variants: [{ id: 'var-mb-one-size', label: 'Единый размер', stock: 8 }],
	},
	{
		id: 'prod-kids-set', sku: 'KD-052', title: 'Детский комплект',
		brand: 'OBLAKO RAI selection', color: 'Голубой', material: 'Хлопок', category: 'kids', categoryLabel: 'Детская одежда',
		price: 8900, image: '/images/catalog/kids.jpg', imageAlt: 'Детская одежда',
		description: 'Демо-модель детской одежды.',
		variants: [{ id: 'var-kids-116', label: '116', stock: 4 }, { id: 'var-kids-128', label: '128', stock: 4 }],
	},
	{
		id: 'prod-glasses', sku: 'GL-310', title: 'Солнцезащитные очки',
		brand: 'Valentino', color: 'Черный', material: 'Ацетат', category: 'glasses', categoryLabel: 'Очки',
		price: 18900, image: '/images/catalog/glasses.jpg', imageAlt: 'Очки',
		description: 'Демо-модель аксессуара.',
		variants: [{ id: 'var-gl-one-size', label: 'Единый размер', stock: 7 }],
	},
	{
		id: 'prod-accessory', sku: 'AC-025', title: 'Кожаный ремень',
		brand: 'OBLAKO RAI selection', color: 'Коричневый', material: 'Натуральная кожа', category: 'accessories', categoryLabel: 'Аксессуары',
		price: 6900, image: '/images/catalog/accessories.jpg', imageAlt: 'Аксессуары',
		description: 'Демо-модель аксессуара.',
		variants: [{ id: 'var-ac-90', label: '90 см', stock: 5 }, { id: 'var-ac-100', label: '100 см', stock: 5 }],
	},
	{
		id: 'prod-sale', sku: 'SALE-001', title: 'Пальто демисезонное',
		brand: 'OBLAKO RAI selection', color: 'Бежевый', material: 'Шерсть', category: 'sale', categoryLabel: 'Распродажа',
		price: 12900, image: '/images/catalog/sale.png', imageAlt: 'Распродажа',
		description: 'Тестовый товар со специальной демонстрационной ценой.',
		variants: [{ id: 'var-sale-m', label: 'M', stock: 2 }, { id: 'var-sale-l', label: 'L', stock: 1 }],
	},
];

export const categories = [
	{ id: 'women', title: 'Женская одежда', image: '/images/catalog/women.jpg', count: '12 товаров', filter: 'clothing' },
	{ id: 'men', title: 'Мужская одежда', image: '/images/catalog/men.jpg', count: '8 товаров', filter: 'men-clothing' },
	{ id: 'women-shoes', title: 'Женская обувь', image: '/images/catalog/women-shoes.jpg', count: '6 товаров', filter: 'women-shoes' },
	{ id: 'men-shoes', title: 'Мужская обувь', image: '/images/catalog/men-shoes.jpg', count: '9 товаров', filter: 'men-shoes' },
	{ id: 'women-bags', title: 'Женские сумки', image: '/images/catalog/women-bags.jpg', count: '14 товаров', filter: 'bags' },
	{ id: 'men-bags', title: 'Мужские сумки', image: '/images/catalog/men-bags.jpg', count: '5 товаров', filter: 'men-bags' },
	{ id: 'kids', title: 'Детская одежда', image: '/images/catalog/kids.jpg', count: '7 товаров', filter: 'kids' },
	{ id: 'glasses', title: 'Очки', image: '/images/catalog/glasses.jpg', count: '4 товара', filter: 'glasses' },
	{ id: 'accessories', title: 'Аксессуары', image: '/images/catalog/accessories.jpg', count: '11 товаров', filter: 'accessories' },
	{ id: 'sale', title: 'Распродажа', image: '/images/catalog/sale.png', count: '3 товара', filter: 'sale' },
];

export function getProduct(productId) {
	return products.find((product) => product.id === productId) ?? (productId ? null : products[0]);
}

export function formatPrice(value) {
	return new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
}
