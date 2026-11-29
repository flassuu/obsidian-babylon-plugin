// Minimal runtime stub of the Obsidian API for unit tests.
// Only the surface touched by the tested modules is implemented.
// The stub never touches the DOM: tests run in a plain node environment.

export class App {}

export class TFile {
	path: string;
	name: string;
	basename: string;
	extension: string;

	constructor(path: string) {
		this.path = path;
		const name = path.split('/').pop() ?? path;
		this.name = name;
		const dot = name.lastIndexOf('.');
		this.basename = dot > 0 ? name.slice(0, dot) : name;
		this.extension = dot > 0 ? name.slice(dot + 1) : '';
	}
}

export class TFolder {
	constructor(public path: string) {}
}

export class Modal {
	app: App;
	contentEl = {} as HTMLElement;
	titleEl = {} as HTMLElement;

	constructor(app: App) {
		this.app = app;
	}

	open(): void {}
	close(): void {}
}

export class SuggestModal extends Modal {
	setPlaceholder(_text: string): void {}
	setInstructions(_instructions: unknown[]): void {}
}

export class FuzzySuggestModal extends SuggestModal {}

export class Notice {
	constructor(_message: string) {}
}

export class Setting {
	setName(_name: string): this { return this; }
	setDesc(_desc: string): this { return this; }
	setHeading(): this { return this; }
	setClass(_cls: string): this { return this; }
	addText(_cb: (component: TextComponent) => void): this { return this; }
	addTextArea(_cb: (component: TextComponent) => void): this { return this; }
	addButton(_cb: (component: ButtonComponent) => void): this { return this; }
	addToggle(_cb: (component: ToggleComponent) => void): this { return this; }
	addDropdown(_cb: (component: DropdownComponent) => void): this { return this; }
	addExtraButton(_cb: (component: ButtonComponent) => void): this { return this; }
}

export class TextComponent {
	inputEl = {} as HTMLInputElement;
	setPlaceholder(_text: string): this { return this; }
	setValue(_value: string): this { return this; }
	onChange(_cb: (value: string) => void): this { return this; }
}

export class ButtonComponent {
	setButtonText(_text: string): this { return this; }
	setIcon(_icon: string): this { return this; }
	setTooltip(_tooltip: string): this { return this; }
	setCta(): this { return this; }
	onClick(_cb: () => void): this { return this; }
}

export class ToggleComponent {
	setValue(_value: boolean): this { return this; }
	onChange(_cb: (value: boolean) => void): this { return this; }
}

export class DropdownComponent {
	addOption(_value: string, _label: string): this { return this; }
	setValue(_value: string): this { return this; }
	onChange(_cb: (value: string) => void): this { return this; }
}

export class Plugin {}
export class PluginSettingTab {}
export class Component {}

export function setIcon(_el: HTMLElement, _icon: string): void {}
export function setTooltip(_el: HTMLElement, _text: string): void {}

export function parseYaml(_yaml: string): unknown {
	return {};
}

export function normalizePath(path: string): string {
	return path.replace(/^\/+|\/+$/g, '');
}

export async function requestUrl(): Promise<never> {
	throw new Error('requestUrl is not available in unit tests');
}

export const Platform = { isMobile: false, isDesktop: true };
