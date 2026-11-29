// Native secret input for API keys and tokens: masked by default, with an
// eye button that reveals the value. Uses the same Setting/TextComponent as
// every other settings row and the shared `--babylon-*` tokens.

import { Setting, setIcon } from 'obsidian';
import { tr } from '../../i18n';

export function addSecretInput(
	setting: Setting,
	currentValue: string,
	placeholder: string,
	onChange: (value: string) => void | Promise<void>,
): void {
	setting.addText((text) => {
		text.setPlaceholder(placeholder);
		text.setValue(currentValue);
		text.inputEl.type = 'password';
		text.inputEl.addClass('babylon-secret-input');
		text.inputEl.autocomplete = 'off';
		text.inputEl.spellcheck = false;
		text.onChange((value) => {
			void onChange(value);
		});
	});

	const control = setting.controlEl;
	if (!control) return;

	const reveal = control.createEl('button', {
		cls: 'babylon-secret-reveal',
		attr: {
			type: 'button',
			'aria-label': tr('settings-secret-reveal'),
			'aria-pressed': 'false',
		},
	});
	setIcon(reveal, 'eye');

	reveal.addEventListener('click', () => {
		const input = control.querySelector<HTMLInputElement>('.babylon-secret-input');
		if (!input) return;
		const show = input.type === 'password';
		input.type = show ? 'text' : 'password';
		setIcon(reveal, show ? 'eye-off' : 'eye');
		reveal.setAttribute('aria-pressed', String(show));
		reveal.setAttribute(
			'aria-label',
			show ? tr('settings-secret-hide') : tr('settings-secret-reveal'),
		);
	});
}
