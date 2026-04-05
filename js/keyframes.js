// ===================== Keyframe Timeline =====================

import { getState, setState, getActiveScene, insertKeyframe, moveKeyframe, removeKeyframe, updateKeyframe, genId } from './state.js';
import { renderActors } from './stage.js';
import { saveToStorage } from './storage.js';

export function initTimeline() {
  const addBtn = document.getElementById('btn-add-keyframe');
  if (addBtn) addBtn.addEventListener('click', onAddKeyframe);
}

export function renderTimeline() {
  const strip = document.getElementById('timeline-strip');
  if (!strip) return;
  strip.innerHTML = '';

  const scene = getActiveScene();
  if (!scene) return;

  const { ui } = getState();

  scene.keyframes.forEach((kf, index) => {
    const card = createKeyframeCard(kf, index, scene, ui.activeKeyframeIndex === index);
    strip.appendChild(card);
  });
}

function createKeyframeCard(kf, index, scene, isActive) {
  const card = document.createElement('div');
  card.className = 'keyframe-card' + (isActive ? ' active' : '');
  card.dataset.index = index;
  card.draggable = true;

  // Drag-and-drop reorder
  card.addEventListener('dragstart', e => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    setTimeout(() => card.classList.add('dragging'), 0);
  });

  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    document.querySelectorAll('.keyframe-card.drag-over').forEach(el => el.classList.remove('drag-over'));
  });

  card.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.keyframe-card.drag-over').forEach(el => el.classList.remove('drag-over'));
    card.classList.add('drag-over');
  });

  card.addEventListener('dragleave', () => {
    card.classList.remove('drag-over');
  });

  card.addEventListener('drop', e => {
    e.preventDefault();
    card.classList.remove('drag-over');
    const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
    const toIndex = index;
    if (fromIndex === toIndex) return;
    const sc = getActiveScene();
    moveKeyframe(sc.id, fromIndex, toIndex);
    // Keep active indicator following the moved card
    const activeIdx = getState().ui.activeKeyframeIndex;
    let newActive = activeIdx;
    if (activeIdx === fromIndex) {
      newActive = toIndex;
    } else if (fromIndex < toIndex && activeIdx > fromIndex && activeIdx <= toIndex) {
      newActive = activeIdx - 1;
    } else if (fromIndex > toIndex && activeIdx >= toIndex && activeIdx < fromIndex) {
      newActive = activeIdx + 1;
    }
    setState({ ui: { activeKeyframeIndex: newActive } });
    renderTimeline();
    renderActors();
    import('./annotations.js').then(m => m.renderAnnotations());
    const newKf = getActiveScene()?.keyframes[newActive];
    import('./app.js').then(m => m.applyStageElements(newKf));
    saveToStorage(getState().project);
  });

  // Mini thumbnail
  const thumb = document.createElement('div');
  thumb.className = 'keyframe-thumbnail';

  // Draw actor dots
  const { project } = getState();
  kf.positions.forEach(pos => {
    if (pos.visible === false) return;
    const actor = project.actors.find(a => a.id === pos.actorId);
    if (!actor) return;
    const dot = document.createElement('div');
    dot.className = 'kf-dot';
    dot.style.left = `${pos.x * 100}%`;
    dot.style.top = `${pos.y * 100}%`;
    dot.style.background = actor.color || '#888';
    thumb.appendChild(dot);
  });

  card.appendChild(thumb);

  // Label
  const label = document.createElement('div');
  label.className = 'keyframe-label';
  label.textContent = kf.beat || `幀 ${index + 1}`;
  card.appendChild(label);

  // Delete button
  if (scene.keyframes.length > 1) {
    const del = document.createElement('div');
    del.className = 'kf-delete';
    del.textContent = '×';
    del.title = '刪除此關鍵幀';
    del.addEventListener('click', e => {
      e.stopPropagation();
      if (confirm(`確定要刪除「${kf.beat || '幀 ' + (index+1)}」嗎？`)) {
        removeKeyframe(scene.id, index);
        renderTimeline();
        renderActors();
        import('./annotations.js').then(m => m.renderAnnotations());
        saveToStorage(getState().project);
      }
    });
    card.appendChild(del);
  }

  // Click to switch keyframe
  card.addEventListener('click', () => {
    setState({ ui: { activeKeyframeIndex: index } });
    renderTimeline();
    renderActors();
    import('./annotations.js').then(m => m.renderAnnotations());
    import('./app.js').then(m => m.applyStageElements(kf));
  });

  return card;
}

function onAddKeyframe() {
  const scene = getActiveScene();
  if (!scene) {
    showToast('請先選擇一個場景');
    return;
  }

  const { ui } = getState();
  const insertAfter = ui.activeKeyframeIndex ?? scene.keyframes.length - 1;
  const prevKf = scene.keyframes[insertAfter];

  // Duplicate current positions as starting point for new keyframe
  const newPositions = prevKf ? prevKf.positions.map(p => ({ ...p })) : [];

  const newKf = {
    id: genId('kf'),
    beat: `幀 ${scene.keyframes.length + 1}`,
    timestamp: (insertAfter + 1) * 2000,
    positions: newPositions,
    stageElements: prevKf?.stageElements ? { ...prevKf.stageElements } : {},
    annotation: ''
  };

  insertKeyframe(scene.id, insertAfter, newKf);
  setState({ ui: { activeKeyframeIndex: insertAfter + 1 } });
  renderTimeline();
  renderActors();
  import('./annotations.js').then(m => m.renderAnnotations());
  import('./app.js').then(m => m.applyStageElements(newKf));
  saveToStorage(getState().project);
}

function showToast(msg) {
  import('./app.js').then(m => m.showToast?.(msg));
}
