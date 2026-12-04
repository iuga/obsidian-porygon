// Progress segments for the questions wizard.

import type { AskUserQuestion } from "../agent/tools/ask-user-types";
import { isAnswered, type AskUserWizardState } from "./ask-user-state";

export interface AskUserProgress {
	/** Updates every segment, or only one when `index` is provided. */
	update: (state: AskUserWizardState, index?: number) => void;
}

export function createProgressSegments(
	parentEl: HTMLElement,
	questions: AskUserQuestion[],
	onSelect: (index: number) => void,
): AskUserProgress {
	const segments = questions.map((question, index) => {
		const segment = parentEl.createEl("button", {
			cls: "porygon-ask-progress-segment",
			attr: {
				type: "button",
				title: question.header,
				"aria-label": `Question ${index + 1}: ${question.header}`,
			},
		});
		segment.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			onSelect(index);
		});
		return segment;
	});

	function updateOne(state: AskUserWizardState, index: number): void {
		const segment = segments[index];
		const question = state.questions[index];
		const draft = state.drafts[index];
		if (!segment || !question || !draft) {
			return;
		}

		segment.toggleClass("is-active", index === state.index);
		segment.toggleClass("is-answered", isAnswered(question, draft));
		segment.toggleClass("is-skipped", draft.skipped);
	}

	return {
		update: (state, index) => {
			if (index !== undefined) {
				updateOne(state, index);
				return;
			}
			segments.forEach((_, segmentIndex) => updateOne(state, segmentIndex));
		},
	};
}
