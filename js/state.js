// ===================== Central State Store =====================
// Simple observer pattern — all modules call setState() and subscribe()

let _state = {
  project: {
    id: 'proj_1',
    title: '走位紀錄',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    actors: [],
    acts: []
  },
  ui: {
    activeSceneId: null,
    activeKeyframeIndex: 0,
    selectedActorId: null,
    mode: 'place',         // 'place' | 'select'
    playbackSpeed: 1,
    isPlaying: false,
    showZones: true
  }
};

const _listeners = [];

export function getState() {
  return _state;
}

export function setState(patch) {
  _state = deepMerge(_state, patch);
  _state.project.updatedAt = new Date().toISOString();
  _listeners.forEach(fn => fn(_state));
}

export function subscribe(fn) {
  _listeners.push(fn);
  return () => {
    const i = _listeners.indexOf(fn);
    if (i >= 0) _listeners.splice(i, 1);
  };
}

// ---- Helpers ----

function deepMerge(target, patch) {
  const result = Object.assign({}, target);
  for (const key of Object.keys(patch)) {
    if (patch[key] !== null && typeof patch[key] === 'object' && !Array.isArray(patch[key])) {
      result[key] = deepMerge(target[key] || {}, patch[key]);
    } else {
      result[key] = patch[key];
    }
  }
  return result;
}

// ---- Scene Helpers ----

export function getActiveScene() {
  const { project, ui } = getState();
  if (!ui.activeSceneId) return null;
  for (const act of project.acts) {
    const scene = act.scenes.find(s => s.id === ui.activeSceneId);
    if (scene) return scene;
  }
  return null;
}

export function getActiveKeyframe() {
  const scene = getActiveScene();
  if (!scene || !scene.keyframes.length) return null;
  return scene.keyframes[getState().ui.activeKeyframeIndex] || scene.keyframes[0];
}

export function getActorById(id) {
  return getState().project.actors.find(a => a.id === id) || null;
}

// ---- Mutators ----

export function addActor(actor) {
  setState({
    project: {
      actors: [...getState().project.actors, actor]
    }
  });
}

export function updateActor(id, patch) {
  setState({
    project: {
      actors: getState().project.actors.map(a => a.id === id ? { ...a, ...patch } : a)
    }
  });
}

export function removeActor(id) {
  const { project } = getState();
  // Remove from all keyframes
  const acts = project.acts.map(act => ({
    ...act,
    scenes: act.scenes.map(scene => ({
      ...scene,
      keyframes: scene.keyframes.map(kf => ({
        ...kf,
        positions: kf.positions.filter(p => p.actorId !== id)
      }))
    }))
  }));
  setState({
    project: {
      actors: project.actors.filter(a => a.id !== id),
      acts
    }
  });
}

export function addAct(act) {
  setState({ project: { acts: [...getState().project.acts, act] } });
}

export function removeAct(actId) {
  setState({ project: { acts: getState().project.acts.filter(a => a.id !== actId) } });
}

export function addScene(actId, scene) {
  setState({
    project: {
      acts: getState().project.acts.map(act =>
        act.id === actId ? { ...act, scenes: [...act.scenes, scene] } : act
      )
    }
  });
}

export function removeScene(sceneId) {
  setState({
    project: {
      acts: getState().project.acts.map(act => ({
        ...act,
        scenes: act.scenes.filter(s => s.id !== sceneId)
      }))
    }
  });
}

export function updateScene(sceneId, patch) {
  setState({
    project: {
      acts: getState().project.acts.map(act => ({
        ...act,
        scenes: act.scenes.map(s => s.id === sceneId ? { ...s, ...patch } : s)
      }))
    }
  });
}

export function addKeyframe(sceneId, keyframe) {
  updateScene(sceneId, {
    keyframes: [...(getActiveScene()?.keyframes || []), keyframe]
  });
}

export function insertKeyframe(sceneId, afterIndex, keyframe) {
  const scene = getState().project.acts.flatMap(a => a.scenes).find(s => s.id === sceneId);
  if (!scene) return;
  const keyframes = [...scene.keyframes];
  keyframes.splice(afterIndex + 1, 0, keyframe);
  updateScene(sceneId, { keyframes });
}

export function moveKeyframe(sceneId, fromIndex, toIndex) {
  const scene = getState().project.acts.flatMap(a => a.scenes).find(s => s.id === sceneId);
  if (!scene) return;
  const keyframes = [...scene.keyframes];
  const [moved] = keyframes.splice(fromIndex, 1);
  keyframes.splice(toIndex, 0, moved);
  updateScene(sceneId, { keyframes });
}

export function updateKeyframe(sceneId, index, patch) {
  const scene = getState().project.acts
    .flatMap(a => a.scenes)
    .find(s => s.id === sceneId);
  if (!scene) return;
  const keyframes = scene.keyframes.map((kf, i) => i === index ? { ...kf, ...patch } : kf);
  updateScene(sceneId, { keyframes });
}

export function removeKeyframe(sceneId, index) {
  const scene = getState().project.acts
    .flatMap(a => a.scenes)
    .find(s => s.id === sceneId);
  if (!scene || scene.keyframes.length <= 1) return;
  const keyframes = scene.keyframes.filter((_, i) => i !== index);
  updateScene(sceneId, { keyframes });
  const newIdx = Math.min(getState().ui.activeKeyframeIndex, keyframes.length - 1);
  setState({ ui: { activeKeyframeIndex: newIdx } });
}

export function setActorPosition(actorId, x, y) {
  const { ui } = getState();
  const scene = getActiveScene();
  if (!scene) return;
  const kf = scene.keyframes[ui.activeKeyframeIndex];
  if (!kf) return;

  const positions = kf.positions.filter(p => p.actorId !== actorId);
  positions.push({ actorId, x, y, facing: 180, visible: true });

  updateKeyframe(scene.id, ui.activeKeyframeIndex, { positions });
}

export function toggleActorVisibility(actorId) {
  const { ui } = getState();
  const scene = getActiveScene();
  if (!scene) return;
  const kf = scene.keyframes[ui.activeKeyframeIndex];
  if (!kf) return;

  const existing = kf.positions.find(p => p.actorId === actorId);
  let positions;
  if (existing) {
    positions = kf.positions.map(p =>
      p.actorId === actorId ? { ...p, visible: !p.visible } : p
    );
  } else {
    // Actor has no position in this keyframe yet — add as offstage
    positions = [...kf.positions, { actorId, x: 0.5, y: 0.5, facing: 180, visible: false }];
  }
  updateKeyframe(scene.id, ui.activeKeyframeIndex, { positions });
}

// ---- ID Generator ----
export function genId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
