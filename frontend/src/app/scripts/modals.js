// МОДАЛЬНЫЕ ОКНА И КНОПКА ПРОКРУТКИ НАВЕРХ
export function initModals(){
	let activeModal=null;
	let previousFocus=null;
	const close=()=>{if(!activeModal)return;activeModal.hidden=true;activeModal.classList.remove('is-open');document.body.classList.remove('modal-open');previousFocus?.focus();activeModal=null;};
	document.addEventListener('click', (event) => {
		const trigger = event.target.closest('[data-modal-open]');
		if (!trigger) return;
		const modal = document.querySelector(trigger.dataset.modalOpen);
		if (!modal) return;
		event.preventDefault();
		previousFocus = trigger;
		const set = (name, value) => { const node = modal.querySelector('[data-quick-view-' + name + ']'); if (node) node.textContent = value || ''; };
		if (trigger.dataset.quickViewTitle) {
			set('title', trigger.dataset.quickViewTitle); set('brand', trigger.dataset.quickViewBrand); set('sku', 'Арт. ' + trigger.dataset.quickViewSku); set('price', trigger.dataset.quickViewPrice);
			const image = modal.querySelector('[data-quick-view-image]');
			if (image) { image.src = trigger.dataset.quickViewImage; image.alt = trigger.dataset.quickViewTitle; }
			const link = modal.querySelector('[data-quick-view-link]');
			if (link) link.href = trigger.dataset.productUrl || '/product.html';
		}
		const buyProduct = modal.querySelector('[data-buy-product]');
		if (buyProduct && trigger.dataset.buyProduct) {
			buyProduct.textContent = trigger.dataset.buyProduct;
			const field = modal.querySelector('[name="product"]');
			if (field) field.value = trigger.dataset.buyProduct;
		}
		modal.hidden = false; modal.classList.add('is-open'); document.body.classList.add('modal-open'); activeModal = modal;
		modal.querySelector('input:not([type="hidden"]),button,[href]')?.focus();
	});
	document.querySelectorAll('[data-modal-close],[data-modal-overlay]').forEach((node)=>node.addEventListener('click',close));
	document.addEventListener('keydown',(event)=>{if(event.key==='Escape')close();});
	document.querySelectorAll('[data-demo-modal-form]').forEach((form)=>form.addEventListener('submit',(event)=>{
		event.preventDefault();if(!form.reportValidity())return;
		const message=form.querySelector('[data-modal-message]');
		if(message){message.textContent='Демо-режим: сообщение не отправлено. Подключите обработчик формы перед запуском.';message.hidden=false;}
	}));
	const topButton=document.querySelector('[data-scroll-top]');
	topButton?.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
	window.addEventListener('scroll',()=>{if(topButton)topButton.classList.toggle('is-visible',window.scrollY>500);},{passive:true});
}