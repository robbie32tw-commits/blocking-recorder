// ===================== Export Engine =====================

import { getState, getActiveScene } from './state.js';
import { SVG_W, SVG_H } from './stage.js';

// Convert the stage SVG to a PNG data URL
async function svgToPNG(width = SVG_W * 2, height = SVG_H * 2) {
  const svgEl = document.getElementById('stage-svg');
  if (!svgEl) throw new Error('找不到舞台 SVG');

  // Clone SVG to avoid modifying original
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);

  // Inline background color
  clone.style.background = '#2a1f0e';

  const svgData = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#2a1f0e';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG 轉換失敗'));
    };
    img.src = url;
  });
}

// Export current stage view as PNG
export async function exportPNG() {
  try {
    const dataURL = await svgToPNG(SVG_W * 2, SVG_H * 2);
    const a = document.createElement('a');
    a.href = dataURL;
    const scene = getActiveScene();
    const title = scene?.title || '走位圖';
    a.download = `走位_${title}.png`;
    a.click();
  } catch (e) {
    alert('匯出 PNG 失敗：' + e.message);
  }
}

// Export all keyframes of the active scene as a multi-page PDF
export async function exportPDF() {
  const scene = getActiveScene();
  if (!scene) {
    alert('請先選擇一個場景');
    return;
  }

  if (!window.jspdf) {
    alert('PDF 函式庫尚未載入，請稍後再試');
    return;
  }

  const { jsPDF } = window.jspdf;
  const { project, ui } = getState();

  // Find act title
  let actTitle = '';
  for (const act of project.acts) {
    if (act.scenes.find(s => s.id === scene.id)) {
      actTitle = act.title || `第${act.number}幕`;
      break;
    }
  }

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297; // A4 landscape mm
  const pageH = 210;
  const margin = 10;

  // Save current keyframe index
  const savedIndex = ui.activeKeyframeIndex;

  for (let i = 0; i < scene.keyframes.length; i++) {
    if (i > 0) doc.addPage();

    const kf = scene.keyframes[i];

    // ---- Switch to this keyframe to render it ----
    const { setState: setStateFn, renderActors } = await import('./state.js');
    const { renderActors: renderActorsFn } = await import('./stage.js');

    // Temporarily render this keyframe
    await renderKeyframeForExport(i);

    // ---- Capture stage PNG ----
    let stageDataURL;
    try {
      stageDataURL = await svgToPNG(SVG_W * 2, SVG_H * 2);
    } catch (e) {
      stageDataURL = null;
    }

    // ---- Page layout ----
    const stageAreaW = pageW * 0.65;
    const stageAreaH = pageH - margin * 2 - 20;
    const stageX = margin;
    const stageY = margin + 16;

    // Stage image (maintain 4:3 aspect ratio)
    const imgH = stageAreaW * (SVG_H / SVG_W);
    const actualH = Math.min(imgH, stageAreaH);
    const actualW = actualH * (SVG_W / SVG_H);

    if (stageDataURL) {
      doc.addImage(stageDataURL, 'PNG', stageX, stageY, actualW, actualH);
    }

    // ---- Page header ----
    doc.setFontSize(9);
    doc.setTextColor(150);
    doc.text(`${project.title}  ›  ${actTitle}  ›  ${scene.title || '場景'}`, margin, margin + 6);

    doc.setFontSize(11);
    doc.setTextColor(50);
    doc.text(`幀 ${i + 1} / ${scene.keyframes.length}：${kf.beat || ''}`, margin, margin + 12);

    // ---- Right panel: actor legend + annotation ----
    const rightX = margin + stageAreaW + 8;
    const rightW = pageW - rightX - margin;
    let rightY = stageY;

    // Actor legend
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text('演員', rightX, rightY);
    rightY += 6;

    for (const actor of project.actors) {
      const pos = kf.positions.find(p => p.actorId === actor.id);
      const color = hexToRGB(actor.color || '#888888');
      doc.setFillColor(color.r, color.g, color.b);
      doc.circle(rightX + 2, rightY - 1.5, 2, 'F');
      doc.setFontSize(8);
      doc.setTextColor(60);
      const label = pos?.visible === false ? `${actor.name} (台下)` : actor.name;
      doc.text(label, rightX + 6, rightY);
      rightY += 6;
    }

    rightY += 4;

    // Annotation
    if (kf.annotation) {
      doc.setFontSize(9);
      doc.setTextColor(80);
      doc.text('走位備註', rightX, rightY);
      rightY += 6;
      doc.setFontSize(8);
      doc.setTextColor(60);
      const lines = doc.splitTextToSize(kf.annotation, rightW);
      doc.text(lines, rightX, rightY);
    }

    // ---- Footer ----
    const now = new Date();
    doc.setFontSize(7);
    doc.setTextColor(180);
    doc.text(
      `匯出時間：${now.getFullYear()}/${now.getMonth()+1}/${now.getDate()}`,
      pageW - margin,
      pageH - 5,
      { align: 'right' }
    );
    doc.text(`${i + 1} / ${scene.keyframes.length}`, pageW / 2, pageH - 5, { align: 'center' });
  }

  // Restore original keyframe
  await renderKeyframeForExport(savedIndex);

  const filename = `走位_${scene.title || '場景'}.pdf`;
  doc.save(filename);
}

async function renderKeyframeForExport(index) {
  const { setState } = await import('./state.js');
  const { renderActors } = await import('./stage.js');
  setState({ ui: { activeKeyframeIndex: index } });
  renderActors();
  // Small delay to allow SVG to update
  await new Promise(r => setTimeout(r, 50));
}

function hexToRGB(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 128, g: 128, b: 128 };
}
