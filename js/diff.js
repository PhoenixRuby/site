// Viewer line diff, shared without DOM or event dependencies.
(() => {
'use strict';
const viewerDiffDefaults = Object.freeze({
  diffHighlightMaxLines: 24_000,
  diffHighlightMaxChars: 500_000,
  diffMaxLines: 48000,
  diffMaxCells: 8_000_000
});

function viewerLineDiff(before, after, limits = viewerDiffDefaults) {
  const oldLines = before.split(/\r\n|\n|\r/);
  const newLines = after.split(/\r\n|\n|\r/);
  if (oldLines.length + newLines.length > limits.diffMaxLines) return null;
  let start = 0;
  while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) start++;
  let oldEnd = oldLines.length, newEnd = newLines.length;
  while (oldEnd > start && newEnd > start && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  const rows = oldLines.slice(0, start).map(line => [line, line]);
  if ((oldEnd - start) * (newEnd - start) > limits.diffMaxCells) {
    const anchors = viewerDiffAnchors(oldLines, newLines, start, oldEnd, newEnd);
    if (!anchors.length) return null;
    let oldStart = start, newStart = start;
    let remaining = limits.diffMaxCells;
    for (const [oldIndex, newIndex] of [...anchors, [oldEnd, newEnd]]) {
      const cells = (oldIndex - oldStart) * (newIndex - newStart);
      if (cells > remaining) return null;
      remaining -= cells;
      viewerAppendDiffRows(rows, oldLines, newLines, oldStart, newStart, oldIndex, newIndex);
      if (oldIndex === oldEnd) break;
      rows.push([oldLines[oldIndex], newLines[newIndex]]);
      oldStart = oldIndex + 1;
      newStart = newIndex + 1;
    }
  } else {
    viewerAppendDiffRows(rows, oldLines, newLines, start, start, oldEnd, newEnd);
  }
  for (const line of oldLines.slice(oldEnd)) rows.push([line, line]);
  return rows;
}

// 用只在兩版各出現一次的相同行切段，並保留順序一致的最長序列。
function viewerDiffAnchors(oldLines, newLines, start, oldEnd, newEnd) {
  function uniquePositions(lines, end) {
    const positions = new Map();
    for (let i = start; i < end; i++) {
      positions.set(lines[i], positions.has(lines[i]) ? -1 : i);
    }
    return positions;
  }
  const oldPositions = uniquePositions(oldLines, oldEnd);
  const newPositions = uniquePositions(newLines, newEnd);
  const candidates = [];
  for (const [line, oldIndex] of oldPositions) {
    const newIndex = newPositions.get(line);
    if (oldIndex >= 0 && newIndex >= 0) candidates.push([oldIndex, newIndex]);
  }
  const tails = [];
  const previous = [];
  candidates.forEach(([, newIndex], index) => {
    let low = 0, high = tails.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (candidates[tails[mid]][1] < newIndex) low = mid + 1;
      else high = mid;
    }
    previous[index] = low ? tails[low - 1] : -1;
    tails[low] = index;
  });
  const anchors = [];
  for (let index = tails.at(-1); index >= 0; index = previous[index]) {
    anchors.push(candidates[index]);
  }
  return anchors.reverse();
}

function viewerAppendDiffRows(rows, oldLines, newLines, oldStart, newStart, oldEnd, newEnd) {
  const height = oldEnd - oldStart, width = newEnd - newStart;
  if (!height || !width) {
    for (let i = oldStart; i < oldEnd; i++) rows.push([oldLines[i], null]);
    for (let j = newStart; j < newEnd; j++) rows.push([null, newLines[j]]);
    return;
  }
  const stride = width + 1;
  const scores = new Uint32Array((height + 1) * stride);
  for (let i = height - 1; i >= 0; i--) {
    for (let j = width - 1; j >= 0; j--) {
      const at = i * stride + j;
      scores[at] = oldLines[oldStart + i] === newLines[newStart + j]
        ? 1 + scores[at + stride + 1] : Math.max(scores[at + stride], scores[at + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < height || j < width) {
    if (i < height && j < width && oldLines[oldStart + i] === newLines[newStart + j]) {
      rows.push([oldLines[oldStart + i++], newLines[newStart + j++]]);
    } else if (i < height && (j === width || scores[(i + 1) * stride + j] >= scores[i * stride + j + 1])) {
      rows.push([oldLines[oldStart + i++], null]);
    } else {
      rows.push([null, newLines[newStart + j++]]);
    }
  }
}

window.SiteDiff = Object.freeze({ lines: viewerLineDiff });
})();
