// ===================== LocalStorage Persistence =====================

const STORAGE_KEY = 'blockingApp_v1';

export function saveToStorage(project) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
  } catch (e) {
    console.warn('儲存失敗（儲存空間可能已滿）', e);
  }
}

export function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.warn('載入失敗', e);
    return null;
  }
}

export function exportJSON(project) {
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `走位紀錄_${sanitizeFilename(project.title)}_${dateStr()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importJSON(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const project = JSON.parse(e.target.result);
        // Basic validation
        if (!project.actors || !project.acts) throw new Error('格式不符');
        resolve(project);
      } catch (err) {
        reject(new Error('無法解析 JSON 檔案：' + err.message));
      }
    };
    reader.onerror = () => reject(new Error('讀取檔案失敗'));
    reader.readAsText(file);
  });
}

function sanitizeFilename(name) {
  return (name || '走位').replace(/[^\w\u4e00-\u9fff\s-]/g, '').trim().replace(/\s+/g, '_');
}

function dateStr() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
}
