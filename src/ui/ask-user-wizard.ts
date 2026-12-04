// Ask-user popover UI: a one-question-at-a-time wizard for question payloads.
// The approval prompt lives in ask-user-approval.ts; ask-user-panel.ts is the
// entry point that picks between the two.
//
// The custom textarea is deliberately dumb: typing only updates state, Enter
// advances or submits, Shift+Enter inserts a newline, and blur never submits.
// Digit keys are never treated as option shortcuts (that bug lost focus and
// submitted early in the previous implementation).

import {
	type AskUserQuestionsPayload,
	type AskUserReply,
} from "../agent/tools/ask-user-types";
import {
	buildAnswers,
	createWizardState,
	goNext,
	isAnswered,
	pickOption,
	setCustomSelected,
	setCustomText,
	skipQuestion,
} from "./ask-user-state";
import {
	createCloseButton,
	createCustomRow,
	createFooterIconButton,
	enableHoverTyping,
	type AskUserWizardCallbacks,
	type CustomRowElements,
} from "./ask-user-dom";
import { canNavigateWithArrow, moveFocusByOffset } from "./ask-user-keyboard";
import { createOptionList, type OptionList } from "./ask-user-option-list";
import { createProgressSegments } from "./ask-user-progress";
import type { PopoverConfig } from "./popover";

export function createQuestionsWizard(
	panelEl: HTMLElement,
	payload: AskUserQuestionsPayload,
	callbacks: AskUserWizardCallbacks,
): PopoverConfig {
	const state = createWizardState(payload.questions);
	const total = state.questions.length;

	const headerEl = panelEl.createDiv({ cls: "porygon-ask-header" });
	const titleEl = headerEl.createDiv({ cls: "porygon-ask-title" });
	const headerActions = headerEl.createDiv({ cls: "porygon-ask-header-actions" });
	const progressEl = headerActions.createDiv({ cls: "porygon-ask-progress" });
	const bodyEl = panelEl.createDiv({ cls: "porygon-ask-body" });
	const footerEl = panelEl.createDiv({ cls: "porygon-ask-footer" });

	const footerActions = footerEl.createDiv({ cls: "porygon-ask-footer-actions" });
	const backButton = createFooterIconButton(footerActions, "arrow-left", "Back", "porygon-ask-back");
	const nextButton = createFooterIconButton(footerActions, "arrow-right", "Next", "mod-cta porygon-ask-next");

	const progress = total > 1
		? createProgressSegments(progressEl, state.questions, (index) => navigateTo(index))
		: null;
	if (!progress) {
		progressEl.remove();
	}

	let optionList: OptionList | null = null;
	let customRow: CustomRowElements | null = null;
	let focusFrame: number | null = null;

	const currentQuestion = () => state.questions[state.index];
	const currentDraft = () => state.drafts[state.index];

	function dismissalReply(): AskUserReply {
		return { answers: state.questions.map(() => []), dismissed: true };
	}

	function syncSelection(): void {
		const draft = currentDraft();
		if (!draft) {
			return;
		}

		optionList?.sync(draft.selected);
		customRow?.setSelected(draft.customSelected);
		progress?.update(state, state.index);
	}

	function updateNavigation(): void {
		backButton.hidden = state.index === 0;
		const nextLabel = state.index === total - 1 ? "Submit" : "Next";
		nextButton.setAttribute("aria-label", nextLabel);
		nextButton.setAttribute("title", nextLabel);
	}

	function focusCurrentStep(): void {
		const question = currentQuestion();
		const draft = currentDraft();
		if (!question || !draft) {
			return;
		}

		if (!optionList) {
			customRow?.textarea.focus();
			return;
		}

		const selectedIndex = optionList.labels.findIndex((label) => draft.selected.includes(label));
		optionList.buttons[selectedIndex >= 0 ? selectedIndex : 0]?.focus();
	}

	function scheduleFocus(): void {
		if (focusFrame !== null) {
			window.cancelAnimationFrame(focusFrame);
		}
		focusFrame = window.requestAnimationFrame(() => {
			focusFrame = null;
			focusCurrentStep();
		});
	}

	function submitAll(): void {
		callbacks.resolve({ answers: buildAnswers(state) });
	}

	/**
	 * Marks an unanswered question skipped so the final answer stays empty
	 * unless the user returns and edits it again.
	 */
	function skipIfUnanswered(): void {
		const question = currentQuestion();
		const draft = currentDraft();
		if (question && draft && !isAnswered(question, draft)) {
			skipQuestion(state, state.index);
		}
	}

	function navigateTo(index: number): void {
		if (index === state.index || index < 0 || index >= total) {
			return;
		}

		skipIfUnanswered();
		state.index = index;
		renderStep();
	}

	function advance(): void {
		const question = currentQuestion();
		const draft = currentDraft();
		if (!question || !draft) {
			return;
		}

		skipIfUnanswered();
		if (state.index === total - 1) {
			submitAll();
			return;
		}

		goNext(state);
		renderStep();
	}

	function optionFocusTargets(): HTMLElement[] {
		const targets: HTMLElement[] = optionList ? [...optionList.buttons] : [];
		if (customRow?.indicator) {
			targets.push(customRow.indicator);
		}
		return targets;
	}

	function focusOptionAtOffset(offset: number): void {
		moveFocusByOffset(optionFocusTargets(), offset);
	}

	/**
	 * Moves focus out of the custom textarea and into the options. The selected
	 * option wins; otherwise ArrowUp enters at the end of the list and
	 * ArrowDown at the start, matching where the caret came from.
	 */
	function focusOptionFromCustom(direction: -1 | 1): void {
		if (!optionList || optionList.buttons.length === 0) {
			return;
		}

		const draft = currentDraft();
		const selectedIndex = optionList.labels.findIndex((label) => draft?.selected.includes(label) ?? false);
		const fallbackIndex = direction === -1 ? optionList.buttons.length - 1 : 0;
		optionList.buttons[selectedIndex >= 0 ? selectedIndex : fallbackIndex]?.focus();
	}

	function activateOption(optionIndex: number, advanceAfterSelect: boolean): void {
		const question = currentQuestion();
		const option = question?.options[optionIndex];
		if (!question || !option) {
			return;
		}

		pickOption(state, state.index, option.label);
		syncSelection();

		// Enter on a single-select option also moves to the next question. A
		// multi-select option only toggles so several answers can be picked.
		if (advanceAfterSelect && question.multiple !== true) {
			advance();
		}
	}

	function handleOptionKeydown(event: KeyboardEvent, optionIndex: number | null): void {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
			return;
		}

		if (event.key === "ArrowUp" || event.key === "ArrowDown") {
			event.preventDefault();
			event.stopPropagation();
			focusOptionAtOffset(event.key === "ArrowDown" ? 1 : -1);
			return;
		}

		// The custom-answer indicator has its own click handler; let Enter
		// trigger that instead of treating it as an option selection.
		if (optionIndex === null || event.key !== "Enter" || event.repeat) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		activateOption(optionIndex, true);
	}

	function renderStep(): void {
		const question = currentQuestion();
		const draft = currentDraft();
		if (!question || !draft) {
			return;
		}

		titleEl.setText(total > 1 ? `Question ${state.index + 1} of ${total}` : question.header);

		bodyEl.empty();
		bodyEl.scrollTop = 0;
		optionList = null;
		customRow = null;

		bodyEl.createDiv({ cls: "porygon-ask-question", text: question.question });

		const hasOptions = question.options.length > 0;
		if (hasOptions) {
			optionList = createOptionList(bodyEl, question.options, {
				multiple: question.multiple === true,
				wrapText: true,
				onActivate: (index) => activateOption(index, false),
			});
			optionList.sync(draft.selected);
			optionList.buttons.forEach((button, index) => {
				button.addEventListener("keydown", (event) => handleOptionKeydown(event, index));
			});
		}

		const row = createCustomRow(
			bodyEl,
			question.multiple === true,
			draft.customText,
			draft.customSelected,
			{
				toggle: () => {
					const activeDraft = currentDraft();
					if (!activeDraft) {
						return;
					}
					setCustomSelected(state, state.index, !activeDraft.customSelected);
					syncSelection();
					if (activeDraft.customSelected) {
						row.textarea.focus();
					}
				},
				input: (value) => {
					setCustomText(state, state.index, value);
					syncSelection();
				},
				enter: () => advance(),
				arrow: (direction) => focusOptionFromCustom(direction),
			},
			hasOptions,
		);
		customRow = row;
		row.indicator?.addEventListener("keydown", (event) => handleOptionKeydown(event, null));

		progress?.update(state);
		updateNavigation();
		scheduleFocus();
	}

	createCloseButton(headerActions, () => callbacks.resolve(dismissalReply()));

	backButton.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		navigateTo(state.index - 1);
	});

	nextButton.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		advance();
	});

	enableHoverTyping(panelEl, () => customRow);

	renderStep();

	return {
		closeOnOutsideClick: false,
		onKeydown: (event) => {
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				callbacks.resolve(dismissalReply());
				return;
			}

			if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
				return;
			}

			// Keep caret movement intact while the user is typing.
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !canNavigateWithArrow(event.target)) {
				return;
			}

			const direction = event.key === "ArrowLeft" ? -1 : 1;
			const targetIndex = state.index + direction;
			if (targetIndex < 0 || targetIndex >= total) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			navigateTo(targetIndex);
		},
		onClose: () => callbacks.onClose?.(),
	};
}
