/**
 * Universal tactile SVG renderer for both split columnar-staggered keyboards
 * (torabo-tsuki LP, Corne, Sofle, custom ZMK) and unibody row-staggered boards
 * (HHKB, MacBook ANSI, ANSI 60%), plus synchronized 10-finger ergonomic guide.
 */

import { CODE_TO_ZHUYIN, formatZhuyinDisplay } from './bopomofo.js';
import { findPhysicalKeyForCode, getLayerTriggerKeys } from './zmk-layout.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Geometry scaling: 1 ZMK/QMK unit (100) maps to 54 SVG pixels with a 3px inter-cap gap.
const SCALE = 0.54;
const GAP = 3;
const PAD_X = 32;
const PAD_Y = 26;

// Create an SVG element with attributes in one concise helper.
function svgEl(tag, attrs = {}, textContent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (textContent !== null) {
    el.textContent = textContent;
  }
  return el;
}

// Rotate a 2D point around (rx, ry) by `deg` degrees.
function rotatePoint(px, py, deg, rx, ry) {
  if (!deg) return { x: px, y: py };
  const rad = (deg * Math.PI) / 180;
  const dx = px - rx;
  const dy = py - ry;
  return {
    x: rx + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: ry + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

// Compute the 4 transformed corners and center of a keycap in SVG space.
function computeKeyMetrics(key, originX, originY, { padX = PAD_X, padY = PAD_Y, gap = GAP } = {}) {
  const capW = Math.max(20, (key.w || 100) * SCALE - gap);
  const capH = Math.max(18, (key.h || 100) * SCALE - gap);
  const x = padX + (key.x - originX) * SCALE + gap / 2;
  const y = padY + (key.y - originY) * SCALE + gap / 2;
  const rx = padX + ((key.rx || 0) - originX) * SCALE;
  const ry = padY + ((key.ry || 0) - originY) * SCALE;

  const corners = [
    rotatePoint(x, y, key.rot, rx, ry),
    rotatePoint(x + capW, y, key.rot, rx, ry),
    rotatePoint(x + capW, y + capH, key.rot, rx, ry),
    rotatePoint(x, y + capH, key.rot, rx, ry),
  ];
  const center = rotatePoint(x + capW / 2, y + capH / 2, key.rot, rx, ry);
  return { x, y, capW, capH, rx, ry, corners, center };
}

/**
 * Interactive universal SVG keyboard view (supports arbitrary unibody & split layouts).
 */
export class SplitKeyboardView {
  constructor(container, parsedLayout, { compact = false } = {}) {
    this.container = container;
    this.layout = parsedLayout;
    this.compact = Boolean(compact);
    this.keyGroups = new Map();
    this.keyMetrics = new Map();
    this.overlayGroup = null;
    this.svg = null;
    this.splitMidSvgX = 0;
    this.renderBase();
  }

  // Rebuild SVG DOM whenever the user switches presets or imports a custom layout/keymap.
  setLayout(parsedLayout) {
    this.layout = parsedLayout;
    this.renderBase();
  }

  // Render dynamic unibody or split chassis plates, all physical keycaps, and chord overlay.
  renderBase() {
    this.container.innerHTML = '';
    this.keyGroups.clear();
    this.keyMetrics.clear();

    const keys = this.layout.keys || [];
    if (keys.length === 0) return;

    // Normalize coordinates to start cleanly at (0, 0) and tighten split corridor when compact.
    const padX = this.compact ? 8 : PAD_X;
    const padY = this.compact ? 8 : PAD_Y;
    const gap = this.compact ? 2.2 : GAP;
    const platePad = this.compact ? 6 : 14;

    let rightShiftX = 0;
    if (this.compact && this.layout.isSplit) {
      const leftMax = Math.max(...keys.filter((k) => k.half === 'L').map((k) => k.x + (k.w || 100)));
      const rightMin = Math.min(...keys.filter((k) => k.half === 'R').map((k) => k.x));
      if (Number.isFinite(leftMax) && Number.isFinite(rightMin) && rightMin - leftMax > 95) {
        rightShiftX = (rightMin - leftMax) - 95;
      }
    }

    const originX = Math.min(...keys.map((k) => k.x));
    const originY = Math.min(...keys.map((k) => k.y));

    let minSvgX = Infinity;
    let maxSvgX = -Infinity;
    let minSvgY = Infinity;
    let maxSvgY = -Infinity;

    const leftBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const rightBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };

    for (const key of keys) {
      const shiftedKey = rightShiftX > 0 && key.half === 'R'
        ? { ...key, x: key.x - rightShiftX, rx: key.rx ? key.rx - rightShiftX : 0 }
        : key;
      const m = computeKeyMetrics(shiftedKey, originX, originY, { padX, padY, gap });
      this.keyMetrics.set(key.physIdx, m);
      const b = key.half === 'L' ? leftBounds : rightBounds;
      for (const pt of m.corners) {
        if (pt.x < minSvgX) minSvgX = pt.x;
        if (pt.x > maxSvgX) maxSvgX = pt.x;
        if (pt.y < minSvgY) minSvgY = pt.y;
        if (pt.y > maxSvgY) maxSvgY = pt.y;
        if (pt.x < b.minX) b.minX = pt.x;
        if (pt.x > b.maxX) b.maxX = pt.x;
        if (pt.y < b.minY) b.minY = pt.y;
        if (pt.y > b.maxY) b.maxY = pt.y;
      }
    }

    const width = Math.ceil(maxSvgX + padX);
    const height = Math.ceil(maxSvgY + padY + (this.compact ? 4 : 8));
    this.splitMidSvgX = padX + (this.layout.splitMidX - originX - rightShiftX / 2) * SCALE;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'kb-svg',
      role: 'img',
      'aria-label': `${this.layout.name || '鍵盤'} 手勢提示圖`,
    });

    // Reusable SVG arrowhead marker for cross-hand chord and combo bridges.
    const defs = svgEl('defs');
    const marker = svgEl('marker', {
      id: 'chord-arrow',
      viewBox: '0 0 10 10',
      refX: '7',
      refY: '5',
      markerWidth: '6',
      markerHeight: '6',
      orient: 'auto-start-reverse',
    });
    marker.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', class: 'chord-arrow-fill' }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    // Draw either two split chassis halves or one sleek unibody bezel.
    const platesGroup = svgEl('g', { class: 'kb-plates' });
    const plateRx = this.compact ? 12 : 18;
    if (this.layout.isSplit && leftBounds.minX < Infinity && rightBounds.minX < Infinity) {
      platesGroup.appendChild(svgEl('rect', {
        x: Math.round(leftBounds.minX - platePad),
        y: Math.round(leftBounds.minY - platePad),
        width: Math.round(leftBounds.maxX - leftBounds.minX + platePad * 2),
        height: Math.round(leftBounds.maxY - leftBounds.minY + platePad * 2 + 3),
        rx: plateRx,
        class: 'kb-plate',
      }));
      platesGroup.appendChild(svgEl('rect', {
        x: Math.round(rightBounds.minX - platePad),
        y: Math.round(rightBounds.minY - platePad),
        width: Math.round(rightBounds.maxX - rightBounds.minX + platePad * 2),
        height: Math.round(rightBounds.maxY - rightBounds.minY + platePad * 2 + 3),
        rx: plateRx,
        class: 'kb-plate',
      }));

      // Center split badge and half labels are omitted in compact overlay mode to maximize cap size.
      const corridorCenterX = Math.round((leftBounds.maxX + rightBounds.minX) / 2);
      const corridorY = Math.round((minSvgY + maxSvgY) * 0.36);
      this.splitMidSvgX = corridorCenterX;
      if (!this.compact) {
        if (rightBounds.minX - leftBounds.maxX >= 56) {
          const tbGroup = svgEl('g', { class: 'kb-trackball-hint' });
          tbGroup.appendChild(svgEl('circle', { cx: corridorCenterX, cy: corridorY, r: 20, class: 'tb-outer' }));
          tbGroup.appendChild(svgEl('circle', { cx: corridorCenterX, cy: corridorY, r: 12, class: 'tb-inner' }));
          tbGroup.appendChild(svgEl('text', {
            x: corridorCenterX,
            y: corridorY + 34,
            'text-anchor': 'middle',
            class: 'tb-label',
          }, 'SPLIT'));
          platesGroup.appendChild(tbGroup);
        }

        platesGroup.appendChild(svgEl('text', {
          x: Math.round(leftBounds.minX),
          y: Math.round(leftBounds.minY - 3),
          class: 'kb-half-label',
        }, 'LEFT · 左手'));
        platesGroup.appendChild(svgEl('text', {
          x: Math.round(rightBounds.maxX),
          y: Math.round(rightBounds.minY - 3),
          'text-anchor': 'end',
          class: 'kb-half-label',
        }, '右手 · RIGHT'));
      }
    } else {
      // Unibody chassis frame (HHKB / MacBook / ANSI 60%).
      platesGroup.appendChild(svgEl('rect', {
        x: Math.round(minSvgX - platePad),
        y: Math.round(minSvgY - platePad),
        width: Math.round(maxSvgX - minSvgX + platePad * 2),
        height: Math.round(maxSvgY - minSvgY + platePad * 2 + 3),
        rx: plateRx,
        class: 'kb-plate',
      }));
      if (!this.compact) {
        platesGroup.appendChild(svgEl('text', {
          x: Math.round(minSvgX),
          y: Math.round(minSvgY - 3),
          class: 'kb-half-label',
        }, `${(this.layout.name || 'KEYBOARD').toUpperCase()}`));
      }
    }
    svg.appendChild(platesGroup);

    // Render all physical keys using each key's computed metrics.
    const keysGroup = svgEl('g', { class: 'kb-keys' });
    for (const key of keys) {
      const m = this.keyMetrics.get(key.physIdx);
      const g = this.buildKeyNode(key, m);
      keysGroup.appendChild(g);
      this.keyGroups.set(key.physIdx, g);
    }
    svg.appendChild(keysGroup);

    // Overlay layer for animated cross-hand chord and combo bridge arcs.
    this.overlayGroup = svgEl('g', { class: 'kb-overlay' });
    svg.appendChild(this.overlayGroup);

    this.svg = svg;
    this.container.appendChild(svg);
  }

  // Construct a single SVG keycap group supporting variable w/h/rot and dual legends.
  buildKeyNode(key, m) {
    const { x, y, capW, capH, rx, ry } = m;
    const b0 = key.layers[0];
    const isUnbound = !b0 || b0.type === 'none';
    const isHalfHeight = capH < 32;

    const attrs = {
      class: `kb-key${isUnbound ? ' is-unbound' : ''}${key.isInnerMod ? ' is-inner-mod' : ''}${isHalfHeight ? ' is-half-height' : ''}`,
      'data-phys': key.physIdx,
      'data-half': key.half,
      'data-finger': key.finger,
    };
    if (key.rot) {
      attrs.transform = `rotate(${key.rot} ${rx} ${ry})`;
    }

    const g = svgEl('g', attrs);
    const body = svgEl('g', { class: 'kb-key-body' });

    // Keycap base lip (subtle tactile PBT height).
    body.appendChild(svgEl('rect', {
      x,
      y: y + (isHalfHeight ? 2 : 3),
      width: capW,
      height: capH,
      rx: isHalfHeight ? 5 : 8,
      class: 'key-lip',
    }));

    // Main keycap top surface.
    body.appendChild(svgEl('rect', {
      x,
      y,
      width: capW,
      height: capH - (isHalfHeight ? 1 : 2),
      rx: isHalfHeight ? 4 : 7,
      class: 'key-face',
    }));

    // Tactile homing bar on F and J keys.
    if (key.isHomeBump && !isHalfHeight) {
      body.appendChild(svgEl('rect', {
        x: x + capW / 2 - 7,
        y: y + capH - 7,
        width: 14,
        height: 2,
        rx: 1,
        class: 'key-homing',
      }));
    }

    // Top-left secondary legend (hidden on half-height arrow keys).
    const subText = svgEl('text', {
      x: x + 5,
      y: y + 12.5,
      class: 'key-legend-sub',
    });
    body.appendChild(subText);

    // Center primary legend (vertically centered on half-height arrow keys).
    const mainText = svgEl('text', {
      x: x + capW / 2,
      y: isHalfHeight ? y + capH / 2 + 4 : y + capH * 0.68,
      'text-anchor': 'middle',
      class: 'key-legend-main',
    });
    body.appendChild(mainText);

    // Top-right secondary layer corner legend (used by cheatsheet dual-layer view).
    const cornerText = svgEl('text', {
      x: x + capW - 4.5,
      y: y + 12.5,
      'text-anchor': 'end',
      class: 'key-legend-corner',
    });
    body.appendChild(cornerText);

    // Top-right role tag ("按住" / "點擊" / "同時") revealed only on highlighted gesture keys.
    const roleBadge = svgEl('text', {
      x: x + capW - 4.5,
      y: y + 12.5,
      'text-anchor': 'end',
      class: 'key-role-tag',
    });
    body.appendChild(roleBadge);

    g.appendChild(body);
    return g;
  }

  /**
   * Update keycap legends, active gesture highlights, chord/combo arc, lookahead, and heatmap.
   */
  update({
    scheme = 'zhuyin',
    gesture = null,
    nextGesture = null,
    activeLayerPreview = null,
    legendMode = 'dual',
    layerRowPref = 'home',
    showHeatmap = false,
    telemetryBySymbol = {},
    secondaryLayer = null,
    showSecondaryZhuyin = true,
    secondaryStyle = 'corner',
    highlightLayerTriggers = false,
  }) {
    const displayLayer = activeLayerPreview !== null
      ? Math.min(activeLayerPreview, this.layout.layerCount - 1)
      : (gesture && gesture.layer >= 1 ? gesture.layer : 0);

    const holdIdx = gesture?.holdKey?.physIdx ?? -1;
    const primaryIdx = gesture?.primaryKey?.physIdx ?? -1;
    const comboIndices = new Set((gesture?.comboKeys || []).map((k) => k.physIdx));
    const altIndices = new Set((gesture?.altKeys || []).map((k) => k.physIdx));
    const nextIdx = nextGesture?.primaryKey?.physIdx ?? -1;
    const nextHoldIdx = nextGesture?.holdKey?.physIdx ?? -1;
    const previewTriggerIndices = new Set(
      highlightLayerTriggers && displayLayer > 0
        ? getLayerTriggerKeys(this.layout, displayLayer).map((k) => k.physIdx)
        : []
    );

    for (const key of this.layout.keys) {
      const g = this.keyGroups.get(key.physIdx);
      if (!g) continue;

      const b0 = key.layers[0];
      const bActive = key.layers[displayLayer] && key.layers[displayLayer].type !== 'trans'
        ? key.layers[displayLayer]
        : b0;

      g.classList.remove(
        'is-hold', 'is-target', 'is-alt', 'is-next', 'is-next-hold',
        'is-layer-active', 'is-dim-row', 'is-trans-key', 'is-long-label',
        'is-slash-pair', 'is-no-sub',
        'heat-1', 'heat-2', 'heat-3'
      );

      const hasDistinctLayerBinding = displayLayer > 0
        && key.layers[displayLayer]
        && key.layers[displayLayer].type !== 'trans'
        && key.layers[displayLayer].type !== 'none';
      if (hasDistinctLayerBinding) {
        g.classList.add('is-layer-active');
        const isNumberKey = /^Digit[0-9]$/.test(key.layers[displayLayer].code || '');
        if (isNumberKey && this.layout.hasDualRowNumbersL1) {
          if (layerRowPref === 'home' && key.row === 1) g.classList.add('is-dim-row');
          if (layerRowPref === 'top' && key.row === 2) g.classList.add('is-dim-row');
        }
      } else if (highlightLayerTriggers && displayLayer > 0 && !previewTriggerIndices.has(key.physIdx)) {
        g.classList.add('is-trans-key');
      }

      const subText = g.querySelector('.key-legend-sub');
      const mainText = g.querySelector('.key-legend-main');
      const cornerText = g.querySelector('.key-legend-corner');
      const roleTag = g.querySelector('.key-role-tag');
      roleTag.textContent = '';
      if (cornerText) cornerText.textContent = '';

      const zhuyinSym = bActive?.code ? CODE_TO_ZHUYIN[bActive.code] : null;
      const isAlphaKey = Boolean(bActive?.code && /^Key[A-Z]$/.test(bActive.code));
      const baseEnLabel = b0?.label || '';
      const activeEnLabel = bActive?.label || '';

      if (!b0 || b0.type === 'none') {
        subText.textContent = '';
        mainText.textContent = '';
      } else if (legendMode === 'english') {
        subText.textContent = displayLayer > 0 && hasDistinctLayerBinding
          ? baseEnLabel
          : (b0.holdLabel || '');
        mainText.textContent = activeEnLabel;
      } else if (scheme === 'pinyin') {
        if (legendMode === 'blind' && isAlphaKey) {
          subText.textContent = '';
          mainText.textContent = '';
        } else if (isAlphaKey) {
          subText.textContent = legendMode === 'dual' && zhuyinSym ? zhuyinSym : '';
          mainText.textContent = activeEnLabel;
        } else if (bActive?.code === 'Space') {
          subText.textContent = '確認';
          mainText.textContent = 'SPACE';
        } else {
          subText.textContent = b0.holdLabel || '';
          mainText.textContent = activeEnLabel;
        }
      } else if (legendMode === 'blind' && (b0.type === 'kp' || b0.type === 'mt') && zhuyinSym) {
        subText.textContent = '';
        mainText.textContent = '';
      } else if (zhuyinSym) {
        const displayZy = formatZhuyinDisplay(zhuyinSym);
        if (legendMode === 'zhuyin') {
          subText.textContent = displayLayer > 0 && hasDistinctLayerBinding ? baseEnLabel : '';
          mainText.textContent = displayZy === '␣' ? 'SPACE' : displayZy;
        } else {
          subText.textContent = displayLayer > 0 && hasDistinctLayerBinding
            ? `${baseEnLabel}·${activeEnLabel}`
            : (activeEnLabel === 'SPACE' ? '一聲' : activeEnLabel);
          mainText.textContent = displayZy === '␣' ? 'SPACE' : displayZy;
        }
      } else {
        subText.textContent = displayLayer > 0 && hasDistinctLayerBinding
          ? baseEnLabel
          : (b0.holdLabel || '');
        mainText.textContent = activeEnLabel;
      }

      // Render secondary layer legend on L0 cheatsheet (inline "ㄕ/ㄓ" slash or top-right corner).
      let usedSlashPair = false;
      if (secondaryLayer !== null && displayLayer === 0 && b0 && b0.type !== 'none') {
        const bSec = key.layers[secondaryLayer];
        const hasDistinctSec = bSec && bSec.type !== 'trans' && bSec.type !== 'none';
        if (hasDistinctSec) {
          const isSecDigit = /^Digit[0-9]$/.test(bSec.code || '');
          const skipDuplicateDigit = isSecDigit && this.layout.hasDualRowNumbersL1
            && ((layerRowPref === 'home' && key.row === 1)
              || (layerRowPref === 'top' && key.row === 2));
          if (!skipDuplicateDigit) {
            const secZy = showSecondaryZhuyin && bSec.code ? CODE_TO_ZHUYIN[bSec.code] : null;
            const shortLabel = bSec.label === 'CAPS' ? 'CAP' : bSec.label;
            const slashSec = secZy ? formatZhuyinDisplay(secZy) : shortLabel;
            const baseMain = mainText.textContent;

            if (secondaryStyle === 'slash' && baseMain.length <= 2 && slashSec.length === 1) {
              mainText.textContent = '';
              mainText.appendChild(svgEl('tspan', { class: 'legend-l0' }, baseMain));
              mainText.appendChild(svgEl('tspan', { class: 'legend-sep' }, '/'));
              mainText.appendChild(svgEl('tspan', { class: 'legend-l1' }, slashSec));
              g.classList.add('is-slash-pair');
              usedSlashPair = true;
            } else if (cornerText) {
              cornerText.textContent = secZy ? `${shortLabel}${formatZhuyinDisplay(secZy)}` : shortLabel;
            }
          }
        }
      }

      if (!subText.textContent) {
        g.classList.add('is-no-sub');
      }

      // Scale down long keycap labels (e.g. SPACE, BKSP, PgUp, Vol+, Scr↑) to fit 1u caps cleanly.
      if (!usedSlashPair && mainText.textContent.length >= 4) {
        g.classList.add('is-long-label');
      }

      // Apply gesture states with clear priority: Hold / Combo / Target > Alt > Lookahead.
      if (key.physIdx === holdIdx || previewTriggerIndices.has(key.physIdx)) {
        g.classList.add('is-hold');
        roleTag.textContent = '按住';
        if (cornerText) cornerText.textContent = '';
      } else if (comboIndices.has(key.physIdx)) {
        g.classList.add('is-target');
        roleTag.textContent = '同時';
        if (cornerText) cornerText.textContent = '';
      } else if (key.physIdx === primaryIdx) {
        g.classList.add('is-target');
        roleTag.textContent = '點擊';
        if (cornerText) cornerText.textContent = '';
        if (legendMode === 'blind') {
          if (scheme === 'pinyin' && isAlphaKey) mainText.textContent = activeEnLabel;
          else if (zhuyinSym) mainText.textContent = formatZhuyinDisplay(zhuyinSym);
        }
      } else if (altIndices.has(key.physIdx) && (layerRowPref === 'both' || displayLayer > 0)) {
        g.classList.add('is-alt');
      } else if (key.physIdx === nextIdx) {
        g.classList.add('is-next');
      } else if (key.physIdx === nextHoldIdx && holdIdx === -1) {
        g.classList.add('is-next-hold');
      }

      // Optional per-key heatmap overlay based on accumulated latency & error telemetry.
      const statKey = scheme === 'pinyin'
        ? (isAlphaKey ? activeEnLabel.toLowerCase() : (bActive?.code === 'Space' ? ' ' : null))
        : zhuyinSym;
      if (showHeatmap && statKey && telemetryBySymbol[statKey]) {
        const stat = telemetryBySymbol[statKey];
        const total = stat.hits + stat.errors;
        if (total >= 2) {
          const avg = stat.samples > 0 ? stat.totalMs / stat.samples : 0;
          const errRate = stat.errors / total;
          const score = errRate * 900 + avg;
          if (score >= 900) g.classList.add('heat-3');
          else if (score >= 600) g.classList.add('heat-2');
          else if (score >= 380) g.classList.add('heat-1');
        }
      }
    }

    // Draw animated bridge curve for either a Layer chord (mo -> key) or a Combo (k1 <-> k2).
    if (gesture?.comboKeys?.length >= 2) {
      this.renderChordBridge(gesture.comboKeys[0].physIdx, gesture.comboKeys[1].physIdx, gesture, '同時按');
    } else {
      this.renderChordBridge(holdIdx, primaryIdx, gesture, null);
    }
  }

  // Render an arched SVG Bezier link anchored to keycap top rims so legends remain unobstructed.
  renderChordBridge(fromIdx, toIdx, gesture, customPillLabel = null) {
    this.overlayGroup.innerHTML = '';
    if (fromIdx < 0 || toIdx < 0 || !gesture) return;

    const fromM = this.keyMetrics.get(fromIdx);
    const toM = this.keyMetrics.get(toIdx);
    if (!fromM || !toM) return;

    const fromCenter = fromM.center;
    const toCenter = toM.center;
    const goingLeft = toCenter.x < fromCenter.x;
    const fromX = fromCenter.x + (goingLeft ? -8 : 8);
    const fromY = fromCenter.y - (fromM.capH / 2 - 2);
    const toX = toCenter.x + (goingLeft ? 10 : -10);
    const toY = toCenter.y - (toM.capH / 2 - 2);

    const useSplitCorridor = this.layout.isSplit && gesture.crossHand;
    const ctrlX = useSplitCorridor ? this.splitMidSvgX : (fromX + toX) / 2;
    const ctrlY = Math.max(8, Math.min(fromY, toY) - 64);
    const d = `M ${fromX} ${fromY} Q ${ctrlX} ${ctrlY} ${toX} ${toY}`;

    this.overlayGroup.appendChild(svgEl('path', { d, class: 'chord-arc-halo' }));
    this.overlayGroup.appendChild(svgEl('path', {
      d,
      class: 'chord-arc',
      'marker-end': 'url(#chord-arrow)',
    }));
    this.overlayGroup.appendChild(svgEl('circle', {
      cx: fromX,
      cy: fromY,
      r: 4.5,
      class: 'chord-origin-dot',
    }));

    const pillX = useSplitCorridor ? this.splitMidSvgX : (fromX + toX) / 2;
    const curveMidY = 0.25 * fromY + 0.5 * ctrlY + 0.25 * toY;
    const pillY = Math.max(18, Math.min(curveMidY, 64));
    const pillText = customPillLabel || (gesture.crossHand ? '異手切換' : '同手組合');
    const badgeW = 64;
    this.overlayGroup.appendChild(svgEl('rect', {
      x: pillX - badgeW / 2,
      y: pillY - 10,
      width: badgeW,
      height: 19,
      rx: 9.5,
      class: 'chord-pill-bg',
    }));
    this.overlayGroup.appendChild(svgEl('text', {
      x: pillX,
      y: pillY + 3,
      'text-anchor': 'middle',
      class: 'chord-pill-text',
    }, pillText));
  }

  // Trigger brief tactile key depression or crimson error flash on the matching physical key.
  flashCode(domCode, type = 'press', layerRowPref = 'home') {
    const resolved = findPhysicalKeyForCode(this.layout, domCode, layerRowPref, 0);
    if (!resolved) return;

    const g = this.keyGroups.get(resolved.key.physIdx);
    if (!g) return;

    const cls = type === 'error' ? 'is-error-flash' : 'is-pressed';
    g.classList.remove(cls);
    void g.getBoundingClientRect();
    g.classList.add(cls);
    window.setTimeout(() => g.classList.remove(cls), type === 'error' ? 360 : 140);
  }

  // Highlight sustained live-pressed keys and any inferred mo/lt hold triggers in overlay mode.
  setLivePressed(pressedCodes, { layerRowPref = 'home', preferredLayer = 0 } = {}) {
    const activePhys = new Set();
    const inferredHolds = new Set();
    let latestResolved = null;

    for (const domCode of pressedCodes) {
      const resolved = findPhysicalKeyForCode(
        this.layout,
        domCode,
        layerRowPref,
        preferredLayer
      );
      if (!resolved) continue;
      activePhys.add(resolved.key.physIdx);
      for (const hk of resolved.holdKeys) {
        inferredHolds.add(hk.physIdx);
      }
      latestResolved = resolved;
    }

    for (const [physIdx, g] of this.keyGroups.entries()) {
      g.classList.toggle('is-live-pressed', activePhys.has(physIdx));
      g.classList.toggle('is-live-hold', inferredHolds.has(physIdx) && !activePhys.has(physIdx));
    }

    return latestResolved;
  }
}

/**
 * Synchronized 10-finger ergonomic hand silhouette right beneath the keyboard.
 */
export class FingerGuideView {
  constructor(container) {
    this.container = container;
    this.fingerNodes = new Map();
    this.render();
  }

  render() {
    this.container.innerHTML = '';
    const fingers = [
      { id: 'L_PINKY',  label: '小', x: 76,  y: 22, h: 48, hand: 'L' },
      { id: 'L_RING',   label: '無', x: 118, y: 12, h: 58, hand: 'L' },
      { id: 'L_MIDDLE', label: '中', x: 160, y: 6,  h: 64, hand: 'L' },
      { id: 'L_INDEX',  label: '食', x: 202, y: 12, h: 58, hand: 'L' },
      { id: 'L_THUMB',  label: '拇', x: 256, y: 34, h: 46, hand: 'L', rot: 22 },
      { id: 'R_THUMB',  label: '拇', x: 464, y: 34, h: 46, hand: 'R', rot: -22 },
      { id: 'R_INDEX',  label: '食', x: 518, y: 12, h: 58, hand: 'R' },
      { id: 'R_MIDDLE', label: '中', x: 560, y: 6,  h: 64, hand: 'R' },
      { id: 'R_RING',   label: '無', x: 602, y: 12, h: 58, hand: 'R' },
      { id: 'R_PINKY',  label: '小', x: 644, y: 22, h: 48, hand: 'R' },
    ];

    const svg = svgEl('svg', {
      viewBox: '0 0 740 94',
      class: 'hand-svg',
      role: 'img',
      'aria-label': '雙手十指指法提示圖',
    });

    svg.appendChild(svgEl('rect', { x: 66, y: 68, width: 176, height: 20, rx: 10, class: 'hand-palm' }));
    svg.appendChild(svgEl('rect', { x: 498, y: 68, width: 176, height: 20, rx: 10, class: 'hand-palm' }));

    for (const f of fingers) {
      const attrs = { class: 'finger-pill', 'data-finger': f.id };
      if (f.rot) {
        attrs.transform = `rotate(${f.rot} ${f.x + 14} ${f.y + f.h})`;
      }
      const g = svgEl('g', attrs);
      g.appendChild(svgEl('rect', {
        x: f.x,
        y: f.y,
        width: 28,
        height: f.h,
        rx: 14,
        class: 'finger-body',
      }));
      g.appendChild(svgEl('text', {
        x: f.x + 14,
        y: f.y + f.h - 9,
        'text-anchor': 'middle',
        class: 'finger-label',
      }, f.label));
      g.appendChild(svgEl('text', {
        x: f.x + 14,
        y: f.y + 15,
        'text-anchor': 'middle',
        class: 'finger-role',
      }));

      svg.appendChild(g);
      this.fingerNodes.set(f.id, g);
    }

    this.container.appendChild(svg);
  }

  // Highlight active HOLD finger (vermilion) and TAP/COMBO finger(s) (deep teal).
  update(gesture) {
    const holdFinger = gesture?.holdKey?.finger || null;
    const tapFingers = new Set();
    if (gesture?.comboKeys?.length) {
      gesture.comboKeys.forEach((k) => tapFingers.add(k.finger));
    } else if (gesture?.primaryKey?.finger) {
      tapFingers.add(gesture.primaryKey.finger);
    }

    for (const [id, g] of this.fingerNodes.entries()) {
      g.classList.remove('is-hold', 'is-target');
      const roleEl = g.querySelector('.finger-role');
      roleEl.textContent = '';

      if (id === holdFinger) {
        g.classList.add('is-hold');
        roleEl.textContent = '壓';
      } else if (tapFingers.has(id)) {
        g.classList.add('is-target');
        roleEl.textContent = '按';
      }
    }
  }
}
