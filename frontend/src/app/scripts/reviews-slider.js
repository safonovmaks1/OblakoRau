import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';

import 'swiper/css';

export function initReviewsSlider() {
	const slider = document.querySelector('.reviews-home__slider');

	if (!slider) return;

	const slidesCount = slider.querySelectorAll('.swiper-slide').length;

	if (!slidesCount) return;

	const section = slider.closest('.reviews-home');

	const prevButton = section.querySelector('.reviews-home__arrow--prev');

	const nextButton = section.querySelector('.reviews-home__arrow--next');

	const swiper = new Swiper(slider, {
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

	return swiper;
}
