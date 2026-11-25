import type {
  BoundingBox,
  LaserLayer,
  MachineProfile,
  Point2D,
  PreviewSegment,
  WorkspaceShape
} from '../types/workspace';
import { generateRasterGcode, type ProcessedRaster } from './rasterEngine';

export interface GcodeGenerationResult {
  gcode: string;
  lines: string[];
  bounds: BoundingBox | null;
  previewSegments: PreviewSegment[];
  estimatedDistanceMm: number;
  estimatedDurationSeconds: number;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2).replace(/\.00$/, '') : '0';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function transformLocalPoint(
  pt: Point2D,
  shape: Pick<WorkspaceShape, 'x' | 'y' | 'width' | 'height' | 'rotation' | 'flipX' | 'flipY'>
): Point2D {
  let lx = shape.flipX ? shape.width - pt.x : pt.x;
  let ly = shape.flipY ? shape.height - pt.y : pt.y;
  const rotDeg = shape.rotation || 0;
  if (rotDeg !== 0) {
    const rad = (rotDeg * Math.PI) / 180;
    const cx = shape.width / 2;
    const cy = shape.height / 2;
    const dx = lx - cx;
    const dy = ly - cy;
    lx = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
    ly = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
  }
  return { x: shape.x + lx, y: shape.y + ly };
}

export function computeBounds(shapes: WorkspaceShape[]): BoundingBox | null {
  if (shapes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of shapes) {
    const corners: Point2D[] = [
      { x: 0, y: 0 },
      { x: s.width, y: 0 },
      { x: s.width, y: s.height },
      { x: 0, y: s.height }
    ];
    for (const c of corners) {
      const p = transformLocalPoint(c, s);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }

  return {
    minX: +minX.toFixed(2),
    minY: +minY.toFixed(2),
    maxX: +maxX.toFixed(2),
    maxY: +maxY.toFixed(2),
    width: +Math.max(0, maxX - minX).toFixed(2),
    height: +Math.max(0, maxY - minY).toFixed(2)
  };
}

export function generateFrameGcode(
  shapes: WorkspaceShape[],
  profile: MachineProfile,
  laserOn = false
): string[] {
  const bounds = computeBounds(shapes);
  if (!bounds) return [];

  const minX = clamp(bounds.minX, 0, profile.workAreaWidthMm);
  const minY = clamp(bounds.minY, 0, profile.workAreaHeightMm);
  const maxX = clamp(bounds.maxX, 0, profile.workAreaWidthMm);
  const maxY = clamp(bounds.maxY, 0, profile.workAreaHeightMm);

  const sVal = laserOn
    ? Math.round((clamp(profile.framePowerPercent, 0, 5) / 100) * profile.maxSpindleS)
    : 0;
  const fVal = Math.max(200, Math.round(profile.frameSpeedMmMin));

  const lines: string[] = [
    '; Artilume T1-P — Moldura / Frame',
    'G21 ; milimetros',
    'G90 ; coordenadas absolutas',
    'M5 ; garantir laser desligado',
    `G0 X${fmt(minX)} Y${fmt(minY)}`
  ];

  if (laserOn && sVal > 0) {
    lines.push(`M3 S${sVal} ; laser guia baixa potencia`);
  }

  lines.push(
    `G1 X${fmt(maxX)} Y${fmt(minY)} F${fVal}`,
    `G1 X${fmt(maxX)} Y${fmt(maxY)} F${fVal}`,
    `G1 X${fmt(minX)} Y${fmt(maxY)} F${fVal}`,
    `G1 X${fmt(minX)} Y${fmt(minY)} F${fVal}`,
    'M5 ; desligar laser'
  );

  return lines;
}

/**
 * Gera segmentos de hachura horizontal (scanline fill) para um conjunto de polilinhas fechadas.
 */
function buildScanlineFillSegments(polylines: Point2D[][], stepMm = 0.35): Array<[Point2D, Point2D]> {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of polylines) {
    for (const p of poly) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minY) || maxY <= minY) return [];

  const result: Array<[Point2D, Point2D]> = [];
  let flip = false;

  for (let y = minY + stepMm / 2; y <= maxY; y += stepMm) {
    const xs: number[] = [];
    for (const poly of polylines) {
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i];
        const b = poly[i + 1];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
          const t = (y - a.y) / (b.y - a.y);
          xs.push(a.x + t * (b.x - a.x));
        }
      }
    }
    xs.sort((a, b) => a - b);
    const rowSegs: Array<[Point2D, Point2D]> = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      rowSegs.push([
        { x: xs[i], y },
        { x: xs[i + 1], y }
      ]);
    }
    if (flip) {
      rowSegs.reverse();
      for (const seg of rowSegs) {
        result.push([seg[1], seg[0]]);
      }
    } else {
      result.push(...rowSegs);
    }
    flip = !flip;
  }

  return result;
}

export function generateJobGcode(
  shapes: WorkspaceShape[],
  layers: LaserLayer[],
  profile: MachineProfile,
  rasterMap?: Map<string, ProcessedRaster>
): GcodeGenerationResult {
  const layerMap = new Map(layers.map((l) => [l.id, l]));
  const activeShapes = shapes.filter((s) => layerMap.get(s.layerId)?.enabled);
  const bounds = computeBounds(activeShapes);
  const previewSegments: PreviewSegment[] = [];

  const lines: string[] = [
    `; Gerado por Artilume T1-P Studio`,
    `; Maquina: ${profile.name} (${profile.workAreaWidthMm}x${profile.workAreaHeightMm}mm)`,
    'G21 ; Unidades em milimetros',
    'G90 ; Posicionamento absoluto',
    'M5 ; Desligar laser antes de iniciar',
    'G0 X0 Y0'
  ];

  let totalDistanceMm = 0;
  let totalMinutes = 0;
  let curX = 0;
  let curY = 0;

  const moveRapid = (x: number, y: number) => {
    const cx = clamp(x, 0, profile.workAreaWidthMm);
    const cy = clamp(y, 0, profile.workAreaHeightMm);
    const dist = Math.hypot(cx - curX, cy - curY);
    totalDistanceMm += dist;
    totalMinutes += dist / 4000;
    if (dist > 0.01) {
      previewSegments.push({ x1: curX, y1: curY, x2: cx, y2: cy, kind: 'travel', powerRatio: 0 });
    }
    curX = cx;
    curY = cy;
    lines.push(`G0 X${fmt(cx)} Y${fmt(cy)}`);
  };

  const moveCut = (x: number, y: number, feed: number, powerRatio: number) => {
    const cx = clamp(x, 0, profile.workAreaWidthMm);
    const cy = clamp(y, 0, profile.workAreaHeightMm);
    const dist = Math.hypot(cx - curX, cy - curY);
    totalDistanceMm += dist;
    totalMinutes += dist / Math.max(50, feed);
    if (dist > 0.01) {
      previewSegments.push({ x1: curX, y1: curY, x2: cx, y2: cy, kind: 'cut', powerRatio });
    }
    curX = cx;
    curY = cy;
    lines.push(`G1 X${fmt(cx)} Y${fmt(cy)} F${Math.round(feed)}`);
  };

  const emitPolyline = (pts: Point2D[], sValue: number, feed: number, powerRatio: number) => {
    if (pts.length < 2) return;
    moveRapid(pts[0].x, pts[0].y);
    lines.push(`M4 S${sValue}`);
    for (let i = 1; i < pts.length; i++) {
      moveCut(pts[i].x, pts[i].y, feed, powerRatio);
    }
    lines.push('M5');
  };

  for (const layer of layers) {
    if (!layer.enabled) continue;
    const layerShapes = activeShapes.filter((s) => s.layerId === layer.id);
    if (layerShapes.length === 0) continue;

    const powerRatio = clamp(layer.powerPercent, 0, 100) / 100;
    const sValue = Math.round(powerRatio * profile.maxSpindleS);
    const passes = Math.max(1, Math.round(layer.passes));

    lines.push(
      `; --- Camada ${layer.code}: ${layer.name} (${layer.mode}, ${layer.powerPercent}%, ${layer.speedMmMin}mm/min, ${passes}x) ---`
    );

    for (let pass = 1; pass <= passes; pass++) {
      lines.push(`; Passe ${pass}/${passes}`);
      for (const shape of layerShapes) {
        if (shape.type === 'image') {
          const processed = rasterMap?.get(shape.id);
          if (!processed) {
            lines.push(`; Imagem "${shape.label || shape.id}" aguardando processamento raster`);
            continue;
          }
          const rasterOut = generateRasterGcode(processed, shape, layer, profile);
          lines.push(...rasterOut.lines);
          previewSegments.push(...rasterOut.previewSegments);
          totalDistanceMm += rasterOut.distanceMm;
          totalMinutes += rasterOut.durationMinutes;
          const lastSeg = rasterOut.previewSegments[rasterOut.previewSegments.length - 1];
          if (lastSeg) {
            curX = lastSeg.x2;
            curY = lastSeg.y2;
          }
          continue;
        }

        if (shape.type === 'rect' || shape.type === 'text') {
          const poly = [
            transformLocalPoint({ x: 0, y: 0 }, shape),
            transformLocalPoint({ x: shape.width, y: 0 }, shape),
            transformLocalPoint({ x: shape.width, y: shape.height }, shape),
            transformLocalPoint({ x: 0, y: shape.height }, shape),
            transformLocalPoint({ x: 0, y: 0 }, shape)
          ];

          if (layer.mode === 'fill') {
            const fillSegs = buildScanlineFillSegments([poly], 0.4);
            for (const [a, b] of fillSegs) {
              emitPolyline([a, b], sValue, layer.speedMmMin, powerRatio);
            }
          } else {
            emitPolyline(poly, sValue, layer.speedMmMin, powerRatio);
          }
        } else if (shape.type === 'line') {
          const a = transformLocalPoint({ x: 0, y: 0 }, shape);
          const b = transformLocalPoint({ x: shape.width, y: shape.height }, shape);
          emitPolyline([a, b], sValue, layer.speedMmMin, powerRatio);
        } else if (shape.type === 'ellipse') {
          const cx = shape.width / 2;
          const cy = shape.height / 2;
          const rx = Math.abs(shape.width) / 2;
          const ry = Math.abs(shape.height) / 2;
          const segments = 36;
          const poly: Point2D[] = [];
          for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            poly.push(
              transformLocalPoint(
                { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry },
                shape
              )
            );
          }
          if (layer.mode === 'fill') {
            const fillSegs = buildScanlineFillSegments([poly], 0.4);
            for (const [a, b] of fillSegs) {
              emitPolyline([a, b], sValue, layer.speedMmMin, powerRatio);
            }
          } else {
            emitPolyline(poly, sValue, layer.speedMmMin, powerRatio);
          }
        } else if (shape.type === 'path') {
          // Escala polilinhas caso width/height tenham sido redimensionados
          let maxPx = 0;
          let maxPy = 0;
          for (const pl of shape.polylines) {
            for (const pt of pl) {
              maxPx = Math.max(maxPx, pt.x);
              maxPy = Math.max(maxPy, pt.y);
            }
          }
          const sx = maxPx > 0 ? shape.width / maxPx : 1;
          const sy = maxPy > 0 ? shape.height / maxPy : 1;

          const worldPolys = shape.polylines.map((pl) =>
            pl.map((pt) => transformLocalPoint({ x: pt.x * sx, y: pt.y * sy }, shape))
          );

          if (layer.mode === 'fill') {
            const fillSegs = buildScanlineFillSegments(worldPolys, 0.35);
            for (const [a, b] of fillSegs) {
              emitPolyline([a, b], sValue, layer.speedMmMin, powerRatio);
            }
          } else {
            for (const wp of worldPolys) {
              emitPolyline(wp, sValue, layer.speedMmMin, powerRatio);
            }
          }
        }
      }
    }
  }

  lines.push('M5 ; Desligar laser', 'G0 X0 Y0 ; Retornar origem', '; Fim do trabalho');

  return {
    gcode: lines.join('\n'),
    lines,
    bounds,
    previewSegments,
    estimatedDistanceMm: Math.round(totalDistanceMm * 10) / 10,
    estimatedDurationSeconds: Math.max(1, Math.round(totalMinutes * 60))
  };
}