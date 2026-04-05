// ===================== Scene Tree =====================

import { getState, setState, addAct, removeAct, addScene, removeScene, updateScene, genId } from './state.js';
import { renderActors, setNoSceneOverlay } from './stage.js';
import { renderTimeline } from './keyframes.js';
import { saveToStorage } from './storage.js';

export function initScenes() {
  document.getElementById('btn-add-act').addEventListener('click', onAddAct);
}

export function renderSceneTree() {
  const tree = document.getElementById('scene-tree');
  if (!tree) return;
  tree.innerHTML = '';

  const { project, ui } = getState();

  if (!project.acts.length) {
    tree.innerHTML = '<div class="empty-state">尚無幕次<br>點擊「+ 幕」新增</div>';
    return;
  }

  project.acts.forEach(act => {
    const actEl = createActElement(act, ui.activeSceneId);
    tree.appendChild(actEl);
  });

  // Show/hide stage overlay
  setNoSceneOverlay(!ui.activeSceneId);
}

function createActElement(act, activeSceneId) {
  const div = document.createElement('div');
  div.className = 'act-item';
  div.dataset.actId = act.id;

  // Act header
  const header = document.createElement('div');
  header.className = 'act-header';

  const toggle = document.createElement('span');
  toggle.className = 'act-toggle';
  toggle.textContent = '▼';
  header.appendChild(toggle);

  const label = document.createElement('span');
  label.textContent = act.title || `第${act.number}幕`;
  label.style.flex = '1';
  // Double-click to rename
  label.addEventListener('dblclick', () => {
    const newTitle = prompt('重新命名幕次：', act.title || `第${act.number}幕`);
    if (newTitle !== null && newTitle.trim()) {
      // Update act title in state
      setState({
        project: {
          acts: getState().project.acts.map(a =>
            a.id === act.id ? { ...a, title: newTitle.trim() } : a
          )
        }
      });
      renderSceneTree();
      saveToStorage(getState().project);
    }
  });
  header.appendChild(label);

  // Act actions
  const actions = document.createElement('div');
  actions.className = 'act-actions';

  const addSceneBtn = document.createElement('button');
  addSceneBtn.className = 'scene-act-btn';
  addSceneBtn.textContent = '+場';
  addSceneBtn.title = '新增場次';
  addSceneBtn.addEventListener('click', e => { e.stopPropagation(); onAddScene(act.id); });
  actions.appendChild(addSceneBtn);

  const delActBtn = document.createElement('button');
  delActBtn.className = 'scene-act-btn';
  delActBtn.textContent = '×';
  delActBtn.title = '刪除此幕';
  delActBtn.addEventListener('click', e => {
    e.stopPropagation();
    const sceneCount = act.scenes.length;
    const msg = sceneCount > 0
      ? `確定要刪除「${act.title || '第'+act.number+'幕'}」及其 ${sceneCount} 個場次的所有走位紀錄嗎？`
      : `確定要刪除「${act.title || '第'+act.number+'幕'}」嗎？`;
    if (confirm(msg)) {
      // If active scene is in this act, clear it
      const activeScene = getState().ui.activeSceneId;
      if (act.scenes.find(s => s.id === activeScene)) {
        setState({ ui: { activeSceneId: null, activeKeyframeIndex: 0 } });
      }
      removeAct(act.id);
      renderSceneTree();
      renderActors();
      renderTimeline();
      updateBreadcrumb();
      saveToStorage(getState().project);
    }
  });
  actions.appendChild(delActBtn);

  header.appendChild(actions);
  div.appendChild(header);

  // Scenes container
  const scenesDiv = document.createElement('div');
  scenesDiv.className = 'act-scenes';

  act.scenes.forEach(scene => {
    const sceneEl = createSceneElement(scene, act.id, activeSceneId);
    scenesDiv.appendChild(sceneEl);
  });

  // Add scene button at bottom of act
  const addBtn = document.createElement('button');
  addBtn.className = 'tree-add-scene';
  addBtn.textContent = '+ 新增場次';
  addBtn.addEventListener('click', () => onAddScene(act.id));
  scenesDiv.appendChild(addBtn);

  div.appendChild(scenesDiv);

  // Toggle collapse
  let collapsed = false;
  header.addEventListener('click', () => {
    collapsed = !collapsed;
    scenesDiv.style.display = collapsed ? 'none' : '';
    toggle.textContent = collapsed ? '▶' : '▼';
  });

  return div;
}

function createSceneElement(scene, actId, activeSceneId) {
  const div = document.createElement('div');
  div.className = 'scene-item' + (scene.id === activeSceneId ? ' active' : '');
  div.dataset.sceneId = scene.id;

  const labelEl = document.createElement('span');
  labelEl.className = 'scene-item-label';
  labelEl.textContent = scene.title || `場 ${scene.number}`;
  labelEl.title = scene.title || `場 ${scene.number}`;
  div.appendChild(labelEl);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'scene-actions';

  // Duplicate
  const dupBtn = document.createElement('button');
  dupBtn.className = 'scene-act-btn';
  dupBtn.textContent = '複製';
  dupBtn.title = '複製場次（含所有走位）';
  dupBtn.addEventListener('click', e => {
    e.stopPropagation();
    const act = getState().project.acts.find(a => a.id === actId);
    const newScene = deepCloneScene(scene, act.scenes.length + 1);
    addScene(actId, newScene);
    renderSceneTree();
    saveToStorage(getState().project);
  });
  actions.appendChild(dupBtn);

  // Rename
  const renBtn = document.createElement('button');
  renBtn.className = 'scene-act-btn';
  renBtn.textContent = '改名';
  renBtn.addEventListener('click', e => {
    e.stopPropagation();
    const newTitle = prompt('場次名稱：', scene.title || `場 ${scene.number}`);
    if (newTitle !== null && newTitle.trim()) {
      updateScene(scene.id, { title: newTitle.trim() });
      renderSceneTree();
      updateBreadcrumb();
      saveToStorage(getState().project);
    }
  });
  actions.appendChild(renBtn);

  // Delete
  const delBtn = document.createElement('button');
  delBtn.className = 'scene-act-btn';
  delBtn.textContent = '×';
  delBtn.title = '刪除場次';
  delBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (confirm(`確定要刪除「${scene.title || '場 '+scene.number}」嗎？`)) {
      if (getState().ui.activeSceneId === scene.id) {
        setState({ ui: { activeSceneId: null, activeKeyframeIndex: 0 } });
      }
      removeScene(scene.id);
      renderSceneTree();
      renderActors();
      renderTimeline();
      updateBreadcrumb();
      saveToStorage(getState().project);
    }
  });
  actions.appendChild(delBtn);

  div.appendChild(actions);

  // Click to activate scene
  div.addEventListener('click', () => {
    setState({ ui: { activeSceneId: scene.id, activeKeyframeIndex: 0 } });
    renderSceneTree();
    renderActors();
    renderTimeline();
    updateBreadcrumb();
    import('./annotations.js').then(m => m.renderAnnotations());
    setNoSceneOverlay(false);
  });

  return div;
}

function onAddAct() {
  const { project } = getState();
  const number = project.acts.length + 1;
  const act = {
    id: genId('act'),
    number,
    title: `第${number}幕`,
    scenes: []
  };
  addAct(act);
  renderSceneTree();
  saveToStorage(getState().project);
}

function onAddScene(actId) {
  const act = getState().project.acts.find(a => a.id === actId);
  if (!act) return;
  const number = act.scenes.length + 1;
  const scene = {
    id: genId('scene'),
    number,
    title: `場 ${number}`,
    notes: '',
    keyframes: [createDefaultKeyframe()]
  };
  addScene(actId, scene);

  // Auto-activate new scene
  setState({ ui: { activeSceneId: scene.id, activeKeyframeIndex: 0 } });
  renderSceneTree();
  renderActors();
  renderTimeline();
  updateBreadcrumb();
  import('./annotations.js').then(m => m.renderAnnotations());
  setNoSceneOverlay(false);
  saveToStorage(getState().project);
}

function createDefaultKeyframe() {
  return {
    id: genId('kf'),
    index: 0,
    beat: '開場',
    timestamp: 0,
    positions: [],
    annotation: ''
  };
}

function deepCloneScene(scene, newNumber) {
  return {
    id: genId('scene'),
    number: newNumber,
    title: `${scene.title} (副本)`,
    notes: scene.notes,
    keyframes: scene.keyframes.map(kf => ({
      ...kf,
      id: genId('kf'),
      positions: kf.positions.map(p => ({ ...p }))
    }))
  };
}

export function updateBreadcrumb() {
  const { project, ui } = getState();
  const el = document.getElementById('scene-breadcrumb');
  if (!el) return;

  if (!ui.activeSceneId) {
    el.textContent = '未選擇場景';
    return;
  }

  for (const act of project.acts) {
    const scene = act.scenes.find(s => s.id === ui.activeSceneId);
    if (scene) {
      el.textContent = `${act.title || '第'+act.number+'幕'} › ${scene.title || '場'+scene.number}`;
      return;
    }
  }
}
