// Keyboard helpers shared by the ask-user wizard.

export function canNavigateWithArrow(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return true;
	}

	// Arrows move the caret once there is text to edit. An empty field has no
	// caret position to preserve, so they navigate between questions instead.
	if (target.instanceOf(HTMLTextAreaElement) || target.instanceOf(HTMLInputElement)) {
		return target.value.length === 0;
	}

	return !target.isContentEditable;
}

export function moveFocusByOffset(targets: HTMLElement[], offset: number): void {
	if (targets.length === 0) {
		return;
	}

	const active = document.activeElement;
	const currentIndex = active instanceof HTMLElement ? targets.indexOf(active) : -1;
	const startIndex = currentIndex >= 0 ? currentIndex : 0;
	targets[(startIndex + offset + targets.length) % targets.length]?.focus();
}
