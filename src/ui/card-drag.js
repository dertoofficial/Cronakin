export function initCardDrag(cards, { start, preview, drop }) {
  let gesture = null;
  let ignoreClick = false;

  cards.addEventListener('pointerdown', event => {
    if (gesture || !event.isPrimary || event.button !== 0) return;
    const button = event.target.closest('.card');
    if (!button || button.disabled) return;
    ignoreClick = false;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, button, dragging: false };
  });

  window.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!gesture.dragging) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 9) return;
      if (!start(gesture.button.dataset.kind)) {
        gesture = null;
        return;
      }
      gesture.dragging = true;
      ignoreClick = true;
      gesture.button.setPointerCapture(event.pointerId);
      cards.classList.add('dragging-card');
    }
    preview(event);
  });

  function finish(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const { dragging, button } = gesture;
    gesture = null;
    if (!dragging) return;
    cards.classList.remove('dragging-card');
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup') drop(event, button.dataset.kind);
    else preview(null);
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  cards.addEventListener('lostpointercapture', event => {
    if (event.target === gesture?.button) finish(event);
  });
  cards.addEventListener('click', event => {
    if (!ignoreClick || !event.detail) return;
    ignoreClick = false;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);
}
