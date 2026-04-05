// ===================== Stage Interaction =====================
// Handles click-to-place and drag-to-move actor tokens on the SVG stage

import { getState, setState, setActorPosition, getActiveScene, getActiveKeyframe } from './state.js';
import { screenToNormalized, renderActors, getTokenEl, normalizedToSVG } from './stage.js';

let dragState = null; // { actorId, startX, startY, origNX, origNY }

export function initInteraction() {
  const svg = document.getElementById('stage-svg');
  if (!svg) return;

  // Click on stage background → place selected actor (place mode)
  svg.addEventListener('click', onStageClick);

  // Mouse down on actor token → start drag (select mode) or just select
  svg.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  // Touch support
  svg.addEventListener('touchstart', onTouchStart, { passive: false });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd);
}

// ---- Click to place ----
function onStageClick(e) {
  const { ui } = getState();
  if (ui.isPlaying) return;
  if (ui.mode !== 'place') return;
  if (!ui.selectedActorId) return;
  if (!getActiveScene()) return;

  // Don't place if we clicked on a token
  if (e.target.closest('.actor-token')) return;

  const { x, y } = screenToNormalized(e.clientX, e.clientY);
  setActorPosition(ui.selectedActorId, x, y);
  renderActors();
  renderKeyframeThumbnails();
}

// ---- Mouse drag ----
function onMouseDown(e) {
  const { ui } = getState();
  if (ui.isPlaying) return;

  const tokenEl = e.target.closest('.actor-token');
  if (!tokenEl) return;

  const actorId = tokenEl.getAttribute('data-actor-id');

  // Select the actor
  setState({ ui: { selectedActorId: actorId } });
  renderActors();
  updateActorListSelection();

  if (ui.mode === 'select') {
    e.preventDefault();
    const kf = getActiveKeyframe();
    const pos = kf?.positions.find(p => p.actorId === actorId);
    dragState = {
      actorId,
      origNX: pos?.x ?? 0.5,
      origNY: pos?.y ?? 0.5
    };
  }
}

function onMouseMove(e) {
  if (!dragState) return;
  const { ui } = getState();
  if (ui.mode !== 'select') return;

  const { x, y } = screenToNormalized(e.clientX, e.clientY);
  // Live move the token directly for performance
  const svgPos = normalizedToSVG(x, y);
  const el = getTokenEl(dragState.actorId);
  if (el) el.setAttribute('transform', `translate(${svgPos.x}, ${svgPos.y})`);
}

function onMouseUp(e) {
  if (!dragState) return;
  const { ui } = getState();
  if (ui.mode === 'select') {
    const { x, y } = screenToNormalized(e.clientX, e.clientY);
    setActorPosition(dragState.actorId, x, y);
    renderActors();
    renderKeyframeThumbnails();
  }
  dragState = null;
}

// ---- Touch drag ----
function onTouchStart(e) {
  const { ui } = getState();
  if (ui.isPlaying) return;

  const tokenEl = e.target.closest('.actor-token');
  if (!tokenEl) return;

  const actorId = tokenEl.getAttribute('data-actor-id');
  setState({ ui: { selectedActorId: actorId } });
  renderActors();
  updateActorListSelection();

  if (ui.mode === 'select') {
    e.preventDefault();
    const touch = e.touches[0];
    const kf = getActiveKeyframe();
    const pos = kf?.positions.find(p => p.actorId === actorId);
    dragState = { actorId, origNX: pos?.x ?? 0.5, origNY: pos?.y ?? 0.5 };
  }
}

function onTouchMove(e) {
  if (!dragState) return;
  e.preventDefault();
  const touch = e.touches[0];
  const { x, y } = screenToNormalized(touch.clientX, touch.clientY);
  const svgPos = normalizedToSVG(x, y);
  const el = getTokenEl(dragState.actorId);
  if (el) el.setAttribute('transform', `translate(${svgPos.x}, ${svgPos.y})`);
}

function onTouchEnd(e) {
  if (!dragState) return;
  const { ui } = getState();
  if (ui.mode === 'select' && e.changedTouches.length) {
    const touch = e.changedTouches[0];
    const { x, y } = screenToNormalized(touch.clientX, touch.clientY);
    setActorPosition(dragState.actorId, x, y);
    renderActors();
    renderKeyframeThumbnails();
  }
  dragState = null;
}

// ---- Helpers ----
function updateActorListSelection() {
  const { ui } = getState();
  document.querySelectorAll('.actor-item').forEach(el => {
    el.classList.toggle('selected', el.dataset.actorId === ui.selectedActorId);
  });
}

// Lazy import to avoid circular dependency
function renderKeyframeThumbnails() {
  import('./keyframes.js').then(m => m.renderTimeline());
}
