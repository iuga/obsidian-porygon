// Entry point for the ask popover: picks the questions wizard or the compact
// approval prompt and wraps both in the shared panel element.

import type { AskUserInterruptPayload } from "../agent/tools/ask-user-types";
import { createApprovalPrompt } from "./ask-user-approval";
import type { AskUserWizardCallbacks } from "./ask-user-dom";
import { createQuestionsWizard } from "./ask-user-wizard";
import type { PopoverConfig } from "./popover";

export function buildAskUserWizard(
	rootEl: HTMLElement,
	payload: AskUserInterruptPayload,
	callbacks: AskUserWizardCallbacks,
): PopoverConfig {
	const panel = rootEl.createDiv({ cls: "porygon-ask-panel" });

	if (payload.kind === "approval") {
		panel.addClass("porygon-ask-approval");
		return createApprovalPrompt(panel, payload, callbacks);
	}

	panel.addClass("porygon-ask-wizard");
	return createQuestionsWizard(panel, payload, callbacks);
}
