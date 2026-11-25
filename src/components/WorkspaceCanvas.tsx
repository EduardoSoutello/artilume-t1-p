import React, { useRef, useState } from 'react';
import type {
  LaserLayer,
  MachineProfile,
  PreviewSegment,
  ToolMode,
  WorkspaceShape
} from '../types/workspace';

interface WorkspaceCanvasProps {
  profile: MachineProfile;
  shapes: WorkspaceShape[];
  layers: LaserLayer[];
  selectedId: string | null;
  toolMode: ToolMode;
  laserPos: { x: number; y: number };
  showPreview: boolean;
  previewSegments: PreviewSegment[];
  onSelect: (id: string | null) => void;
  onAddShape: (shape: WorkspaceShape) => void;
  onMoveShape: (id: string, x: number, y: number) => void;
  activeLayerId: string;
}

export const WorkspaceCanvas: React.FC<WorkspaceCanvasProps> = ({
  profile,
  shapes,
  layers,
  selectedId,
  toolMode,
  laserPos,
  showPreview,
  previewSegments,
  onSelect,
  onAddShape,
  onMoveShape,
  activeLayerId
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [zoom, setZoom] = useState(1);

  const layerMap = new Map(layers.map((l) => [l.id, l]));

  const clientToMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * profile.workAreaWidthMm;
    const yFromTop = ((clientY - rect.top) / rect.height) * profile.workAreaHeightMm;
    const y = profile.workAreaHeightMm - yFromTop;
    return {
      x: Math.round(Math.max(0, Math.min(profile.workAreaWidthMm, x))),
      y: Math.round(Math.max(0, Math.min(profile.workAreaHeightMm, y)))
    };
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'select') {
      if (e.target === svgRef.current) onSelect(null);
      return;
    }

    const pt = clientToMm(e.clientX, e.clientY);
    const id = `shape-${Date.now()}`;

    if (toolMode === 'rect') {
      onAddShape({
        id,
        type: 'rect',
        layerId: activeLayerId,
        x: Math.max(0, pt.x - 20),
        y: Math.max(0, pt.y - 12),
        width: 40,
        height: 24,
        label: 'Retângulo'
      });
    } else if (toolMode === 'ellipse') {
      onAddShape({
        id,
        type: 'ellipse',
        layerId: activeLayerId,
        x: Math.max(0, pt.x - 15),
        y: Math.max(0, pt.y - 15),
        width: 30,
        height: 30,
        label: 'Círculo'
      });
    } else if (toolMode === 'line') {
      onAddShape({
        id,
        type: 'line',
        layerId: activeLayerId,
        x: pt.x,
        y: pt.y,
        width: 50,
        height: 0,
        label: 'Linha'
      });
    } else if (toolMode === 'text') {
      onAddShape({
        id,
        type: 'text',
        layerId: activeLayerId,
        x: pt.x,
        y: pt.y,
        width: 48,
        height: 14,
        text: 'ARTILUME',
        fontSizeMm: 11,
        label: 'Texto'
      });
    }
    onSelect(id);
  };

  const handlePointerDownShape = (e: React.PointerEvent, shape: WorkspaceShape) => {
    if (toolMode !== 'select') return;
    e.stopPropagation();
    onSelect(shape.id);
    const pt = clientToMm(e.clientX, e.clientY);
    setDraggingId(shape.id);
    setDragOffset({ dx: pt.x - shape.x, dy: pt.y - shape.y });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId) return;
    const pt = clientToMm(e.clientX, e.clientY);
    onMoveShape(
      draggingId,
      Math.max(0, Math.min(profile.workAreaWidthMm - 2, pt.x - dragOffset.dx)),
      Math.max(0, Math.min(profile.workAreaHeightMm - 2, pt.y - dragOffset.dy))
    );
  };

  const handlePointerUp = () => {
    setDraggingId(null);
  };

  const gridLines: React.ReactNode[] = [];
  for (let x = 0; x <= profile.workAreaWidthMm; x += 10) {
    const major = x % 50 === 0;
    gridLines.push(
      <line
        key={`gx-${x}`}
        x1={x}
        y1={0}
        x2={x}
        y2={profile.workAreaHeightMm}
        stroke={major ? '#2c3444' : '#1d222d'}
        strokeWidth={major ? 0.8 : 0.35}
      />
    );
  }
  for (let y = 0; y <= profile.workAreaHeightMm; y += 10) {
    const major = y % 50 === 0;
    gridLines.push(
      <line
        key={`gy-${y}`}
        x1={0}
        y1={y}
        x2={profile.workAreaWidthMm}
        y2={y}
        stroke={major ? '#2c3444' : '#1d222d'}
        strokeWidth={major ? 0.8 : 0.35}
      />
    );
  }

  const toSvgY = (mmY: number) => profile.workAreaHeightMm - mmY;

  const shapeTransformAttr = (shape: WorkspaceShape) => {
    const cx = shape.x + shape.width / 2;
    const cy = toSvgY(shape.y + shape.height / 2);
    const parts: string[] = [];
    if (shape.rotation) {
      parts.push(`rotate(${-shape.rotation} ${cx} ${cy})`);
    }
    if (shape.flipX || shape.flipY) {
      parts.push(`translate(${cx} ${cy}) scale(${shape.flipX ? -1 : 1} ${shape.flipY ? -1 : 1}) translate(${-cx} ${-cy})`);
    }
    return parts.join(' ') || undefined;
  };

  // Limita segmentos no SVG para manter 60fps em imagens raster densas
  const renderedPreview =
    previewSegments.length > 4000
      ? previewSegments.filter((_, idx) => idx % Math.ceil(previewSegments.length / 4000) === 0)
      : previewSegments;

  return (
    <div className="canvas-wrapper">
      <div className="canvas-hud">
        <span>Mesa: {profile.workAreaWidthMm} × {profile.workAreaHeightMm} mm</span>
        <span>
          {showPreview
            ? `Preview Ativo (${previewSegments.length} segmentos · vermelho=laser · azul=deslocamento)`
            : 'Origem: Inferior Esquerda (0, 0)'}
        </span>
        <div className="zoom-controls">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}>-</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))}>+</button>
        </div>
      </div>

      <div className="canvas-scroll">
        <svg
          ref={svgRef}
          className="laser-bed"
          viewBox={`0 0 ${profile.workAreaWidthMm} ${profile.workAreaHeightMm}`}
          style={{
            width: `${Math.round(520 * (profile.workAreaWidthMm / Math.max(profile.workAreaWidthMm, profile.workAreaHeightMm)) * zoom)}px`,
            height: `${Math.round(520 * (profile.workAreaHeightMm / Math.max(profile.workAreaWidthMm, profile.workAreaHeightMm)) * zoom)}px`
          }}
          onClick={handleCanvasClick}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <rect width={profile.workAreaWidthMm} height={profile.workAreaHeightMm} fill="#0e1117" />
          {gridLines}

          <circle cx={3} cy={profile.workAreaHeightMm - 3} r={2.2} fill="#22c55e" />
          <text x={7} y={profile.workAreaHeightMm - 1.5} fill="#94a3b8" fontSize="6">0,0</text>

          {shapes.map((shape) => {
            const layer = layerMap.get(shape.layerId);
            const stroke = layer?.color || '#38bdf8';
            const fill = layer?.mode === 'fill' ? `${stroke}33` : 'transparent';
            const isSelected = shape.id === selectedId;
            const opacity = layer?.enabled === false ? 0.25 : 1;
            const transform = shapeTransformAttr(shape);

            if (shape.type === 'rect') {
              const svgY = toSvgY(shape.y + shape.height);
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  <rect
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 1.6 : 1}
                    strokeDasharray={isSelected ? '4 2' : undefined}
                  />
                </g>
              );
            }

            if (shape.type === 'ellipse') {
              const cx = shape.x + shape.width / 2;
              const cy = toSvgY(shape.y + shape.height / 2);
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={Math.abs(shape.width) / 2}
                    ry={Math.abs(shape.height) / 2}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 1.6 : 1}
                    strokeDasharray={isSelected ? '4 2' : undefined}
                  />
                </g>
              );
            }

            if (shape.type === 'line') {
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  <line
                    x1={shape.x}
                    y1={toSvgY(shape.y)}
                    x2={shape.x + shape.width}
                    y2={toSvgY(shape.y + shape.height)}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2 : 1.3}
                  />
                </g>
              );
            }

            if (shape.type === 'text') {
              const svgY = toSvgY(shape.y);
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  <rect
                    x={shape.x}
                    y={svgY - shape.height}
                    width={shape.width}
                    height={shape.height}
                    fill={fill}
                    stroke={isSelected ? '#ffffff' : `${stroke}66`}
                    strokeWidth={isSelected ? 1.2 : 0.6}
                    strokeDasharray="3 2"
                  />
                  <text
                    x={shape.x + 2}
                    y={svgY - 2.5}
                    fill={stroke}
                    fontSize={shape.fontSizeMm}
                    fontWeight="bold"
                  >
                    {shape.text}
                  </text>
                </g>
              );
            }

            if (shape.type === 'path') {
              let maxPx = 0;
              let maxPy = 0;
              for (const pl of shape.polylines) {
                for (const p of pl) {
                  maxPx = Math.max(maxPx, p.x);
                  maxPy = Math.max(maxPy, p.y);
                }
              }
              const sx = maxPx > 0 ? shape.width / maxPx : 1;
              const sy = maxPy > 0 ? shape.height / maxPy : 1;
              const svgYTop = toSvgY(shape.y + shape.height);

              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  {isSelected && (
                    <rect
                      x={shape.x}
                      y={svgYTop}
                      width={shape.width}
                      height={shape.height}
                      fill="transparent"
                      stroke="#ffffff"
                      strokeWidth={0.7}
                      strokeDasharray="3 2"
                    />
                  )}
                  {shape.polylines.map((pl, idx) => (
                    <polyline
                      key={idx}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 1.2 : 0.85}
                      points={pl
                        .map((p) => `${(shape.x + p.x * sx).toFixed(2)},${toSvgY(shape.y + p.y * sy).toFixed(2)}`)
                        .join(' ')}
                    />
                  ))}
                </g>
              );
            }

            if (shape.type === 'image') {
              const svgY = toSvgY(shape.y + shape.height);
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => handlePointerDownShape(e, shape)}
                  style={{ cursor: toolMode === 'select' ? 'move' : 'crosshair' }}
                >
                  <image
                    href={shape.previewDataUrl || shape.dataUrl}
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    preserveAspectRatio="none"
                  />
                  <rect
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    fill="none"
                    stroke={isSelected ? '#f97316' : '#475569'}
                    strokeWidth={isSelected ? 1.4 : 0.7}
                    strokeDasharray={isSelected ? '4 2' : undefined}
                  />
                </g>
              );
            }

            return null;
          })}

          {/* Camada de Preview do Percurso do Laser */}
          {showPreview && (
            <g pointerEvents="none">
              {renderedPreview.map((seg, idx) => (
                <line
                  key={idx}
                  x1={seg.x1}
                  y1={toSvgY(seg.y1)}
                  x2={seg.x2}
                  y2={toSvgY(seg.y2)}
                  stroke={seg.kind === 'travel' ? '#38bdf8' : '#ef4444'}
                  strokeOpacity={seg.kind === 'travel' ? 0.5 : Math.max(0.35, seg.powerRatio)}
                  strokeWidth={seg.kind === 'travel' ? 0.45 : 0.7}
                  strokeDasharray={seg.kind === 'travel' ? '2 1.5' : undefined}
                />
              ))}
            </g>
          )}

          {/* Mira da cabeça do laser */}
          <g transform={`translate(${laserPos.x}, ${toSvgY(laserPos.y)})`} pointerEvents="none">
            <circle r={3.5} fill="none" stroke="#f43f5e" strokeWidth={1.1} />
            <line x1={-6} y1={0} x2={6} y2={0} stroke="#f43f5e" strokeWidth={0.8} />
            <line x1={0} y1={-6} x2={0} y2={6} stroke="#f43f5e" strokeWidth={0.8} />
          </g>
        </svg>
      </div>
    </div>
  );
};