// ===================== Playback Animation Engine =====================

import { getState, setState, getActiveScene } from './state.js';
import { moveToken } from './stage.js';
import { renderTimeline } from './keyframes.js';
import { renderAnnotations } from './annotations.js';

let _rafId = null;
let _startTime = null;

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function startPlayback() {
  const scene = getActiveScene();
  if (!scene || scene.keyframes.length < 2) {
    import('./app.js').then(m => m.showToast?.('需要至少 2 個關鍵幀才能播放'));
    return false;
  }

  setState({ ui: { isPlaying: true } });

  const speed = getState().ui.playbackSpeed;
  _startTime = performance.now();
  _rafId = requestAnimationFrame(tick);
  return true;
}

export function stopPlayback() {
  if (_rafId) {
    cancelAnimationFrame(_rafId);
    _rafId = null;
  }
  setState({ ui: { isPlaying: false } });
  _startTime = null;
}

function tick(now) {
  const scene = getActiveScene();
  if (!scene) { stopPlayback(); return; }

  const { ui } = getState();
  const elapsed = (now - _startTime) * ui.playbackSpeed;
  const keyframes = scene.keyframes;

  // Assign default timestamps if missing
  const timestamps = keyframes.map((kf, i) =>
    typeof kf.timestamp === 'number' ? kf.timestamp : i * 2000
  );
  const totalDuration = timestamps[timestamps.length - 1];

  if (elapsed >= totalDuration) {
    // End of animation — snap to last keyframe
    const lastKf = keyframes[keyframes.length - 1];
    lastKf.positions.forEach(pos => {
      if (pos.visible !== false) {
        moveToken(pos.actorId, pos.x, pos.y);
      }
    });
    setState({ ui: { activeKeyframeIndex: keyframes.length - 1 } });
    renderTimeline();
    renderAnnotations();
    stopPlayback();
    import('./app.js').then(m => m.onPlaybackEnd?.());
    return;
  }

  // Find surrounding keyframes
  let kfAIndex = 0;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (elapsed >= timestamps[i] && elapsed < timestamps[i + 1]) {
      kfAIndex = i;
      break;
    }
  }

  const kfA = keyframes[kfAIndex];
  const kfB = keyframes[kfAIndex + 1];
  const tA = timestamps[kfAIndex];
  const tB = timestamps[kfAIndex + 1];
  const duration = tB - tA;
  const t = duration > 0 ? easeInOut(Math.min((elapsed - tA) / duration, 1)) : 1;

  // Move actor tokens
  kfA.positions.forEach(posA => {
    if (posA.visible === false) return;
    const posB = kfB.positions.find(p => p.actorId === posA.actorId);
    if (!posB) {
      moveToken(posA.actorId, posA.x, posA.y);
      return;
    }
    const nx = lerp(posA.x, posB.x, t);
    const ny = lerp(posA.y, posB.y, t);
    moveToken(posA.actorId, nx, ny);
  });

  // Update active keyframe indicator if changed
  if (kfAIndex !== ui.activeKeyframeIndex) {
    setState({ ui: { activeKeyframeIndex: kfAIndex } });
    renderTimeline();
    renderAnnotations();
  }

  _rafId = requestAnimationFrame(tick);
}

export function setPlaybackSpeed(speed) {
  setState({ ui: { playbackSpeed: speed } });
}
