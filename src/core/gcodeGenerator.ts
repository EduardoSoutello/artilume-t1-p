import type { BoundingBox, LaserLayer, MachineProfile, WorkspaceShape } from '../types/workspace';

export interface GcodeGenerationResult {
  gcode: string;
  lines: string[];
  bounds: BoundingBox | null;
  estimatedDistanceMm: number;
  estimatedDurationSeconds: number;
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2).replace(/\.00$/, '') : '0';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computeBounds(shapes: WorkspaceShape[]): BoundingBox | null {
  if (shapes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of shapes) {
    const x1 = Math.min(s.x, s.x + s.width);
    const x2 = Math.max(s.x, s.x + s.width);
    const y1 = Math.min(s.y, s.y + s.height);
    const y2 = Math.max(s.y, s.y + s.height);
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x2);
    maxY = Math.max(maxY, y2);
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY)
  };
}

export function generateFrameGcode(
  shapes: WorkspaceShape[],
  profile: MachineProfile,
  laserOn = false
): string[] {
  const bounds = computeBounds(shapes);
  if (!bounds) return [];

  const sVal = laserOn
    ? Math.round((clamp(profile.framePowerPercent, 0, 5) / 100) * profile.maxSpindleS)
    : 0;
  const fVal = Math.max(200, Math.round(profile.frameSpeedMmMin));

  const lines: string[] = [
    '; Artilume T1-P — Moldura / Frame',
    'G21 ; milimetros',
    'G90 ; coordenadas absolutas',
    'M5 ; garantir laser desligado',
    `G0 X${fmt(bounds.minX)} Y${fmt(bounds.minY)}`
  ];

  if (laserOn && sVal > 0) {
    lines.push(`M3 S${sVal} ; laser guia baixa potencia`);
  }

  lines.push(
    `G1 X${fmt(bounds.maxX)} Y${fmt(bounds.minY)} F${fVal}`,
    `G1 X${fmt(bounds.maxX)} Y${fmt(bounds.maxY)} F${fVal}`,
    `G1 X${fmt(bounds.minX)} Y${fmt(bounds.maxY)} F${fVal}`,
    `G1 X${fmt(bounds.minX)} Y${fmt(bounds.minY)} F${fVal}`,
    'M5 ; desligar laser'
  );

  return lines;
}

export function generateJobGcode(
  shapes: WorkspaceShape[],
  layers: LaserLayer[],
  profile: MachineProfile
): GcodeGenerationResult {
  const layerMap = new Map(layers.map((l) => [l.id, l]));
  const activeShapes = shapes.filter((s) => layerMap.get(s.layerId)?.enabled);
  const bounds = computeBounds(activeShapes);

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
    curX = cx;
    curY = cy;
    lines.push(`G0 X${fmt(cx)} Y${fmt(cy)}`);
  };

  const moveCut = (x: number, y: number, feed: number) => {
    const cx = clamp(x, 0, profile.workAreaWidthMm);
    const cy = clamp(y, 0, profile.workAreaHeightMm);
    const dist = Math.hypot(cx - curX, cy - curY);
    totalDistanceMm += dist;
    totalMinutes += dist / Math.max(50, feed);
    curX = cx;
    curY = cy;
    lines.push(`G1 X${fmt(cx)} Y${fmt(cy)} F${Math.round(feed)}`);
  };

  for (const layer of layers) {
    if (!layer.enabled) continue;
    const layerShapes = activeShapes.filter((s) => s.layerId === layer.id);
    if (layerShapes.length === 0) continue;

    const sValue = Math.round((clamp(layer.powerPercent, 0, 100) / 100) * profile.maxSpindleS);
    const passes = Math.max(1, Math.round(layer.passes));

    lines.push(`; --- Camada ${layer.code}: ${layer.name} (${layer.mode}, ${layer.powerPercent}%, ${layer.speedMmMin}mm/min, ${passes}x) ---`);

    for (let pass = 1; pass <= passes; pass++) {
      lines.push(`; Passe ${pass}/${passes}`);
      for (const shape of layerShapes) {
        if (shape.type === 'rect' || shape.type === 'text') {
          const x1 = shape.x;
          const y1 = shape.y;
          const x2 = shape.x + shape.width;
          const y2 = shape.y + shape.height;

          if (layer.mode === 'fill') {
            const stepMm = 0.4;
            let flip = false;
            for (let y = y1; y <= y2; y += stepMm) {
              moveRapid(flip ? x2 : x1, y);
              lines.push(`M4 S${sValue}`);
              moveCut(flip ? x1 : x2, y, layer.speedMmMin);
              lines.push('M5');
              flip = !flip;
            }
          } else {
            moveRapid(x1, y1);
            lines.push(`M4 S${sValue}`);
            moveCut(x2, y1, layer.speedMmMin);
            moveCut(x2, y2, layer.speedMmMin);
            moveCut(x1, y2, layer.speedMmMin);
            moveCut(x1, y1, layer.speedMmMin);
            lines.push('M5');
          }
        } else if (shape.type === 'line') {
          moveRapid(shape.x, shape.y);
          lines.push(`M4 S${sValue}`);
          moveCut(shape.x + shape.width, shape.y + shape.height, layer.speedMmMin);
          lines.push('M5');
        } else if (shape.type === 'ellipse') {
          const cx = shape.x + shape.width / 2;
          const cy = shape.y + shape.height / 2;
          const rx = Math.abs(shape.width) / 2;
          const ry = Math.abs(shape.height) / 2;
          const segments = 36;

          moveRapid(cx + rx, cy);
          lines.push(`M4 S${sValue}`);
          for (let i = 1; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            moveCut(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry, layer.speedMmMin);
          }
          lines.push('M5');
        }
      }
    }
  }

  lines.push('M5 ; Desligar laser', 'G0 X0 Y0 ; Retornar origem', '; Fim do trabalho');

  return {
    gcode: lines.join('\n'),
    lines,
    bounds,
    estimatedDistanceMm: Math.round(totalDistanceMm * 10) / 10,
    estimatedDurationSeconds: Math.max(1, Math.round(totalMinutes * 60))
  };
}
