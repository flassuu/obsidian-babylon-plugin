---
name: obsidian-native-ui
description: Designs and implements modern, native, theme-adaptive Obsidian plugin interfaces (PluginSettingTab, ItemView, Modal) with zero scroll jumps, surgical DOM updates, clean token architecture, Lucide icons instead of emojis, and full compatibility with light/dark and community themes. Use for any UI or CSS work in Babylon.
---

# Obsidian Native UI & Design Architecture

You are building UI for an **Obsidian plugin** (Electron / Chromium desktop & mobile). Your goal is to combine **modern, refined UI/UX craft** (clear visual hierarchy, tactile states, clean card/section grouping, smooth micro-interactions) with **100% native Obsidian integration** (respecting user themes, CSS variables, native controls, Lucide icons, and zero layout/scroll bugs).

## Babylon specifics

This repository already implements parts of this skill. Read them before adding anything new:

| Thing | Location |
|---|---|
| Plugin style sheet | `styles.css` (all classes and tokens use the `babylon-` prefix) |
| Design tokens | `.babylon-scope { --babylon-* }` at the top of `styles.css` |
| Scope class | `babylon-scope` on `containerEl` of every tab, modal and suggestion wrapper |
| Collapsible settings group | `src/settings/ui/CollapsibleSection.ts` (title, desc, Lucide `icon`) |
| Native settings toggle | `createObsidianToggle()` in the same file |
| Scroll/state preservation | `src/utils/scroll.ts` (`preserveReRenderState`) |
| UI strings | `src/i18n.ts` (`tr()`), never inline English/Russian |

Rules that follow from the project conventions:

- `styles.css` is fully tokenized: every colour, border, radius and transition
  goes through `--babylon-*`. Keep it that way; raw Obsidian colour variables
  are allowed only inside the `.babylon-scope` token block itself.
- Nested settings groups use `createCollapsible()`, not `<details>`, and toggles
  in headers use `createObsidianToggle()`. Every group header passes an `icon`
  and follows one layout: icon + title, muted description, control on the right.
  Foldable groups show a chevron on the right of the header, in the control area,
  vertically on the title line. One rule: a card that contains content shows a
  chevron and expands only while it is enabled; disabling hides the chevron and
  folds the card; a single-control row (e.g. Provider) does not fold.
- When a change reveals or hides settings, toggle a class on a dedicated
  container. Do not rebuild the settings tab.
- Check a UI change with `npm run build` and `npm run lint`.
- Reserve the scrollbar gutter (`scrollbar-gutter: stable`) only on the view
  that owns the content (e.g. `.vertical-tab-content:has(.babylon-scope)`), never
  globally, so other panes keep their normal scrollbar.

---

## 1. Golden Rules Against Scroll Jumps & Full Re-Renders (CRITICAL)

Never break the user's scroll position or focus state:

1. **NEVER call `this.display()` inside `onChange` or click handlers** for toggles, dropdowns, tabs, or accordions in `PluginSettingTab`. Calling `this.display()` wipes `containerEl`, resets `scrollTop` to `0`, and destroys keyboard focus.
2. **Surgical DOM Updates Only:**
   - For conditional sub-settings: create a dedicated sibling/child container (`const subContainer = containerEl.createDiv(...)`) right below the parent `Setting`, and toggle a CSS class (`is-hidden` / `is-open`) or re-render **only** `subContainer.empty()`, never the whole tab.
   - For list items or dynamic rows: update, insert, or remove **only** the targeted row element.
3. **Preserve Scroll & Focus Explicitly on Heavy Updates:** If a partial container rebuild is unavoidable, capture `const scrollEl = containerEl.closest('.vertical-tab-content') || containerEl;` and restore `scrollEl.scrollTop` immediately after DOM mutation.
4. **Safe Buttons & Anchors:**
   - Every `<button>` created via DOM or JSX MUST have `type="button"`.
   - Never use `<a href="#">` for interactive actions; use `<button type="button">` or Obsidian's `ExtraButtonComponent` / `ButtonComponent`.
   - Never call `.focus()` on off-screen elements during state toggles.
5. **Lifecycle-Safe Listeners:** In `ItemView`, `Modal`, or `Plugin`, always use `this.registerDomEvent(...)` and `this.registerEvent(...)` instead of raw `document.addEventListener` to prevent duplicate handlers and memory leaks across plugin reloads.

## 2. Strictly Lucide Icons — Never Use Emojis in UI (CRITICAL)

- **NEVER use emojis** (such as settings gear emojis, checkmarks, warning triangles, arrows, folder/file emojis, or decorative symbols) anywhere in plugin UI: not in setting names, descriptions, button labels, section headers, accordions, empty states, tooltips, or status badges.
- **ALWAYS use Lucide icons** (`setIcon(el, "...")` from `obsidian` or standard Lucide icons) for visual signifiers and actions.
- Keep icons visually consistent: set `flex-shrink: 0` inside flex containers so icons never squash or distort on narrow panels, and match icon stroke/size cleanly to surrounding text.
- Brand marks that Lucide does not ship (the Discord logo) are the only exception; keep them as a minimal inline SVG with a comment and match their optical size to Lucide icons.

## 3. Theme-Adaptive Token System (Modern + Customizable)

Never hardcode colors (`#hex`, `rgb()`), font families, or arbitrary z-indexes. Build a **2-tier CSS custom property architecture** in `styles.css`:

### Tier 1: Plugin Design Tokens (Scoped & Customizable)

Define all visual tokens under a unique plugin root class/prefix (e.g., `.my-plugin-root` or `--my-plugin-*`) mapped to Obsidian's semantic variables by default:

```css
/* Replace `my-plugin` with the actual plugin slug */
.my-plugin-scope {
	/* Surfaces */
	--my-plugin-bg-base: var(--background-primary);
	--my-plugin-bg-surface: var(--background-secondary);
	--my-plugin-bg-elevated: var(--background-primary-alt);
	--my-plugin-bg-hover: var(--background-modifier-hover);
	--my-plugin-bg-active: var(--background-modifier-active-hover);

	/* Typography */
	--my-plugin-text-primary: var(--text-normal);
	--my-plugin-text-secondary: var(--text-muted);
	--my-plugin-text-faint: var(--text-faint);
	--my-plugin-text-on-accent: var(--text-on-accent);

	/* Borders & Accents */
	--my-plugin-border: var(--background-modifier-border);
	--my-plugin-border-hover: var(--background-modifier-border-hover);
	--my-plugin-border-focus: var(--background-modifier-border-focus);
	--my-plugin-accent: var(--interactive-accent);
	--my-plugin-accent-hover: var(--interactive-accent-hover);

	/* Geometry & Motion */
	--my-plugin-radius-sm: var(--radius-s);
	--my-plugin-radius-md: var(--radius-m);
	--my-plugin-radius-lg: var(--radius-l);
	--my-plugin-transition: 160ms cubic-bezier(0.2, 0, 0, 1);
}
```

### Tier 2: Theme & Preset Overrides

- Because components consume `--my-plugin-*` tokens, the UI automatically adapts to **Light mode, Dark mode, Minimal, Catppuccin, Dracula**, and any community theme—while still allowing optional plugin theme presets or user accent overrides cleanly in one place.
- Never use `!important` unless overriding a known conflicting Obsidian core rule.

## 4. Visual Hierarchy & Modern Craft in Obsidian

Make interfaces look intentionally designed—clean, spacious, and scannable—without fighting Obsidian's native aesthetic:

1. **Native Controls First:**
   - In `PluginSettingTab` and `Modal`, use Obsidian's `new Setting(containerEl)` with `.setName()`, `.setDesc()`, `.addToggle()`, `.addDropdown()`, `.addText()`, `.addSlider()`, and `.addExtraButton()`.
   - Render icons via `setIcon(el, "lucide-name")` rather than emojis or custom hand-drawn SVG blobs.
2. **Modern Section & Card Grouping:**
   - Avoid endless flat lists of 20+ ungrouped settings. Group related settings into logical sections with `.setHeading()` or subtle surface cards (`background: var(--my-plugin-bg-surface); border: 1px solid var(--my-plugin-border); border-radius: var(--my-plugin-radius-md); padding: 12px 16px;`).
   - Maintain a consistent spacing scale (`4px`, `8px`, `12px`, `16px`, `24px`).
3. **Clean Collapsible Sections (Accordions):**
   - Structure each collapsible block as:
     1. Header row (button with `type="button"`, `aria-expanded="true|false"`, and a Lucide chevron icon such as `"chevron-right"` rotated via CSS when expanded).
     2. Dedicated content wrapper (`div`) toggled via CSS class (`is-expanded`), without destroying inner inputs when collapsed so user state and scroll stay intact.
4. **Tactile Interactive States & Accessibility:**
   - Every interactive custom element must define `:hover`, `:active`, `:focus-visible` (using `box-shadow: 0 0 0 2px var(--my-plugin-border-focus)`), and `[disabled]` / `.is-disabled` (`opacity: 0.5; pointer-events: none`).
   - Ensure text never overflows narrow sidebars (`min-width: 0` on flex children, `overflow-wrap: anywhere` or `text-overflow: ellipsis` where appropriate).
5. **No AI UI Clutter:**
   - Avoid excessive drop-shadows, neon gradients, redundant badges, or unnecessary wrapper `<div>` nesting. Keep DOM shallow and semantic.

## 5. Reference Pattern: Dependent Sub-Settings Without Scroll Reset

Use this exact pattern whenever toggling a setting reveals child options:

```ts
new Setting(containerEl)
  .setName("Enable custom formatting")
  .setDesc("Configure template rules for exported notes.")
  .addToggle((toggle) =>
    toggle.setValue(this.plugin.settings.customFormat).onChange(async (value) => {
      this.plugin.settings.customFormat = value;
      await this.plugin.saveSettings();
      subSettingsEl.toggleClass("is-hidden", !value);
    })
  );

const subSettingsEl = containerEl.createDiv({
  cls: ["my-plugin-subsettings", !this.plugin.settings.customFormat ? "is-hidden" : ""],
});

new Setting(subSettingsEl)
  .setName("Template pattern")
  .addText((text) =>
    text.setValue(this.plugin.settings.pattern).onChange(async (value) => {
      this.plugin.settings.pattern = value;
      await this.plugin.saveSettings();
    })
  );
```

```css
.my-plugin-subsettings {
  margin-left: 12px;
  padding-left: 14px;
  border-left: 2px solid var(--my-plugin-border);
}

.my-plugin-subsettings.is-hidden {
  display: none;
}
```

## 6. Pre-Completion Verification Checklist

Before finishing any UI or CSS task, verify every item:
- [ ] **No `this.display()` abuse:** Toggling switches, tabs, or accordions never rebuilds the entire tab or jumps scroll to top.
- [ ] **Buttons safe:** All `<button>` elements have `type="button"`.
- [ ] **Lucide only, zero emojis:** No emojis appear anywhere in the UI; all icons use Lucide (`setIcon` / Lucide icons).
- [ ] **100% Tokenized CSS:** Zero hardcoded hex/rgb colors; all classes and variables are prefixed with the plugin's slug.
- [ ] **Theme resilience:** Looks clean in both Dark and Light modes and doesn't break with custom border-radius/font themes.
- [ ] **Responsive width:** Works cleanly both in the wide Settings modal (`~700px+`) and in a narrow sidebar leaf (`~260px`).
- [ ] **Clean teardown:** All custom DOM/events are cleaned up properly on `onClose()` / `onunload()`.

---

## 7. Inputs: one native contract

Every input in the plugin follows the same pattern. Do not hand-roll `<input>`
inside settings rows.

- **Settings rows** — `new Setting(container).setName(...).setDesc(...)` plus one
  component. Never build the row markup by hand.
- **Folder fields** — `addFolderPicker(setting, app, value, onChange)` in
  `src/settings/ui/FolderPicker.ts` (native folder suggestions).
- **File / template fields** — `addFilePicker(...)` (native markdown-file
  suggestions). A path field must never be a bare `addText`.
- **Secrets** (API keys, OAuth tokens) — `addSecretInput(...)` in
  `src/settings/ui/SecretInput.ts`: a password-masked field plus a Lucide
  `eye`/`eye-off` reveal button. Never store or show a key in plain text by
  default.
- **Free text** — `addText`; **numbers** — `addText` with
  `inputEl.type = 'number'`; **choices** — `addDropdown`.
- **Modal / form fields** — build with `container.createEl('input', { attr: { type } })`
  and the `babylon-form-*` classes. Same radius, focus ring and hover as the
  settings inputs.
- All inputs consume the shared tokens: `--babylon-radius-control`,
  `--babylon-border`, `--babylon-border-hover`, `--babylon-border-focus`,
  `--babylon-bg-elevated`, `--babylon-text-primary`.

If a new input kind appears, add a helper next to the existing ones and reuse
it; do not introduce a second visual style.
