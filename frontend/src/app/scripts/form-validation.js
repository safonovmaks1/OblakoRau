// ПРОВЕРКА ФОРМ С ОФОРМЛЕНИЕМ ОШИБОК КАК В СТАРОМ ПРОЕКТЕ
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getWrapper(input) {
	return input.closest('label') || input.parentElement;
}

function getMessage(input) {
	const wrapper = getWrapper(input);
	if (!wrapper) return null;
	let node = wrapper.querySelector(':scope > .form__error');
	if (!node) {
		node = document.createElement('span');
		node.className = 'form__error';
		node.setAttribute('role', 'alert');
		wrapper.prepend(node);
	}
	return node;
}

function getError(input, form) {
	if (input.disabled || input.type === 'hidden') return '';
	if (input.type === 'radio') {
		const group = [...form.querySelectorAll('input[type="radio"]')].filter((node) => node.name === input.name);
		return group.some((node) => node.checked) ? '' : 'Выберите один из вариантов';
	}
	if (input.type === 'checkbox') return input.required && !input.checked ? 'Необходимо дать согласие' : '';
	if (input.required && !String(input.value || '').trim()) return 'Заполните обязательное поле';
	if (input.type === 'email' && input.value.trim() && !EMAIL_PATTERN.test(input.value.trim())) return 'Некорректный E-mail';
	if (input.minLength > 0 && input.value && input.value.length < input.minLength) return `Минимум ${input.minLength} символов`;
	if (input.type === 'tel' && input.required && input.value.replace(/\D/g, '').length < 10) return 'Введите корректный телефон';
	return '';
}

function setFieldError(input, message) {
	const wrapper = getWrapper(input);
	if (!wrapper) return;
	const error = getMessage(input);
	input.classList.toggle('_error', Boolean(message));
	input.setAttribute('aria-invalid', String(Boolean(message)));
	wrapper.classList.toggle('has-error', Boolean(message));
	if (error) {
		error.textContent = message;
		error.hidden = !message;
	}
}

export function validateForm(form) {
	if (!form) return false;
	let valid = true;
	const fields = [...form.querySelectorAll('input[required], textarea[required], select[required]')];
	const checkedRadioNames = new Set();
	fields.forEach((input) => {
		if (input.type === 'radio') {
			if (checkedRadioNames.has(input.name)) return;
			checkedRadioNames.add(input.name);
		}
		const message = getError(input, form);
		setFieldError(input, message);
		if (message) valid = false;
	});
	const password = form.querySelector('input[name="password"]');
	const confirmation = form.querySelector('input[name="confirm_password"]');
	if (password && confirmation && confirmation.value && password.value !== confirmation.value) {
		setFieldError(confirmation, 'Пароли не совпадают');
		valid = false;
	}
	return valid;
}

export function initFormValidation() {
	document.querySelectorAll([
		'[data-auth-form]', '[data-registration-form]', '[data-reset-form]',
		'[data-profile-form]', '[data-subscription-form]', '[data-password-form]',
		'[data-checkout-form]',
	].join(',')).forEach((form) => { form.noValidate = true; });

	document.addEventListener('input', (event) => {
		const input = event.target;
		if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement)) return;
		const form = input.form;
		if (!form || !input.classList.contains('_error')) return;
		const message = getError(input, form);
		setFieldError(input, message);
		if (input.name === 'password' || input.name === 'confirm_password') {
			const confirmation = form.querySelector('input[name="confirm_password"]');
			if (confirmation?.classList.contains('_error') && confirmation.value) {
				setFieldError(confirmation, form.elements.password?.value === confirmation.value ? '' : 'Пароли не совпадают');
			}
		}
	});
	document.addEventListener('change', (event) => {
		const input = event.target;
		if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return;
		if (!input.form) return;
		if (input.type === 'radio') {
			const group = [...input.form.querySelectorAll('input[type="radio"]')].filter((node) => node.name === input.name);
			if (group.some((node) => node.checked)) group.forEach((node) => setFieldError(node, ''));
			return;
		}
		if (!input.classList.contains('_error')) return;
		setFieldError(input, getError(input, input.form));
	});
}
