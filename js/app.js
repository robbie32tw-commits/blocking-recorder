// ===================== App Entry Point =====================

import { getState, setState, subscribe, getActiveScene, updateKeyframe } from './state.js';
import { loadFromStorage, saveToStorage, exportJSON, importJSON } from './storage.js';
import { renderActors, renderFrontView, setZoneVisibility, updateStageCursor, setNoSceneOverlay } from './stage.js';
import { initInteraction } from './interaction.js';
import { initTimeline, renderTimeline } from './keyframes.js';
import { initActors, renderActorList } from './actors.js';
import { initScenes, renderSceneTree, updateBreadcrumb } from './scenes.js';
import { initAnnotations, renderAnnotations } from './annotations.js';
import { startPlayback, stopPlayback, setPlaybackSpeed } from './animation.js';
import { exportPNG, exportPDF } from './export.js';

// ---- Boot ----

window.addEventListener('DOMContentLoaded', () => {
  loadSavedProject();
  initModules();
  bindToolbar();
  bindExport();
  renderAll();
  addToastEl();
});

// 座標遷移：舊版 SVG_H=600 → 新版 SVG_H=750，y 值乘以 0.8 保留視覺位置
function migrateProjectCoords(project) {
  if (project.schemaVersion >= 2) return project;
  const factor = 600 / 750;
  project.acts.forEach(act => {
    act.scenes.forEach(scene => {
      scene.keyframes.forEach(kf => {
        kf.positions.forEach(pos => {
          pos.y = Math.min(1, pos.y * factor);
        });
      });
    });
  });
  project.schemaVersion = 2;
  return project;
}

function loadSavedProject() {
  const saved = loadFromStorage();
  if (saved) {
    setState({ project: migrateProjectCoords(saved) });
  }
}

function initModules() {
  initInteraction();
  initTimeline();
  initActors();
  initScenes();
  initAnnotations();
}

function renderAll() {
  renderSceneTree();
  renderActorList();
  renderActors();
  renderFrontView();
  renderTimeline();
  renderAnnotations();
  updateBreadcrumb();
  updateStageCursor(getState().ui.mode);
  setNoSceneOverlay(!getState().ui.activeSceneId);
  updateActiveActorIndicator(getState());

  // Zone toggle
  const zoneToggle = document.getElementById('toggle-zones');
  if (zoneToggle) {
    zoneToggle.checked = getState().ui.showZones;
    setZoneVisibility(getState().ui.showZones);
  }

  // Stage elements: apply from active keyframe
  const scene = getActiveScene();
  const kf = scene ? scene.keyframes[getState().ui.activeKeyframeIndex] : null;
  applyStageElements(kf);
}

// Auto-save on state changes + update active actor indicator
subscribe(state => {
  saveToStorage(state.project);
  updateActiveActorIndicator(state);
});

function updateActiveActorIndicator(state) {
  const dot = document.getElementById('active-actor-dot');
  const name = document.getElementById('active-actor-name');
  const indicator = document.getElementById('active-actor-indicator');
  if (!dot || !name || !indicator) return;

  const actor = state.project.actors.find(a => a.id === state.ui.selectedActorId);
  if (actor) {
    dot.style.background = actor.color || '#888';
    dot.style.borderColor = 'rgba(255,255,255,0.4)';
    name.textContent = actor.name || '?';
    indicator.classList.add('has-actor');
  } else {
    dot.style.background = 'var(--border)';
    dot.style.borderColor = 'rgba(255,255,255,0.1)';
    name.textContent = '未選演員';
    indicator.classList.remove('has-actor');
  }
}

// ---- Toolbar ----

function bindToolbar() {
  // Project title edit
  const titleEl = document.getElementById('project-title');
  if (titleEl) {
    titleEl.addEventListener('click', () => {
      const newTitle = prompt('專案名稱：', getState().project.title);
      if (newTitle !== null && newTitle.trim()) {
        setState({ project: { title: newTitle.trim() } });
        titleEl.textContent = newTitle.trim();
        saveToStorage(getState().project);
      }
    });
  }

  // Mode toggle
  document.getElementById('btn-mode-place').addEventListener('click', () => {
    setState({ ui: { mode: 'place' } });
    document.getElementById('btn-mode-place').classList.add('active');
    document.getElementById('btn-mode-select').classList.remove('active');
    updateStageCursor('place');
  });

  document.getElementById('btn-mode-select').addEventListener('click', () => {
    setState({ ui: { mode: 'select' } });
    document.getElementById('btn-mode-select').classList.add('active');
    document.getElementById('btn-mode-place').classList.remove('active');
    updateStageCursor('select');
  });

  // Play button
  document.getElementById('btn-play').addEventListener('click', () => {
    const { ui } = getState();
    if (ui.isPlaying) {
      stopPlayback();
      onPlaybackEnd();
    } else {
      const started = startPlayback();
      if (started) {
        document.getElementById('btn-play').innerHTML = `
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          暫停`;
        document.getElementById('playback-overlay').classList.remove('hidden');
      }
    }
  });

  // Stop button
  document.getElementById('btn-stop').addEventListener('click', () => {
    stopPlayback();
    onPlaybackEnd();
  });

  // Speed buttons
  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const speed = parseFloat(btn.dataset.speed);
      setPlaybackSpeed(speed);
      document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Zone toggle
  document.getElementById('toggle-zones').addEventListener('change', e => {
    setState({ ui: { showZones: e.target.checked } });
    setZoneVisibility(e.target.checked);
  });

  // Stage element toggles — save state into current keyframe
  const stageToggles = [
    { id: 'toggle-platform', layerId: 'platform-layer',      key: 'platform' },
    { id: 'toggle-circle',   layerId: 'center-circle-layer', key: 'circle'   },
    { id: 'toggle-rp',       layerId: 'line-rp',             key: 'rp'       },
    { id: 'toggle-rp21',     layerId: 'line-rp21',           key: 'rp21'     },
    { id: 'toggle-heisha',   layerId: 'line-heisha',         key: 'heisha'   },
  ];
  stageToggles.forEach(({ id, layerId, key }) => {
    document.getElementById(id).addEventListener('change', e => {
      const layer = document.getElementById(layerId);
      if (layer) layer.style.visibility = e.target.checked ? 'visible' : 'hidden';
      saveStageElement(key, e.target.checked);
    });
  });

  // View toggle: 俯視 / 正視
  const stageSvg = document.getElementById('stage-svg');
  const frontSvg = document.getElementById('front-svg');
  const prosLabel = document.getElementById('proscenium-label');
  const audLabel  = document.getElementById('audience-label');

  document.getElementById('btn-view-top').addEventListener('click', () => {
    stageSvg.classList.remove('hidden-view');
    frontSvg.classList.add('hidden-view');
    if (prosLabel) prosLabel.classList.remove('hidden-view');
    if (audLabel)  audLabel.classList.remove('hidden-view');
    document.getElementById('btn-view-top').classList.add('active');
    document.getElementById('btn-view-front').classList.remove('active');
  });

  document.getElementById('btn-view-front').addEventListener('click', () => {
    stageSvg.classList.add('hidden-view');
    frontSvg.classList.remove('hidden-view');
    if (prosLabel) prosLabel.classList.add('hidden-view');
    if (audLabel)  audLabel.classList.add('hidden-view');
    document.getElementById('btn-view-front').classList.add('active');
    document.getElementById('btn-view-top').classList.remove('active');
    renderFrontView();
  });
}

export function onPlaybackEnd() {
  document.getElementById('btn-play').innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
    播放`;
  document.getElementById('playback-overlay').classList.add('hidden');
  renderActors();
  renderTimeline();
  renderAnnotations();
}

// ---- Export ----

function bindExport() {
  const exportBtn = document.getElementById('btn-export');
  const menu = document.getElementById('export-menu');

  // Toggle dropdown
  exportBtn.addEventListener('click', e => {
    e.stopPropagation();
    menu.classList.toggle('hidden');
  });
  document.addEventListener('click', () => menu.classList.add('hidden'));

  document.getElementById('btn-export-png').addEventListener('click', async () => {
    menu.classList.add('hidden');
    showToast('正在匯出 PNG...');
    await exportPNG();
  });

  document.getElementById('btn-export-pdf').addEventListener('click', async () => {
    menu.classList.add('hidden');
    showToast('正在產生 PDF，請稍候...');
    await exportPDF();
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    menu.classList.add('hidden');
    exportJSON(getState().project);
    showToast('JSON 備份已下載');
  });

  document.getElementById('btn-import-json').addEventListener('click', () => {
    menu.classList.add('hidden');
    document.getElementById('import-file-input').click();
  });

  document.getElementById('import-file-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const project = migrateProjectCoords(await importJSON(file));
      setState({ project, ui: { activeSceneId: null, activeKeyframeIndex: 0 } });
      renderAll();
      showToast('已成功載入備份');
    } catch (err) {
      alert('載入失敗：' + err.message);
    }
    e.target.value = '';
  });
}

// ---- Stage Element Helpers ----

const STAGE_TOGGLE_MAP = [
  { id: 'toggle-platform', layerId: 'platform-layer',      key: 'platform' },
  { id: 'toggle-circle',   layerId: 'center-circle-layer', key: 'circle'   },
  { id: 'toggle-rp',       layerId: 'line-rp',             key: 'rp'       },
  { id: 'toggle-rp21',     layerId: 'line-rp21',           key: 'rp21'     },
  { id: 'toggle-heisha',   layerId: 'line-heisha',         key: 'heisha'   },
];

export function applyStageElements(kf) {
  const se = kf?.stageElements || {};
  STAGE_TOGGLE_MAP.forEach(({ id, layerId, key }) => {
    const checked = se[key] !== false; // 預設 true
    const checkbox = document.getElementById(id);
    if (checkbox) checkbox.checked = checked;
    const layer = document.getElementById(layerId);
    if (layer) layer.style.visibility = checked ? 'visible' : 'hidden';
  });
}

function saveStageElement(key, value) {
  const { ui } = getState();
  const scene = getActiveScene();
  if (!scene) return;
  const kf = scene.keyframes[ui.activeKeyframeIndex];
  if (!kf) return;
  updateKeyframe(scene.id, ui.activeKeyframeIndex, {
    stageElements: { ...(kf.stageElements || {}), [key]: value }
  });
}

// ---- Toast ----

function addToastEl() {
  const toast = document.createElement('div');
  toast.id = 'toast';
  document.body.appendChild(toast);
}

let _toastTimer = null;
export function showToast(msg, duration = 2200) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}
