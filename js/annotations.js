// ===================== Annotations Panel =====================

import { getState, getActiveScene, getActiveKeyframe, updateKeyframe } from './state.js';
import { saveToStorage } from './storage.js';

let _debounceTimer = null;

export function initAnnotations() {
  const beatInput = document.getElementById('beat-label-input');
  const textarea = document.getElementById('annotation-textarea');

  if (beatInput) {
    beatInput.addEventListener('input', () => {
      clearTimeout(_debounceTimer);
      _debounceTimer = setTimeout(() => saveAnnotation(), 500);
    });
  }

  if (textarea) {
    textarea.addEventListener('input', () => {
      clearTimeout(_debounceTimer);
      _debounceTimer = setTimeout(() => saveAnnotation(), 500);
    });
  }
}

export function renderAnnotations() {
  const beatInput = document.getElementById('beat-label-input');
  const textarea = document.getElementById('annotation-textarea');

  const kf = getActiveKeyframe();
  const hasScene = !!getActiveScene();

  if (beatInput) {
    beatInput.disabled = !hasScene;
    beatInput.value = kf?.beat || '';
    beatInput.placeholder = hasScene ? '節拍標籤（如：開場、第三節拍）' : '請先選擇場景';
  }

  if (textarea) {
    textarea.disabled = !hasScene;
    textarea.value = kf?.annotation || '';
    textarea.placeholder = hasScene ? '輸入走位說明、台詞提示、燈光/音效提示...' : '';
  }
}

function saveAnnotation() {
  const scene = getActiveScene();
  if (!scene) return;

  const { ui } = getState();
  const beatInput = document.getElementById('beat-label-input');
  const textarea = document.getElementById('annotation-textarea');

  updateKeyframe(scene.id, ui.activeKeyframeIndex, {
    beat: beatInput?.value || '',
    annotation: textarea?.value || ''
  });

  // Update timeline label
  import('./keyframes.js').then(m => m.renderTimeline());
  saveToStorage(getState().project);
}
