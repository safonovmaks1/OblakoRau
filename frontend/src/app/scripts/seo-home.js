export function initSeoHome() {
	const content = document.querySelector('.seo-home__content');
	const button = content?.querySelector('.seo-home__more');
	const info = content?.querySelector('.seo-home__info');

	if (!content || !button || !info) return;

	const showText = button.dataset.showText || 'Показать ещё';
	const hideText = button.dataset.hideText || 'Скрыть';

	const setExpanded = (expanded) => {
		content.classList.toggle('is-expanded', expanded);

		button.setAttribute('aria-expanded', String(expanded));
		button.textContent = expanded ? hideText : showText;
	};

	setExpanded(content.classList.contains('is-expanded'));

	button.addEventListener('click', () => {
		const isExpanded = content.classList.contains('is-expanded');

		setExpanded(!isExpanded);
	});
}
