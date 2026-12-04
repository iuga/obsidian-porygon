// Shared DOM pieces for the ask_user popovers: the custom-answer row used by
// both the questions wizard and the approval prompt, plus the small header and
// footer controls they both build.

import { setIcon } from "obsidian";
import type { AskUserResumeValue } from "../agent/tools/ask-user-types";

export interface AskUserWizardCallbacks {
	resolve: (reply: AskUserResumeValue) => void;
	onClose?: () => void;
}

const MAX_CUSTOM_INPUT_HEIGHT = 120;

function autoGrow(textarea: HTMLTextAreaElement): void {
	// The class forces `height: auto !important` so the next measurement sees
	// the full content height even after a previous inline height was set.
	textarea.addClass("is-measuring");
	const nextHeight = Math.min(textarea.scrollHeight, MAX_CUSTOM_INPUT_HEIGHT);
	textarea.removeClass("is-measuring");
	textarea.setCssProps({
		"--porygon-ask-custom-height": `${nextHeight}px`,
		"--porygon-ask-custom-overflow": textarea.scrollHeight > MAX_CUSTOM_INPUT_HEIGHT ? "auto" : "hidden",
	});
}

export interface CustomRowHandlers {
	toggle: () => void;
	input: (value: string) => void;
	enter: () => void;
	/** Called when an arrow key should leave the textarea for the options. */
	arrow?: (direction: -1 | 1) => void;
}

/**
 * Whether the caret sits on the line that an arrow key would leave: ArrowUp on
 * the first line, ArrowDown on the last. Multi-line text keeps normal caret
 * movement until the caret reaches that edge.
 */
function isCaretOnBoundaryLine(textarea: HTMLTextAreaElement, direction: -1 | 1): boolean {
	const caret = textarea.selectionStart ?? 0;
	const text = textarea.value;
	return direction === -1
		? !text.slice(0, caret).includes("\n")
		: !text.slice(caret).includes("\n");
}

export interface CustomRowElements {
	row: HTMLElement;
	indicator: HTMLButtonElement | null;
	textarea: HTMLTextAreaElement;
	setSelected: (selected: boolean) => void;
}

export function createCustomRow(
	parentEl: HTMLElement,
	multiple: boolean,
	value: string,
	selected: boolean,
	handlers: CustomRowHandlers,
	showIndicator = true,
): CustomRowElements {
	const row = parentEl.createDiv({
		cls: showIndicator ? "porygon-ask-custom-row" : "porygon-ask-custom-row porygon-ask-free-text",
	});
	const placeholder = showIndicator ? "Type your own answer" : "Type your answer";
	const indicator = showIndicator
		? row.createEl("button", {
			cls: "porygon-ask-custom-indicator",
			attr: {
				type: "button",
				role: multiple ? "checkbox" : "radio",
				"aria-checked": String(selected),
				title: "Type your own answer",
				"aria-label": "Type your own answer",
			},
		})
		: null;

	const textarea = row.createEl("textarea", {
		cls: "porygon-ask-custom-input",
		attr: {
			rows: "1",
			placeholder,
			"aria-label": placeholder,
		},
	});
	textarea.value = value;
	textarea.setSelectionRange(value.length, value.length);
	autoGrow(textarea);

	function setSelected(nextSelected: boolean): void {
		if (!indicator) {
			return;
		}
		row.toggleClass("is-selected", nextSelected);
		indicator.toggleClass("is-selected", nextSelected);
		indicator.setAttribute("aria-checked", String(nextSelected));
	}

	indicator?.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		handlers.toggle();
	});

	textarea.addEventListener("input", () => {
		autoGrow(textarea);
		handlers.input(textarea.value);
	});

	textarea.addEventListener("keydown", (event) => {
		if (event.isComposing || event.keyCode === 229) {
			return;
		}

		if ((event.key === "ArrowUp" || event.key === "ArrowDown") && handlers.arrow) {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
				return;
			}

			const direction = event.key === "ArrowUp" ? -1 : 1;
			if (!isCaretOnBoundaryLine(textarea, direction)) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			handlers.arrow(direction);
			return;
		}

		if (event.key !== "Enter" || event.shiftKey) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		handlers.enter();
	});

	setSelected(selected);

	return { row, indicator, textarea, setSelected };
}

export function createCloseButton(parentEl: HTMLElement, onClose: () => void): HTMLButtonElement {
	const button = parentEl.createEl("button", {
		cls: "porygon-ask-close",
		attr: { type: "button", title: "Close", "aria-label": "Close" },
	});
	setIcon(button, "x");
	button.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		onClose();
	});
	return button;
}

export function createFooterButton(parentEl: HTMLElement, text: string, cls: string): HTMLButtonElement {
	return parentEl.createEl("button", {
		cls: `porygon-ask-footer-button ${cls}`,
		text,
		attr: { type: "button" },
	});
}

export function createFooterIconButton(
	parentEl: HTMLElement,
	icon: string,
	label: string,
	cls: string,
): HTMLButtonElement {
	const button = parentEl.createEl("button", {
		cls: `porygon-ask-footer-button porygon-ask-icon-button ${cls}`,
		attr: { type: "button", title: label, "aria-label": label },
	});
	setIcon(button, icon);
	return button;
}

/**
 * Lets the user start typing into the custom row while hovering it, without
 * clicking or pressing Enter first. The triggering character is inserted
 * manually because that keydown already targeted another element.
 */
export function enableHoverTyping(
	containerEl: HTMLElement,
	getRow: () => CustomRowElements | null,
): void {
	containerEl.addEventListener("keydown", (event) => {
		if (event.defaultPrevented || event.isComposing) {
			return;
		}
		if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) {
			return;
		}

		const row = getRow();
		if (!row || !row.row.matches(":hover")) {
			return;
		}

		const active = document.activeElement;
		if (active === row.textarea) {
			return;
		}
		if (
			active instanceof HTMLElement
			&& (active.instanceOf(HTMLTextAreaElement) || active.instanceOf(HTMLInputElement) || active.isContentEditable)
		) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();

		const textarea = row.textarea;
		const start = textarea.selectionStart ?? textarea.value.length;
		const end = textarea.selectionEnd ?? start;
		textarea.value = textarea.value.slice(0, start) + event.key + textarea.value.slice(end);
		textarea.focus();
		const caret = start + event.key.length;
		textarea.setSelectionRange(caret, caret);
		textarea.dispatchEvent(new Event("input"));
	});
}
