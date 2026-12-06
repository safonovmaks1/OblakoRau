import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';

import 'swiper/css';

// СЛАЙДЕР ОТЗЫВОВ

export function initReviewsSlider() {
	const slider = document.querySelector('.reviews-home__slider');

	if (!slider) return;

	const slidesCount = slider.querySelectorAll('.swiper-slide').length;
	const section = slider.closest('.reviews-home');

	if (!slidesCount || !section) return;

	const navigation = section.querySelector('.reviews-home__navigation');

	if (slidesCount < 2) {
		if (navigation) navigation.hidden = true;
		return;
	}

	const prevButton = section.querySelector('.reviews-home__arrow--prev');
	const nextButton = section.querySelector('.reviews-home__arrow--next');

	return new Swiper(slider, {
		modules: [Navigation],
		slidesPerView: 1,
		spaceBetween: 12,
		speed: 400,
		watchOverflow: true,

		navigation: {
			prevEl: prevButton,
			nextEl: nextButton,
		},

		breakpoints: {
			576: {
				slidesPerView: Math.min(2, slidesCount),
			},
			992: {
				slidesPerView: Math.min(3, slidesCount),
			},
		},
	});
}
