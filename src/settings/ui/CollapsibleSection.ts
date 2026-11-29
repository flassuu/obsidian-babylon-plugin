// Obsidian-native settings group built on plain divs - the same structure
// Obsidian's own settings use (.setting-group / .setting-item-heading /
// .setting-items). No <details>/<summary>: open state is driven only by a
// CSS class, so header clicks never fold unless we wire them explicitly.

import { setIcon } from 'obsidian';

export interface CollapsibleConfig {
	title: string;
	desc?: string;
	// optional Lucide icon shown before the title
	icon?: string;
	defaultOpen?: boolean;
	// stable id used to preserve open state across settings re-renders
	key?: string;
	// 1 = top-level group, higher = nested deeper
	level?: number;
	// optional right-side header control (toggle / buttons)
	headerControl?: (controls: HTMLElement) => void;
	// when false the header is a plain heading: clicking it never folds/unfolds
	// and no chevron is shown (e.g. a media-type switch or a single control row)
	toggleable?: boolean;
}

export interface CollapsibleSection {
	details: HTMLElement;
	body: HTMLElement;
	setOpen(open: boolean): void;
	isOpen(): boolean;
	// switch foldability at runtime: off hides the chevron and folds the card
	setFoldable(foldable: boolean): void;
}

export function createCollapsible(
	container: HTMLElement,
	config: CollapsibleConfig,
): CollapsibleSection {
	const group = container.createDiv({
		cls: `setting-group babylon-collapsible babylon-collapsible-level-${config.level ?? 1}`,
	});
	if (config.key) group.dataset.collapseKey = config.key;

	let foldable = config.toggleable !== false;

	const header = group.createDiv({ cls: 'babylon-collapsible-header' });

	// title block: icon + title on one line, description below
	const name = header.createDiv({ cls: 'babylon-collapsible-name' });
	const titleRow = name.createDiv({ cls: 'babylon-collapsible-title' });
	if (config.icon) {
		const iconEl = titleRow.createSpan({ cls: 'babylon-collapsible-icon' });
		setIcon(iconEl, config.icon);
	}
	titleRow.createSpan({ cls: 'babylon-collapsible-title-text', text: config.title });
	if (config.desc) {
		name.createDiv({ text: config.desc, cls: 'babylon-collapsible-desc' });
	}

	// right-side group: [toggle/dropdown] then [chevron], so the chevron always
	// sits after the control, at the far right of the header
	const controls = header.createDiv({ cls: 'babylon-collapsible-controls' });
	if (config.headerControl) config.headerControl(controls);
	// interactive controls must not fold the group when clicked
	controls.addEventListener('click', (e) => e.stopPropagation());

	const chevron = controls.createSpan({ cls: 'babylon-collapsible-chevron' });
	setIcon(chevron, 'chevron-right');
	chevron.setAttribute('role', 'button');
	chevron.tabIndex = 0;

	// empty search slot - present in native Obsidian groups too
	group.createDiv({ cls: 'setting-group-search', attr: { tabindex: '-1' } });

	const body = group.createDiv({ cls: 'setting-items babylon-collapsible-body' });

	const applyState = (open: boolean): void => {
		group.toggleClass('is-open', open);
		if (foldable) header.setAttribute('aria-expanded', String(open));
	};

	const toggle = (): void => {
		if (!foldable) return;
		applyState(!group.classList.contains('is-open'));
	};

	chevron.addEventListener('click', (event) => {
		event.stopPropagation();
		toggle();
	});
	chevron.addEventListener('keydown', (event) => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		event.stopPropagation();
		toggle();
	});

	// foldable groups fold on click and on Enter/Space
	header.addEventListener('click', () => toggle());
	header.addEventListener('keydown', (event) => {
		// only the header itself: keys typed inside a header control must pass through
		if (event.target !== header) return;
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		toggle();
	});

	const applyFoldable = (on: boolean): void => {
		foldable = on;
		group.toggleClass('is-foldable', on);
		header.toggleClass('mod-static', !on);
		chevron.toggleClass('babylon-hidden', !on);
		if (on) {
			header.setAttribute('role', 'button');
			header.tabIndex = 0;
		} else {
			header.removeAttribute('role');
			header.removeAttribute('tabindex');
			header.removeAttribute('aria-expanded');
			applyState(false);
		}
	};

	applyState(config.defaultOpen ?? false);
	applyFoldable(config.toggleable !== false);

	return {
		details: group,
		body,
		setOpen: applyState,
		isOpen: () => group.classList.contains('is-open'),
		setFoldable: applyFoldable,
	};
}

// Obsidian-native toggle switch (.checkbox-container). Themes style it natively.
export function createObsidianToggle(
	container: HTMLElement,
	checked: boolean,
	onChange: (checked: boolean) => void,
	ariaLabel?: string,
): HTMLElement {
	const label = container.createEl('label', { cls: 'checkbox-container' });
	if (checked) label.addClass('is-enabled');
	if (ariaLabel) label.setAttribute('aria-label', ariaLabel);

	const input = label.createEl('input', { attr: { type: 'checkbox' } });
	input.checked = checked;

	input.addEventListener('change', () => {
		const on = input.checked;
		label.toggleClass('is-enabled', on);
		onChange(on);
	});

	return label;
}
