// Browser-style tab bar for the settings page. All panels are built once and
// switching only toggles a class, so scroll position, focus and inner form
// state survive tab changes (no container rebuild, no display() call).

import { setIcon } from 'obsidian';
import { tr } from '../../i18n';

export interface TabDefinition {
	id: string;
	label: string;
	icon?: string;
	// muted, non-interactive tab announced with a "coming soon" tooltip
	comingSoon?: boolean;
	render: (body: HTMLElement) => void;
}

export interface TabController {
	setActive(id: string): void;
	activeId(): string;
}

export function createTabs(
	container: HTMLElement,
	tabs: TabDefinition[],
	initialId?: string,
): TabController {
	const bar = container.createDiv({ cls: 'babylon-tabs', attr: { role: 'tablist' } });
	const panelsHost = container.createDiv({ cls: 'babylon-tabs-panels' });

	const buttons = new Map<string, HTMLButtonElement>();
	const panels = new Map<string, HTMLElement>();
	const enabled = new Set(tabs.filter((t) => !t.comingSoon).map((t) => t.id));

	const activate = (id: string): void => {
		if (!enabled.has(id)) return;
		const target = panels.get(id);
		if (!target) return;
		for (const [tabId, panel] of panels) {
			panel.toggleClass('is-active', tabId === id);
		}
		for (const [tabId, btn] of buttons) {
			const on = tabId === id;
			btn.toggleClass('is-active', on);
			btn.setAttribute('aria-selected', String(on));
			btn.tabIndex = on ? 0 : -1;
		}
	};

	for (const tab of tabs) {
		const btn = bar.createEl('button', {
			cls: 'babylon-tab' + (tab.comingSoon ? ' is-disabled' : ''),
			attr: { type: 'button', role: 'tab', id: `babylon-tab-${tab.id}` },
		});
		if (tab.comingSoon) {
			btn.setAttribute('aria-disabled', 'true');
			btn.setAttribute('title', tr('settings-tab-coming-soon'));
			btn.tabIndex = -1;
		}
		if (tab.icon) {
			const iconEl = btn.createSpan({ cls: 'babylon-tab-icon' });
			setIcon(iconEl, tab.icon);
		}
		btn.createSpan({ cls: 'babylon-tab-label', text: tab.label });
		if (!tab.comingSoon) {
			btn.addEventListener('click', () => activate(tab.id));
		}

		const panel = panelsHost.createDiv({
			cls: 'babylon-tab-panel',
			attr: { role: 'tabpanel', 'aria-labelledby': `babylon-tab-${tab.id}` },
		});
		buttons.set(tab.id, btn);
		panels.set(tab.id, panel);
		tab.render(panel);
		// a disabled tab has no reachable panel
		panel.toggleClass('is-hidden', !!tab.comingSoon);
	}

	// arrow keys move focus/selection across enabled tabs, like native tabs
	bar.addEventListener('keydown', (event) => {
		const ids = tabs.filter((t) => !t.comingSoon).map((t) => t.id);
		const current = ids.findIndex((id) => buttons.get(id)?.classList.contains('is-active'));
		if (current === -1) return;
		let next = current;
		if (event.key === 'ArrowRight') next = (current + 1) % ids.length;
		else if (event.key === 'ArrowLeft') next = (current - 1 + ids.length) % ids.length;
		else return;
		event.preventDefault();
		const nextId = ids[next];
		if (!nextId) return;
		activate(nextId);
		buttons.get(nextId)?.focus();
	});

	const startId = initialId && enabled.has(initialId) ? initialId : tabs.find((t) => enabled.has(t.id))?.id;
	if (startId) activate(startId);

	return {
		setActive: activate,
		activeId: () => tabs.find((t) => buttons.get(t.id)?.classList.contains('is-active'))?.id ?? '',
	};
}
