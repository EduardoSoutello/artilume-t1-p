import type { MachineProfile, PathShape, Point2D } from '../types/workspace';

function sampleCubicBezier(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, steps = 12): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y
    });
  }
  return pts;
}

function sampleQuadBezier(p0: Point2D, p1: Point2D, p2: Point2D, steps = 10): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
    });
  }
  return pts;
}

function parseSvgPathData(d: string): Point2D[][] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const polylines: Point2D[][] = [];
  let current: Point2D[] = [];
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let i = 0;
  let cmd = '';

  const nextNum = () => Number.parseFloat(tokens[i++] || '0') || 0;
  const hasMoreNums = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }

    if (cmd === 'M' || cmd === 'm') {
      if (current.length >= 2) polylines.push(current);
      const x = nextNum();
      const y = nextNum();
      cx = cmd === 'm' ? cx + x : x;
      cy = cmd === 'm' ? cy + y : y;
      startX = cx;
      startY = cy;
      current = [{ x: cx, y: cy }];
      // Pares subsequentes apos M/m viram L/l
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      while (hasMoreNums()) {
        const x = nextNum();
        const y = nextNum();
        cx = cmd === 'l' ? cx + x : x;
        cy = cmd === 'l' ? cy + y : y;
        current.push({ x: cx, y: cy });
      }
    } else if (cmd === 'H' || cmd === 'h') {
      while (hasMoreNums()) {
        const x = nextNum();
        cx = cmd === 'h' ? cx + x : x;
        current.push({ x: cx, y: cy });
      }
    } else if (cmd === 'V' || cmd === 'v') {
      while (hasMoreNums()) {
        const y = nextNum();
        cy = cmd === 'v' ? cy + y : y;
        current.push({ x: cx, y: cy });
      }
    } else if (cmd === 'C' || cmd === 'c') {
      while (hasMoreNums()) {
        const x1 = nextNum(), y1 = nextNum();
        const x2 = nextNum(), y2 = nextNum();
        const x = nextNum(), y = nextNum();
        const p0 = { x: cx, y: cy };
        const p1 = { x: cmd === 'c' ? cx + x1 : x1, y: cmd === 'c' ? cy + y1 : y1 };
        const p2 = { x: cmd === 'c' ? cx + x2 : x2, y: cmd === 'c' ? cy + y2 : y2 };
        const p3 = { x: cmd === 'c' ? cx + x : x, y: cmd === 'c' ? cy + y : y };
        current.push(...sampleCubicBezier(p0, p1, p2, p3));
        cx = p3.x;
        cy = p3.y;
      }
    } else if (cmd === 'Q' || cmd === 'q') {
      while (hasMoreNums()) {
        const x1 = nextNum(), y1 = nextNum();
        const x = nextNum(), y = nextNum();
        const p0 = { x: cx, y: cy };
        const p1 = { x: cmd === 'q' ? cx + x1 : x1, y: cmd === 'q' ? cy + y1 : y1 };
        const p2 = { x: cmd === 'q' ? cx + x : x, y: cmd === 'q' ? cy + y : y };
        current.push(...sampleQuadBezier(p0, p1, p2));
        cx = p2.x;
        cy = p2.y;
      }
    } else if (cmd === 'Z' || cmd === 'z') {
      if (current.length > 0) {
        current.push({ x: startX, y: startY });
        cx = startX;
        cy = startY;
      }
      if (current.length >= 2) polylines.push(current);
      current = [];
      cmd = '';
    } else {
      // Pula parametros de comandos nao suportados (ex.: A/S/T) com seguranca
      if (hasMoreNums()) i++;
    }
  }

  if (current.length >= 2) polylines.push(current);
  return polylines;
}

function getAttr(tag: string, name: string): string | null {
  const re = new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i');
  const m = tag.match(re);
  return m ? m[1] : null;
}

function normalizePolylinesToShape(
  rawPolylines: Point2D[][],
  invertY: boolean,
  label: string,
  layerId: string,
  profile: MachineProfile
): PathShape | null {
  const valid = rawPolylines.filter((p) => p.length >= 2);
  if (valid.length === 0) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of valid) {
    for (const pt of poly) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
  }

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);

  // Encaixa proporcionalmente na mesa (com margem de 10mm) caso ultrapasse 150x200mm
  const maxFitW = profile.workAreaWidthMm - 20;
  const maxFitH = profile.workAreaHeightMm - 20;
  const scale = rawW > maxFitW || rawH > maxFitH ? Math.min(maxFitW / rawW, maxFitH / rawH) : 1;

  const width = +(rawW * scale).toFixed(2);
  const height = +(rawH * scale).toFixed(2);

  const polylines = valid.map((poly) =>
    poly.map((pt) => ({
      x: +((pt.x - minX) * scale).toFixed(2),
      y: +(invertY ? (maxY - pt.y) * scale : (pt.y - minY) * scale).toFixed(2)
    }))
  );

  return {
    id: `path-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: 'path',
    layerId,
    x: +Math.max(10, (profile.workAreaWidthMm - width) / 2).toFixed(2),
    y: +Math.max(10, (profile.workAreaHeightMm - height) / 2).toFixed(2),
    width,
    height,
    lockAspect: true,
    label,
    polylines
  };
}

/**
 * Importa arquivo SVG (paths, rect, circle, ellipse, line, polyline, polygon) para um PathShape escalado na mesa.
 */
export function parseSvgToPathShape(
  svgText: string,
  fileName: string,
  layerId: string,
  profile: MachineProfile
): PathShape | null {
  const polylines: Point2D[][] = [];

  const pathTags = svgText.match(/<path\b[^>]*>/gi) || [];
  for (const tag of pathTags) {
    const d = getAttr(tag, 'd');
    if (d) polylines.push(...parseSvgPathData(d));
  }

  const rectTags = svgText.match(/<rect\b[^>]*>/gi) || [];
  for (const tag of rectTags) {
    const x = Number.parseFloat(getAttr(tag, 'x') || '0') || 0;
    const y = Number.parseFloat(getAttr(tag, 'y') || '0') || 0;
    const w = Number.parseFloat(getAttr(tag, 'width') || '0') || 0;
    const h = Number.parseFloat(getAttr(tag, 'height') || '0') || 0;
    if (w > 0 && h > 0) {
      polylines.push([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
        { x, y }
      ]);
    }
  }

  const circleTags = svgText.match(/<circle\b[^>]*>/gi) || [];
  for (const tag of circleTags) {
    const cx = Number.parseFloat(getAttr(tag, 'cx') || '0') || 0;
    const cy = Number.parseFloat(getAttr(tag, 'cy') || '0') || 0;
    const r = Number.parseFloat(getAttr(tag, 'r') || '0') || 0;
    if (r > 0) {
      const pts: Point2D[] = [];
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      polylines.push(pts);
    }
  }

  const ellipseTags = svgText.match(/<ellipse\b[^>]*>/gi) || [];
  for (const tag of ellipseTags) {
    const cx = Number.parseFloat(getAttr(tag, 'cx') || '0') || 0;
    const cy = Number.parseFloat(getAttr(tag, 'cy') || '0') || 0;
    const rx = Number.parseFloat(getAttr(tag, 'rx') || '0') || 0;
    const ry = Number.parseFloat(getAttr(tag, 'ry') || '0') || 0;
    if (rx > 0 && ry > 0) {
      const pts: Point2D[] = [];
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
      }
      polylines.push(pts);
    }
  }

  const lineTags = svgText.match(/<line\b[^>]*>/gi) || [];
  for (const tag of lineTags) {
    const x1 = Number.parseFloat(getAttr(tag, 'x1') || '0') || 0;
    const y1 = Number.parseFloat(getAttr(tag, 'y1') || '0') || 0;
    const x2 = Number.parseFloat(getAttr(tag, 'x2') || '0') || 0;
    const y2 = Number.parseFloat(getAttr(tag, 'y2') || '0') || 0;
    polylines.push([{ x: x1, y: y1 }, { x: x2, y: y2 }]);
  }

  const polyTags = svgText.match(/<(polyline|polygon)\b[^>]*>/gi) || [];
  for (const tag of polyTags) {
    const rawPts = getAttr(tag, 'points');
    if (!rawPts) continue;
    const nums = rawPts.match(/[-+]?(?:\d*\.\d+|\d+)/g)?.map(Number) || [];
    const pts: Point2D[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push({ x: nums[i], y: nums[i + 1] });
    }
    if (pts.length >= 2) {
      if (tag.toLowerCase().startsWith('<polygon')) pts.push(pts[0]);
      polylines.push(pts);
    }
  }

  return normalizePolylinesToShape(polylines, true, fileName, layerId, profile);
}

/**
 * Importa arquivo DXF ASCII (secao ENTITIES: LINE, LWPOLYLINE, CIRCLE, ARC) para um PathShape em mm.
 */
export function parseDxfToPathShape(
  dxfText: string,
  fileName: string,
  layerId: string,
  profile: MachineProfile
): PathShape | null {
  const lines = dxfText.split(/\r?\n/).map((l) => l.trim());
  const polylines: Point2D[][] = [];

  let inEntities = false;
  let i = 0;

  while (i + 1 < lines.length) {
    const code = lines[i];
    const value = lines[i + 1];
    i += 2;

    if (code === '2' && value === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (inEntities && code === '0' && value === 'ENDSEC') {
      break;
    }
    if (!inEntities || code !== '0') continue;

    const entityType = value.toUpperCase();
    const props: Array<[number, string]> = [];

    while (i + 1 < lines.length && lines[i] !== '0') {
      props.push([Number.parseInt(lines[i], 10), lines[i + 1]]);
      i += 2;
    }

    const getNum = (group: number, fallback = 0) => {
      const found = props.find(([g]) => g === group);
      return found ? Number.parseFloat(found[1]) || fallback : fallback;
    };

    if (entityType === 'LINE') {
      polylines.push([
        { x: getNum(10), y: getNum(20) },
        { x: getNum(11), y: getNum(21) }
      ]);
    } else if (entityType === 'CIRCLE') {
      const cx = getNum(10);
      const cy = getNum(20);
      const r = getNum(40);
      if (r > 0) {
        const pts: Point2D[] = [];
        for (let s = 0; s <= 36; s++) {
          const a = (s / 36) * Math.PI * 2;
          pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        }
        polylines.push(pts);
      }
    } else if (entityType === 'ARC') {
      const cx = getNum(10);
      const cy = getNum(20);
      const r = getNum(40);
      let startDeg = getNum(50);
      let endDeg = getNum(51);
      if (endDeg <= startDeg) endDeg += 360;
      if (r > 0) {
        const steps = Math.max(8, Math.round(((endDeg - startDeg) / 360) * 36));
        const pts: Point2D[] = [];
        for (let s = 0; s <= steps; s++) {
          const deg = startDeg + ((endDeg - startDeg) * s) / steps;
          const rad = (deg * Math.PI) / 180;
          pts.push({ x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r });
        }
        polylines.push(pts);
      }
    } else if (entityType === 'LWPOLYLINE') {
      const pts: Point2D[] = [];
      let pendingX: number | null = null;
      let isClosed = false;
      for (const [g, val] of props) {
        if (g === 70 && (Number.parseInt(val, 10) & 1) === 1) {
          isClosed = true;
        } else if (g === 10) {
          pendingX = Number.parseFloat(val) || 0;
        } else if (g === 20 && pendingX !== null) {
          pts.push({ x: pendingX, y: Number.parseFloat(val) || 0 });
          pendingX = null;
        }
      }
      if (pts.length >= 2) {
        if (isClosed) pts.push(pts[0]);
        polylines.push(pts);
      }
    }
  }

  return normalizePolylinesToShape(polylines, false, fileName, layerId, profile);
}