import type {
  ImageShape,
  LaserLayer,
  MachineProfile,
  Point2D,
  PreviewSegment,
  RasterSettings
} from '../types/workspace';

export interface ProcessedRaster {
  width: number;
  height: number;
  /** Intensidade de queima do laser: 0 = sem laser (branco), 255 = potencia maxima (preto) */
  burnMap: Uint8Array;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converte RGBA (Uint8ClampedArray ou Uint8Array) em mapa de intensidade de queima (0..255)
 * aplicando brilho, contraste, gama, inversao e o modo raster selecionado (Grayscale, Threshold, Dithering).
 */
export function processRasterPixels(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  settings: RasterSettings
): ProcessedRaster {
  const total = width * height;
  const work = new Float32Array(total);
  const contrastFactor = (259 * (settings.contrast + 255)) / (255 * (259 - settings.contrast));
  const invGamma = 1 / Math.max(0.2, settings.gamma || 1);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const a = rgba[idx + 3] / 255;

    // Compor sobre fundo branco caso haja transparencia
    const lumRaw = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
    let adjusted = contrastFactor * (lumRaw - 128) + 128 + settings.brightness;
    adjusted = clamp(adjusted, 0, 255);
    adjusted = Math.pow(adjusted / 255, invGamma) * 255;
    if (settings.invert) {
      adjusted = 255 - adjusted;
    }
    // Intensidade de queima: preto (0) -> 255, branco (255) -> 0
    work[i] = 255 - clamp(adjusted, 0, 255);
  }

  const out = new Uint8Array(total);

  if (settings.mode === 'grayscale') {
    for (let i = 0; i < total; i++) {
      out[i] = clampByte(work[i]);
    }
    return { width, height, burnMap: out };
  }

  if (settings.mode === 'threshold') {
    const cutoff = 255 - clamp(settings.threshold, 0, 255);
    for (let i = 0; i < total; i++) {
      out[i] = work[i] >= cutoff ? 255 : 0;
    }
    return { width, height, burnMap: out };
  }

  // Difusao de erro (Floyd-Steinberg, Stucki, Jarvis, Atkinson)
  const diffuse = (x: number, y: number, err: number, weight: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    work[y * width + x] += err * weight;
  };

  for (let y = 0; y < height; y++) {
    const serpentine = y % 2 === 1;
    const startX = serpentine ? width - 1 : 0;
    const endX = serpentine ? -1 : width;
    const stepX = serpentine ? -1 : 1;

    for (let x = startX; x !== endX; x += stepX) {
      const idx = y * width + x;
      const oldVal = clamp(work[idx], 0, 255);
      const newVal = oldVal >= 128 ? 255 : 0;
      out[idx] = newVal;
      const err = oldVal - newVal;
      const dir = stepX;

      if (settings.mode === 'floyd-steinberg') {
        diffuse(x + dir, y, err, 7 / 16);
        diffuse(x - dir, y + 1, err, 3 / 16);
        diffuse(x, y + 1, err, 5 / 16);
        diffuse(x + dir, y + 1, err, 1 / 16);
      } else if (settings.mode === 'atkinson') {
        const w = 1 / 8;
        diffuse(x + dir, y, err, w);
        diffuse(x + 2 * dir, y, err, w);
        diffuse(x - dir, y + 1, err, w);
        diffuse(x, y + 1, err, w);
        diffuse(x + dir, y + 1, err, w);
        diffuse(x, y + 2, err, w);
      } else if (settings.mode === 'stucki') {
        diffuse(x + dir, y, err, 8 / 42);
        diffuse(x + 2 * dir, y, err, 4 / 42);
        diffuse(x - 2 * dir, y + 1, err, 2 / 42);
        diffuse(x - dir, y + 1, err, 4 / 42);
        diffuse(x, y + 1, err, 8 / 42);
        diffuse(x + dir, y + 1, err, 4 / 42);
        diffuse(x + 2 * dir, y + 1, err, 2 / 42);
        diffuse(x - 2 * dir, y + 2, err, 1 / 42);
        diffuse(x - dir, y + 2, err, 2 / 42);
        diffuse(x, y + 2, err, 4 / 42);
        diffuse(x + dir, y + 2, err, 2 / 42);
        diffuse(x + 2 * dir, y + 2, err, 1 / 42);
      } else if (settings.mode === 'jarvis') {
        diffuse(x + dir, y, err, 7 / 48);
        diffuse(x + 2 * dir, y, err, 5 / 48);
        diffuse(x - 2 * dir, y + 1, err, 3 / 48);
        diffuse(x - dir, y + 1, err, 5 / 48);
        diffuse(x, y + 1, err, 7 / 48);
        diffuse(x + dir, y + 1, err, 5 / 48);
        diffuse(x + 2 * dir, y + 1, err, 3 / 48);
        diffuse(x - 2 * dir, y + 2, err, 1 / 48);
        diffuse(x - dir, y + 2, err, 3 / 48);
        diffuse(x, y + 2, err, 5 / 48);
        diffuse(x + dir, y + 2, err, 3 / 48);
        diffuse(x + 2 * dir, y + 2, err, 1 / 48);
      }
    }
  }

  return { width, height, burnMap: out };
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2).replace(/\.00$/, '') : '0';
}

export interface RasterGcodeOutput {
  lines: string[];
  previewSegments: PreviewSegment[];
  distanceMm: number;
  durationMinutes: number;
}

/**
 * Gera G-code GRBL 1.1 (M4 dinamico) para uma imagem raster com RLE horizontal,
 * varredura bidirecional e overscan nas bordas, respeitando os soft limits da maquina.
 */
export function generateRasterGcode(
  raster: ProcessedRaster,
  shape: Pick<ImageShape, 'x' | 'y' | 'width' | 'height' | 'flipX' | 'flipY' | 'raster'>,
  layer: LaserLayer,
  profile: MachineProfile
): RasterGcodeOutput {
  const lines: string[] = [];
  const previewSegments: PreviewSegment[] = [];
  const maxS = Math.round((clamp(layer.powerPercent, 0, 100) / 100) * profile.maxSpindleS);
  const feed = Math.max(100, Math.round(layer.speedMmMin));
  const overscan = Math.max(0, shape.raster.overscanMm || 0);
  const pixelWidthMm = shape.width / Math.max(1, raster.width);
  const pixelHeightMm = shape.height / Math.max(1, raster.height);

  let distanceMm = 0;
  let durationMinutes = 0;
  let curX = 0;
  let curY = 0;

  lines.push(
    `; Imagem Raster (${shape.raster.mode}, ${raster.width}x${raster.height}px, ${shape.raster.dpi} DPI, overscan ${overscan}mm)`
  );
  lines.push('M4 S0');

  // Varrer de baixo (row = height - 1) para cima (row = 0) para casar com eixo Y positivo para cima
  for (let scanIdx = 0; scanIdx < raster.height; scanIdx++) {
    const imgRow = shape.flipY ? scanIdx : raster.height - 1 - scanIdx;
    const yMm = clamp(shape.y + (scanIdx + 0.5) * pixelHeightMm, 0, profile.workAreaHeightMm);

    // Encontrar faixa ativa (primeiro e ultimo pixel com queima > 0)
    let firstActive = -1;
    let lastActive = -1;
    for (let col = 0; col < raster.width; col++) {
      const srcCol = shape.flipX ? raster.width - 1 - col : col;
      const val = raster.burnMap[imgRow * raster.width + srcCol];
      if (val > 4) {
        if (firstActive === -1) firstActive = col;
        lastActive = col;
      }
    }
    if (firstActive === -1) continue;

    const reverse = shape.raster.bidirectional && scanIdx % 2 === 1;
    const xMinActive = shape.x + firstActive * pixelWidthMm;
    const xMaxActive = shape.x + (lastActive + 1) * pixelWidthMm;
    const xStartLead = clamp(reverse ? xMaxActive + overscan : xMinActive - overscan, 0, profile.workAreaWidthMm);
    const xEndLead = clamp(reverse ? xMinActive - overscan : xMaxActive + overscan, 0, profile.workAreaWidthMm);

    // Deslocamento rapido ate o inicio do overscan
    const travelDist = Math.hypot(xStartLead - curX, yMm - curY);
    distanceMm += travelDist;
    durationMinutes += travelDist / 4000;
    previewSegments.push({ x1: curX, y1: curY, x2: xStartLead, y2: yMm, kind: 'travel', powerRatio: 0 });
    lines.push(`G0 X${fmt(xStartLead)} Y${fmt(yMm)} S0`);
    curX = xStartLead;
    curY = yMm;

    // Rampa de entrada (overscan com laser S0)
    const entryX = clamp(reverse ? xMaxActive : xMinActive, 0, profile.workAreaWidthMm);
    if (Math.abs(entryX - curX) > 0.01) {
      const d = Math.abs(entryX - curX);
      distanceMm += d;
      durationMinutes += d / feed;
      lines.push(`G1 X${fmt(entryX)} F${feed} S0`);
      curX = entryX;
    }

    // RLE horizontal dos pixels ativos
    const step = reverse ? -1 : 1;
    let col = reverse ? lastActive : firstActive;
    const limit = reverse ? firstActive - 1 : lastActive + 1;

    while (col !== limit) {
      const srcCol = shape.flipX ? raster.width - 1 - col : col;
      // Quantiza em 32 niveis para grayscale para manter G-code enxuto
      const rawVal = raster.burnMap[imgRow * raster.width + srcCol];
      const qVal = shape.raster.mode === 'grayscale' ? Math.round(rawVal / 8) * 8 : rawVal >= 128 ? 255 : 0;

      let runEnd = col + step;
      while (runEnd !== limit) {
        const nextSrc = shape.flipX ? raster.width - 1 - runEnd : runEnd;
        const nextRaw = raster.burnMap[imgRow * raster.width + nextSrc];
        const nextQ = shape.raster.mode === 'grayscale' ? Math.round(nextRaw / 8) * 8 : nextRaw >= 128 ? 255 : 0;
        if (nextQ !== qVal) break;
        runEnd += step;
      }

      const targetX = clamp(
        reverse ? shape.x + (runEnd + 1) * pixelWidthMm : shape.x + runEnd * pixelWidthMm,
        0,
        profile.workAreaWidthMm
      );
      const sVal = Math.round((clamp(qVal, 0, 255) / 255) * maxS);
      const segDist = Math.abs(targetX - curX);
      distanceMm += segDist;
      durationMinutes += segDist / feed;

      if (sVal > 0) {
        previewSegments.push({
          x1: curX,
          y1: yMm,
          x2: targetX,
          y2: yMm,
          kind: 'cut',
          powerRatio: sVal / Math.max(1, profile.maxSpindleS)
        });
      }
      lines.push(`G1 X${fmt(targetX)} F${feed} S${sVal}`);
      curX = targetX;
      col = runEnd;
    }

    // Rampa de saida (overscan com laser S0)
    if (Math.abs(xEndLead - curX) > 0.01) {
      const d = Math.abs(xEndLead - curX);
      distanceMm += d;
      durationMinutes += d / feed;
      lines.push(`G1 X${fmt(xEndLead)} F${feed} S0`);
      curX = xEndLead;
    }
  }

  lines.push('M5');
  return { lines, previewSegments, distanceMm, durationMinutes };
}

/**
 * Simplificacao Douglas-Peucker para reduzir vertices redundantes em contornos vetorizados.
 */
function simplifyPolyline(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const denom = Math.hypot(dx, dy);

  let maxDist = 0;
  let index = 0;

  if (denom < 1e-6) {
    // Polilinha fechada: divide no ponto mais distante de first
    for (let i = 1; i < points.length - 1; i++) {
      const dist = Math.hypot(points[i].x - first.x, points[i].y - first.y);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      const dist = Math.abs(dy * p.x - dx * p.y + last.x * first.y - last.y * first.x) / denom;
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
  }

  if (maxDist > epsilon && index > 0) {
    const left = simplifyPolyline(points.slice(0, index + 1), epsilon);
    const right = simplifyPolyline(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Trace Image (Vetorizar imagem): extrai contornos de uma mascara binaria usando Marching Squares,
 * encadeia os segmentos em polilinhas fechadas/abertas e simplifica com Douglas-Peucker.
 */
export function traceBurnMapToPolylines(
  burnMap: Uint8Array,
  width: number,
  height: number,
  targetWidthMm: number,
  targetHeightMm: number,
  threshold = 128
): Point2D[][] {
  const isOn = (x: number, y: number) =>
    x >= 0 && x < width && y >= 0 && y < height && burnMap[y * width + x] >= threshold;

  type Seg = [Point2D, Point2D];
  const segments: Seg[] = [];

  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const tl = isOn(x, y) ? 8 : 0;
      const tr = isOn(x + 1, y) ? 4 : 0;
      const br = isOn(x + 1, y + 1) ? 2 : 0;
      const bl = isOn(x, y + 1) ? 1 : 0;
      const state = tl | tr | br | bl;
      if (state === 0 || state === 15) continue;

      const top: Point2D = { x: x + 0.5, y };
      const right: Point2D = { x: x + 1, y: y + 0.5 };
      const bottom: Point2D = { x: x + 0.5, y: y + 1 };
      const left: Point2D = { x, y: y + 0.5 };

      switch (state) {
        case 1: case 14: segments.push([left, bottom]); break;
        case 2: case 13: segments.push([bottom, right]); break;
        case 3: case 12: segments.push([left, right]); break;
        case 4: case 11: segments.push([top, right]); break;
        case 5: segments.push([left, top], [bottom, right]); break;
        case 6: case 9: segments.push([top, bottom]); break;
        case 7: case 8: segments.push([left, top]); break;
        case 10: segments.push([top, right], [left, bottom]); break;
      }
    }
  }

  // Encadear segmentos adjacentes por chave de coordenada
  const keyOf = (p: Point2D) => `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
  const adj = new Map<string, number[]>();
  segments.forEach((seg, idx) => {
    const k0 = keyOf(seg[0]);
    const k1 = keyOf(seg[1]);
    if (!adj.has(k0)) adj.set(k0, []);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k0)!.push(idx);
    adj.get(k1)!.push(idx);
  });

  const used = new Uint8Array(segments.length);
  const rawPolylines: Point2D[][] = [];

  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: Point2D[] = [segments[i][0], segments[i][1]];

    const extend = (atEnd: boolean) => {
      while (true) {
        const tip = atEnd ? chain[chain.length - 1] : chain[0];
        const candidates = adj.get(keyOf(tip)) || [];
        let found = -1;
        let nextPt: Point2D | null = null;
        for (const c of candidates) {
          if (used[c]) continue;
          const [a, b] = segments[c];
          if (keyOf(a) === keyOf(tip)) {
            found = c;
            nextPt = b;
            break;
          } else if (keyOf(b) === keyOf(tip)) {
            found = c;
            nextPt = a;
            break;
          }
        }
        if (found === -1 || !nextPt) break;
        used[found] = 1;
        if (atEnd) chain.push(nextPt);
        else chain.unshift(nextPt);
      }
    };

    extend(true);
    extend(false);

    if (chain.length >= 3) {
      rawPolylines.push(chain);
    }
  }

  const sx = targetWidthMm / Math.max(1, width);
  const sy = targetHeightMm / Math.max(1, height);

  return rawPolylines
    .map((poly) =>
      poly.map((p) => ({
        x: +(p.x * sx).toFixed(2),
        y: +((height - p.y) * sy).toFixed(2)
      }))
    )
    .map((poly) => simplifyPolyline(poly, 0.35))
    .filter((poly) => poly.length >= 2);
}

/**
 * Carrega uma dataUrl de imagem em um canvas offscreen (browser/Electron/Android WebView)
 * retornando os pixels RGBA na resolucao desejada e uma dataUrl de preview ja processada.
 */
export async function sampleImageDataUrl(
  dataUrl: string,
  targetWidthPx: number,
  targetHeightPx: number
): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.max(1, Math.round(targetWidthPx));
      const h = Math.max(1, Math.round(targetHeightPx));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Contexto 2D indisponível para processamento raster.'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      resolve({ rgba: imgData.data, width: w, height: h });
    };
    img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
    img.src = dataUrl;
  });
}

export function renderBurnMapToDataUrl(raster: ProcessedRaster): string {
  const canvas = document.createElement('canvas');
  canvas.width = raster.width;
  canvas.height = raster.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(raster.width, raster.height);
  for (let i = 0; i < raster.burnMap.length; i++) {
    const shade = 255 - raster.burnMap[i];
    const idx = i * 4;
    imgData.data[idx] = shade;
    imgData.data[idx + 1] = shade;
    imgData.data[idx + 2] = shade;
    imgData.data[idx + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}