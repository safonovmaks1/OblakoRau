// ИНТЕРАКТИВНАЯ КАРТА КОНТАКТОВ
import contactsImage from '../../../../src/assets/images/contacts.webp';

const MAP_API_KEY = '10cf0165-42e9-4e3c-92ee-ee46aaef67c9';
const MAP_COORDS = [55.76497, 37.59254];

function loadYandexMaps() {
	return new Promise((resolve, reject) => {
		if (window.ymaps) { resolve(window.ymaps); return; }
		const existing = document.querySelector('script[data-yandex-maps]');
		if (existing) { existing.addEventListener('load', () => resolve(window.ymaps), { once: true }); existing.addEventListener('error', reject, { once: true }); return; }
		const script = document.createElement('script');
		script.src = `https://api-maps.yandex.ru/2.1/?apikey=${MAP_API_KEY}&lang=ru_RU`;
		script.async = true;
		script.dataset.yandexMaps = 'true';
		script.onload = () => resolve(window.ymaps);
		script.onerror = reject;
		document.head.append(script);
	});
}

export function initContactMap() {
	const mapElement = document.getElementById('map');
	if (!mapElement) return;
	const image = document.querySelector('[data-contacts-image]');
	if (image) image.src = contactsImage;
	loadYandexMaps().then((ymaps) => ymaps.ready(() => {
		const map = new ymaps.Map('map', { center: MAP_COORDS, zoom: 16, controls: [] });
		map.behaviors.disable(['scrollZoom', 'ruler']);
		const marker = new ymaps.Placemark(MAP_COORDS, { hintContent: 'Демо-метка: адрес из старого макета' }, { preset: 'islands#redGovernmentIcon' });
		map.geoObjects.add(marker);
		const zoom = document.createElement('div'); zoom.className = 'map-zoom';
		const out = document.createElement('button'); out.className = 'map-btn'; out.type = 'button'; out.textContent = '−'; out.setAttribute('aria-label', 'Уменьшить масштаб');
		const separator = document.createElement('span'); separator.className = 'map-separator';
		const inside = document.createElement('button'); inside.className = 'map-btn'; inside.type = 'button'; inside.textContent = '+'; inside.setAttribute('aria-label', 'Увеличить масштаб');
		out.addEventListener('click', () => map.setZoom(map.getZoom() - 1, { checkZoomRange: true }));
		inside.addEventListener('click', () => map.setZoom(map.getZoom() + 1, { checkZoomRange: true }));
		zoom.append(out, separator, inside);
		const layer = document.createElement('div'); layer.className = 'map-layer';
		const toggle = document.createElement('button'); toggle.className = 'map-layer__toggle'; toggle.type = 'button'; toggle.innerHTML = '<span>Схема</span><span aria-hidden="true">▾</span>';
		const list = document.createElement('ul'); list.className = 'map-layer__list';
		[{ name: 'Схема', type: 'yandex#map' }, { name: 'Спутник', type: 'yandex#satellite' }, { name: 'Гибрид', type: 'yandex#hybrid' }].forEach((item) => {
			const option = document.createElement('li'); option.className = 'map-layer__item'; option.textContent = item.name;
			option.addEventListener('click', () => { map.setType(item.type); toggle.firstElementChild.textContent = item.name; layer.classList.remove('is-open'); });
			list.append(option);
		});
		toggle.addEventListener('click', () => layer.classList.toggle('is-open'));
		layer.append(toggle, list);
		mapElement.append(zoom, layer);
	})).catch(() => {
		const frame = document.createElement('iframe');
		frame.title = 'Карта расположения OBLAKO RAI';
		frame.loading = 'lazy';
		frame.src = 'https://yandex.ru/map-widget/v1/?ll=37.59254%2C55.76497&z=16&pt=37.59254%2C55.76497%2Cpm2rdm';
		frame.style.cssText = 'display:block;width:100%;height:100%;min-height:inherit;border:0;';
		mapElement.replaceChildren(frame);
	});
}
