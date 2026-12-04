// Renders the clickable option rows shared by the questions wizard and the
// approval prompt. `wrapText` keeps the approval markup flat (indicator +
// label) while the wizard nests the label and description in a column.

import type { AskUserOption } from "../agent/tools/ask-user-types";

export interface OptionListConfig {
	multiple: boolean;
	wrapText: boolean;
	onActivate: (index: number) => void;
}

export interface OptionList {
	element: HTMLElement;
	buttons: HTMLButtonElement[];
	labels: string[];
	sync: (selected: readonly string[]) => void;
}

export function createOptionList(
	parentEl: HTMLElement,
	options: AskUserOption[],
	config: OptionListConfig,
): OptionList {
	const element = parentEl.createDiv({
		cls: "porygon-ask-options",
		attr: { role: config.multiple ? "group" : "radiogroup" },
	});
	const labels = options.map((option) => option.label);

	const buttons = options.map((option, index) => {
		const button = element.createEl("button", {
			cls: "porygon-ask-option",
			attr: {
				type: "button",
				role: config.multiple ? "checkbox" : "radio",
				"aria-checked": "false",
			},
		});
		button.createSpan({ cls: "porygon-ask-option-indicator" });
		const textEl = config.wrapText ? button.createSpan({ cls: "porygon-ask-option-text" }) : button;
		textEl.createSpan({ cls: "porygon-ask-option-label", text: option.label });
		if (config.wrapText && option.description) {
			textEl.createSpan({ cls: "porygon-ask-option-description", text: option.description });
		}

		button.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			config.onActivate(index);
		});

		return button;
	});

	function sync(selected: readonly string[]): void {
		buttons.forEach((button, index) => {
			const isSelected = selected.includes(labels[index] ?? "");
			button.toggleClass("is-selected", isSelected);
			button.setAttribute("aria-checked", String(isSelected));
		});
	}

	sync([]);

	return { element, buttons, labels, sync };
}
