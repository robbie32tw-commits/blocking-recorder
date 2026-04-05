// ===================== Actor Roster =====================

import { getState, setState, addActor, updateActor, removeActor, genId, getActiveKeyframe, toggleActorVisibility } from './state.js';
import { renderActors, ACTOR_COLORS } from './stage.js';
import { renderTimeline } from './keyframes.js';
import { saveToStorage } from './storage.js';

let _editingActorId = null;
let _selectedColor = ACTOR_COLORS[0];
let _selectedShape = 'circle';

export function initActors() {
  document.getElementById('btn-add-actor').addEventListener('click', () => openActorModal(null));
  document.getElementById('actor-modal-save').addEventListener('click', saveActor);
  document.getElementById('actor-modal-cancel').addEventListener('click', closeActorModal);
  document.getElementById('modal-overlay').addEventListener('click', closeActorModal);

  // Build color swatches
  const picker = document.getElementById('color-picker');
  ACTOR_COLORS.forEach(color => {
    const sw = document.createElement('div');
    sw.className = 'color-swatch' + (color === _selectedColor ? ' selected' : '');
    sw.style.background = color;
    sw.dataset.color = color;
    sw.addEventListener('click', () => {
      _selectedColor = color;
      picker.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      sw.classList.add('selected');
    });
    picker.appendChild(sw);
  });

  // Shape buttons
  document.querySelectorAll('.shape-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _selectedShape = btn.dataset.shape;
      document.querySelectorAll('.shape-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

export function renderActorList() {
  const list = document.getElementById('actor-list');
  if (!list) return;
  list.innerHTML = '';

  const { project, ui } = getState();

  if (!project.actors.length) {
    list.innerHTML = '<div class="empty-state">尚無演員<br>點擊「+ 演員」新增</div>';
    return;
  }

  const kf = getActiveKeyframe();

  project.actors.forEach(actor => {
    const item = document.createElement('div');
    item.className = 'actor-item' + (ui.selectedActorId === actor.id ? ' selected' : '');
    item.dataset.actorId = actor.id;

    // Color swatch with initials
    const swatch = document.createElement('div');
    swatch.className = 'actor-swatch';
    swatch.style.background = actor.color || '#888';
    swatch.textContent = actor.initials || actor.name?.charAt(0)?.toUpperCase() || '?';
    item.appendChild(swatch);

    // Name
    const name = document.createElement('div');
    name.className = 'actor-name';
    name.textContent = actor.name || '未命名';
    item.appendChild(name);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'actor-actions';

    // Visibility toggle
    const posInKf = kf?.positions.find(p => p.actorId === actor.id);
    const isOffstage = posInKf && posInKf.visible === false;
    const visBtn = document.createElement('button');
    visBtn.className = 'actor-act-btn actor-visibility-btn' + (isOffstage ? ' offstage' : '');
    visBtn.textContent = isOffstage ? '台下' : '台上';
    visBtn.title = isOffstage ? '設為台上（顯示）' : '設為台下（隱藏）';
    visBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleActorVisibility(actor.id);
      renderActors();
      renderActorList();
      saveToStorage(getState().project);
    });
    actions.appendChild(visBtn);

    // Edit button
    const editBtn = document.createElement('button');
    editBtn.className = 'actor-act-btn';
    editBtn.textContent = '編輯';
    editBtn.addEventListener('click', e => {
      e.stopPropagation();
      openActorModal(actor.id);
    });
    actions.appendChild(editBtn);

    // Delete button
    const delBtn = document.createElement('button');
    delBtn.className = 'actor-act-btn';
    delBtn.textContent = '刪除';
    delBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (confirm(`確定要刪除演員「${actor.name}」？此演員在所有場景的走位紀錄也將一併刪除。`)) {
        removeActor(actor.id);
        if (getState().ui.selectedActorId === actor.id) {
          setState({ ui: { selectedActorId: null } });
        }
        renderActorList();
        renderActors();
        renderTimeline();
        saveToStorage(getState().project);
      }
    });
    actions.appendChild(delBtn);

    item.appendChild(actions);

    // Click to select actor
    item.addEventListener('click', () => {
      setState({ ui: { selectedActorId: actor.id } });
      renderActorList();
      renderActors();
    });

    list.appendChild(item);
  });
}

function openActorModal(actorId) {
  _editingActorId = actorId;
  const modal = document.getElementById('actor-modal');
  const overlay = document.getElementById('modal-overlay');
  const title = document.getElementById('actor-modal-title');
  const nameInput = document.getElementById('actor-name-input');

  if (actorId) {
    const actor = getState().project.actors.find(a => a.id === actorId);
    title.textContent = '編輯演員';
    nameInput.value = actor?.name || '';
    _selectedColor = actor?.color || ACTOR_COLORS[0];
    _selectedShape = actor?.shape || 'circle';
  } else {
    title.textContent = '新增演員';
    nameInput.value = '';
    _selectedColor = getNextColor();
    _selectedShape = 'circle';
  }

  // Sync color picker
  document.querySelectorAll('.color-swatch').forEach(sw => {
    sw.classList.toggle('selected', sw.dataset.color === _selectedColor);
  });
  // Sync shape picker
  document.querySelectorAll('.shape-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.shape === _selectedShape);
  });

  modal.classList.remove('hidden');
  overlay.classList.remove('hidden');
  nameInput.focus();
}

function closeActorModal() {
  document.getElementById('actor-modal').classList.add('hidden');
  document.getElementById('modal-overlay').classList.add('hidden');
  _editingActorId = null;
}

function saveActor() {
  const name = document.getElementById('actor-name-input').value.trim();
  if (!name) {
    document.getElementById('actor-name-input').focus();
    return;
  }

  const initials = name.charAt(0).toUpperCase();

  if (_editingActorId) {
    updateActor(_editingActorId, { name, color: _selectedColor, shape: _selectedShape, initials });
  } else {
    addActor({
      id: genId('actor'),
      name,
      color: _selectedColor,
      shape: _selectedShape,
      initials
    });
    // Auto-select new actor
    setState({ ui: { selectedActorId: getState().project.actors.at(-1).id } });
  }

  closeActorModal();
  renderActorList();
  renderActors();
  saveToStorage(getState().project);
}

function getNextColor() {
  const usedColors = getState().project.actors.map(a => a.color);
  return ACTOR_COLORS.find(c => !usedColors.includes(c)) || ACTOR_COLORS[0];
}
