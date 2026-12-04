// Compact approval prompt for requestApproval / withApproval. It keeps the
// existing string contract (`""` means deny) and reuses the shared custom row
// so typing a reason behaves like the questions wizard.

import { APPROVE_LABEL, type AskUserApprovalPayload } from "../agent/tools/ask-user-types";
import {
	createCloseButton,
	createCustomRow,
	createFooterButton,
	enableHoverTyping,
	type AskUserWizardCallbacks,
} from "./ask-user-dom";
import { createOptionList } from "./ask-user-option-list";
import type { PopoverConfig } from "./popover";

export function createApprovalPrompt(
	panelEl: HTMLElement,
	payload: AskUserApprovalPayload,
	callbacks: AskUserWizardCallbacks,
): PopoverConfig {
	let selected: string | null = payload.options[0] ?? APPROVE_LABEL;
	let customText = "";
	let customSelected = false;

	const headerEl = panelEl.createDiv({ cls: "porygon-ask-header" });
	headerEl.createDiv({ cls: "porygon-ask-title", text: "Approval" });
	const headerActions = headerEl.createDiv({ cls: "porygon-ask-header-actions" });
	createCloseButton(headerActions, () => callbacks.resolve(""));

	panelEl.createDiv({ cls: "porygon-ask-question", text: payload.question });

	const optionList = createOptionList(
		panelEl,
		payload.options.map((label) => ({ label })),
		{
			multiple: false,
			wrapText: false,
			onActivate: (index) => {
				selected = payload.options[index] ?? null;
				customSelected = false;
				syncApproval();
			},
		},
	);

	const customRow = createCustomRow(panelEl, false, "", false, {
		toggle: () => {
			customSelected = !customSelected;
			if (customSelected) {
				selected = null;
			}
			syncApproval();
			if (customSelected) {
				customRow.textarea.focus();
			}
		},
		input: (value) => {
			customText = value;
			customSelected = value.trim().length > 0;
			if (customSelected) {
				selected = null;
			}
			syncApproval();
		},
		enter: () => settleApproval(),
		arrow: (direction) => {
			const index = selected
				? Math.max(0, payload.options.indexOf(selected))
				: direction === -1 ? payload.options.length - 1 : 0;
			optionList.buttons[index]?.focus();
		},
	});

	const footerEl = panelEl.createDiv({ cls: "porygon-ask-footer" });
	const footerActions = footerEl.createDiv({ cls: "porygon-ask-footer-actions" });
	const sendButton = createFooterButton(footerActions, "Send", "mod-cta porygon-ask-send");

	function settleApproval(): void {
		const reply = customSelected ? customText.trim() : (selected ?? "");
		callbacks.resolve(reply);
	}

	function syncApproval(): void {
		optionList.sync(!customSelected && selected ? [selected] : []);
		customRow.setSelected(customSelected);
		sendButton.disabled = !selected && !(customSelected && customText.trim().length > 0);
	}

	sendButton.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		settleApproval();
	});

	enableHoverTyping(panelEl, () => customRow);

	syncApproval();
	window.requestAnimationFrame(() => optionList.buttons[0]?.focus());

	return {
		closeOnOutsideClick: false,
		onKeydown: (event) => {
			if (event.key !== "Escape") {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			callbacks.resolve("");
		},
		onClose: () => callbacks.onClose?.(),
	};
}
