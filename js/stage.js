// ===================== SVG Stage Renderer =====================

import { getState, getActiveScene, getActiveKeyframe, getActorById } from './state.js';

const SVG_W = 800;
const SVG_H = 750; // 擴充後：主舞台 0-580 + 樂池 584-672 + 第一排 674-750

const ACTOR_COLORS = [
  '#C4706A', '#5B8FA8', '#4A8C84', '#B09060',
  '#C4906A', '#8AACB8', '#7B6AA0', '#C46090'
];

export { ACTOR_COLORS, SVG_W, SVG_H };

// Get the stage SVG element
export function getSVG() {
  return document.getElementById('stage-svg');
}

// Convert screen coordinates to normalized 0-1 stage coordinates
export function screenToNormalized(clientX, clientY) {
  const svg = getSVG();
  const rect = svg.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
  };
}

// Convert normalized coordinates to SVG viewBox coordinates
export function normalizedToSVG(nx, ny) {
  return { x: nx * SVG_W, y: ny * SVG_H };
}

// Render all actor tokens for the active keyframe
export function renderActors() {
  const layer = document.getElementById('actor-tokens-layer');
  if (!layer) return;
  layer.innerHTML = '';

  const kf = getActiveKeyframe();
  const { project, ui } = getState();

  if (!kf) return;

  // Collect visible positions for overlap detection
  const visiblePositions = [];

  for (const actor of project.actors) {
    const pos = kf.positions.find(p => p.actorId === actor.id);
    if (!pos) continue; // Actor not placed in this keyframe

    const svgPos = normalizedToSVG(pos.x, pos.y);
    const g = createActorToken(actor, svgPos.x, svgPos.y, pos.visible !== false);

    if (ui.selectedActorId === actor.id) {
      g.classList.add('selected');
    }
    if (pos.visible === false) {
      g.classList.add('offstage');
    }

    layer.appendChild(g);

    if (pos.visible !== false) {
      visiblePositions.push({ sx: svgPos.x, sy: svgPos.y });
    }
  }

  // ⑨ Overlap detection — warn if two actors are within token-diameter distance
  const overlapLayer = document.getElementById('overlap-warning-layer');
  if (overlapLayer) {
    overlapLayer.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    const OVERLAP_THRESHOLD = 44;
    for (let i = 0; i < visiblePositions.length; i++) {
      for (let j = i + 1; j < visiblePositions.length; j++) {
        const dx = visiblePositions[i].sx - visiblePositions[j].sx;
        const dy = visiblePositions[i].sy - visiblePositions[j].sy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < OVERLAP_THRESHOLD) {
          const mx = (visiblePositions[i].sx + visiblePositions[j].sx) / 2;
          const my = (visiblePositions[i].sy + visiblePositions[j].sy) / 2;
          const warn = document.createElementNS(ns, 'circle');
          warn.setAttribute('cx', mx);
          warn.setAttribute('cy', my);
          warn.setAttribute('r', '32');
          warn.setAttribute('fill', 'none');
          warn.setAttribute('stroke', '#ff4d4d');
          warn.setAttribute('stroke-width', '2');
          warn.setAttribute('stroke-dasharray', '5 3');
          warn.setAttribute('opacity', '0.75');
          warn.setAttribute('pointer-events', 'none');
          overlapLayer.appendChild(warn);
        }
      }
    }
  }
}

// Create an SVG group for an actor token
export function createActorToken(actor, x, y, visible = true) {
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', 'actor-token');
  g.setAttribute('data-actor-id', actor.id);
  g.setAttribute('transform', `translate(${x}, ${y})`);

  const shape = actor.shape || 'circle';
  const color = actor.color || '#E63946';
  const initials = actor.initials || actor.name?.charAt(0)?.toUpperCase() || '?';
  const r = 22;

  // Shape
  const shapeEl = document.createElementNS(ns, shapeToTag(shape));
  applyShapeAttrs(shapeEl, shape, r, color, visible);
  g.appendChild(shapeEl);

  // Initials text
  const text = document.createElementNS(ns, 'text');
  text.setAttribute('class', 'token-initials');
  text.setAttribute('x', '0');
  text.setAttribute('y', '0');
  text.setAttribute('font-size', initials.length > 1 ? '11' : '14');
  text.textContent = initials;
  g.appendChild(text);

  return g;
}

function shapeToTag(shape) {
  if (shape === 'circle') return 'circle';
  return 'polygon';
}

function applyShapeAttrs(el, shape, r, color, visible) {
  el.setAttribute('fill', color);
  el.setAttribute('stroke', visible ? 'white' : '#888');
  el.setAttribute('stroke-width', '2');

  switch (shape) {
    case 'circle':
      el.setAttribute('r', r);
      el.setAttribute('cx', '0');
      el.setAttribute('cy', '0');
      break;
    case 'square': {
      const half = r * 0.85;
      el.setAttribute('points', `${-half},${-half} ${half},${-half} ${half},${half} ${-half},${half}`);
      break;
    }
    case 'triangle': {
      const h = r * 1.1;
      el.setAttribute('points', `0,${-h} ${h},${h} ${-h},${h}`);
      break;
    }
    case 'diamond': {
      el.setAttribute('points', `0,${-r} ${r},0 0,${r} ${-r},0`);
      break;
    }
    default:
      el.setAttribute('r', r);
      el.setAttribute('cx', '0');
      el.setAttribute('cy', '0');
  }
}

// Set zone overlay visibility
export function setZoneVisibility(visible) {
  const overlay = document.getElementById('zone-overlay');
  if (overlay) overlay.style.visibility = visible ? 'visible' : 'hidden';
}

// Get actor token element by actor id
export function getTokenEl(actorId) {
  return document.querySelector(`[data-actor-id="${actorId}"]`);
}

// Directly move a token (used during animation to avoid re-rendering)
export function moveToken(actorId, nx, ny) {
  const el = getTokenEl(actorId);
  if (!el) return;
  const { x, y } = normalizedToSVG(nx, ny);
  el.setAttribute('transform', `translate(${x}, ${y})`);
}

// Show/hide no-scene overlay
export function setNoSceneOverlay(show) {
  let overlay = document.getElementById('no-scene-overlay');
  if (show) {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'no-scene-overlay';
      overlay.innerHTML = `<div>尚未選擇場景</div><div style="font-size:12px">請從左側選擇或新增一個場景</div>`;
      document.getElementById('stage-container').appendChild(overlay);
    }
    overlay.style.display = 'flex';
  } else {
    if (overlay) overlay.style.display = 'none';
  }
}

// ===================== Front View Renderer =====================
//
// Front view coordinate system (viewBox 0 0 800 380):
//   X: same normalized pos.x → pos.x * 800 (left-right)
//   Y: height above stage floor
//     - Stage floor baseline: y=330
//     - Platform surface (+120cm): y=240  (90px = 1.2m × 75px/m)
//     - Actor token radius: 22px (same as top view)
//
// Platform normalized-y range (from top-view SVG):
//   platform top    = SVG y=184 → normalized y = 184/750 = 0.245
//   platform bottom = SVG y=291 → normalized y = 291/750 = 0.388
//
// Depth z-order: further upstage (smaller pos.y) drawn first (behind).
// Depth scale: far actors 85%, near actors 100%.

const FRONT_FLOOR_Y    = 330;   // y of stage floor in front-view SVG
const FRONT_PLATFORM_Y = 240;   // y of platform surface in front-view SVG
const PLATFORM_Y_MIN   = 184 / 750;  // normalized y: back edge of platform
const PLATFORM_Y_MAX   = 291 / 750;  // normalized y: front edge of platform
const STAGE_Y_MAX      = 580 / 750;  // normalized y: proscenium line

export function renderFrontView() {
  const layer = document.getElementById('front-actor-layer');
  if (!layer) return;
  layer.innerHTML = '';

  const kf = getActiveKeyframe();
  const { project } = getState();
  if (!kf) return;

  // Collect actors with positions, sort upstage→downstage for z-order
  const entries = [];
  for (const actor of project.actors) {
    const pos = kf.positions.find(p => p.actorId === actor.id);
    if (!pos || pos.visible === false) continue;
    entries.push({ actor, pos });
  }
  entries.sort((a, b) => a.pos.y - b.pos.y); // upstage first

  const ns = 'http://www.w3.org/2000/svg';

  for (const { actor, pos } of entries) {
    const svgX = pos.x * SVG_W;

    // Height: on platform or on floor?
    const onPlatform = pos.y >= PLATFORM_Y_MIN && pos.y <= PLATFORM_Y_MAX;
    const baseY = onPlatform ? FRONT_PLATFORM_Y : FRONT_FLOOR_Y;
    const svgY  = baseY - 22; // token center sits on surface

    // Depth-based scale: further upstage (pos.y closer to 0) = smaller
    const depthRatio = Math.min(1, pos.y / STAGE_Y_MAX);
    const scale = 0.82 + depthRatio * 0.18; // 0.82 (back) → 1.0 (front)

    const g = document.createElementNS(ns, 'g');
    g.setAttribute('transform', `translate(${svgX}, ${svgY}) scale(${scale.toFixed(3)})`);
    g.setAttribute('class', 'actor-token');
    g.setAttribute('data-front-actor-id', actor.id);

    // Shadow ellipse (grounding)
    const shadow = document.createElementNS(ns, 'ellipse');
    shadow.setAttribute('cx', '0');
    shadow.setAttribute('cy', '22');
    shadow.setAttribute('rx', '18');
    shadow.setAttribute('ry', '5');
    shadow.setAttribute('fill', 'rgba(0,0,0,0.35)');
    shadow.setAttribute('pointer-events', 'none');
    g.appendChild(shadow);

    // Token shape
    const color  = actor.color || '#E63946';
    const initials = actor.initials || actor.name?.charAt(0)?.toUpperCase() || '?';
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '0');
    circle.setAttribute('cy', '0');
    circle.setAttribute('r', '22');
    circle.setAttribute('fill', color);
    circle.setAttribute('stroke', 'white');
    circle.setAttribute('stroke-width', '2');
    g.appendChild(circle);

    // Platform indicator: small glow ring when on platform
    if (onPlatform) {
      const ring = document.createElementNS(ns, 'circle');
      ring.setAttribute('cx', '0');
      ring.setAttribute('cy', '0');
      ring.setAttribute('r', '26');
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke', '#c8a060');
      ring.setAttribute('stroke-width', '1.5');
      ring.setAttribute('opacity', '0.6');
      ring.setAttribute('pointer-events', 'none');
      g.appendChild(ring);
    }

    // Initials
    const text = document.createElementNS(ns, 'text');
    text.setAttribute('class', 'token-initials');
    text.setAttribute('x', '0');
    text.setAttribute('y', '0');
    text.setAttribute('font-size', initials.length > 1 ? '11' : '14');
    text.textContent = initials;
    g.appendChild(text);

    layer.appendChild(g);
  }
}

// Update the stage SVG cursor based on mode
export function updateStageCursor(mode) {
  const svg = getSVG();
  svg.classList.remove('mode-place', 'mode-select');
  svg.classList.add(`mode-${mode}`);
}
