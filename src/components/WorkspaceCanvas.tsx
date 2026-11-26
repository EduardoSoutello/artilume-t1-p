import React, { useEffect, useRef, useState } from 'react';
import {
  computeMovedRect,
  computeResizedRect,
  computeRotatedDegrees,
  type RectMm,
  type ResizeHandle
} from '../core/canvasTransform';
import type {
  LaserLayer,
  MachineProfile,
  PreviewSegment,
  ToolMode,
  WorkspaceShape
} from '../types/workspace';

export type TransformPatch = Partial<RectMm> & { rotation?: number };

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
  onTransformStart: (id: string) => void;
  onTransformShape: (id: string, next: TransformPatch) => void;
  onTransformEnd: (id: string, mode: 'move' | 'resize' | 'rotate') => void;
  activeLayerId: string;
}

interface ActiveInteraction {
  mode: 'move' | 'resize' | 'rotate';
  shapeId: string;
  handle?: ResizeHandle;
  pointerId: number;
  startClientMm: { x: number; y: number };
  startRect: RectMm;
  startRotation: number;
  lockAspect: boolean;
  moved: boolean;
}

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize'
};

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
  onTransformStart,
  onTransformShape,
  onTransformEnd,
  activeLayerId
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [interaction, setInteraction] = useState<ActiveInteraction | null>(null);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({ width: 720, height: 760 });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setViewport({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const availW = Math.max(240, viewport.width - 28);
  const availH = Math.max(240, viewport.height - 28);
  const fitPxPerMm = Math.min(
    availW / Math.max(1, profile.workAreaWidthMm),
    availH / Math.max(1, profile.workAreaHeightMm)
  );
  const svgWidthPx = Math.round(profile.workAreaWidthMm * fitPxPerMm * zoom);
  const svgHeightPx = Math.round(profile.workAreaHeightMm * fitPxPerMm * zoom);

  const layerMap = new Map(layers.map((l) => [l.id, l]));

  const clientToMm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * profile.workAreaWidthMm;
    const yFromTop = ((clientY - rect.top) / rect.height) * profile.workAreaHeightMm;
    const y = profile.workAreaHeightMm - yFromTop;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10
    };
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGRectElement>) => {
    if (toolMode === 'select') {
      e.stopPropagation();
      onSelect(null);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'select') return;

    const pt = clientToMm(e.clientX, e.clientY);
    const clampedX = Math.max(0, Math.min(profile.workAreaWidthMm, Math.round(pt.x)));
    const clampedY = Math.max(0, Math.min(profile.workAreaHeightMm, Math.round(pt.y)));
    const id = `shape-${Date.now()}`;

    if (toolMode === 'rect') {
      onAddShape({
        id,
        type: 'rect',
        layerId: activeLayerId,
        x: Math.max(0, clampedX - 20),
        y: Math.max(0, clampedY - 12),
        width: 40,
        height: 24,
        label: 'Retângulo'
      });
    } else if (toolMode === 'ellipse') {
      onAddShape({
        id,
        type: 'ellipse',
        layerId: activeLayerId,
        x: Math.max(0, clampedX - 15),
        y: Math.max(0, clampedY - 15),
        width: 30,
        height: 30,
        label: 'Círculo'
      });
    } else if (toolMode === 'line') {
      onAddShape({
        id,
        type: 'line',
        layerId: activeLayerId,
        x: clampedX,
        y: clampedY,
        width: 50,
        height: 0,
        label: 'Linha'
      });
    } else if (toolMode === 'text') {
      onAddShape({
        id,
        type: 'text',
        layerId: activeLayerId,
        x: clampedX,
        y: clampedY,
        width: 48,
        height: 14,
        text: 'TENTAK',
        fontSizeMm: 11,
        label: 'Texto'
      });
    }
    onSelect(id);
  };

  const startInteraction = (
    e: React.PointerEvent,
    shape: WorkspaceShape,
    mode: 'move' | 'resize' | 'rotate',
    handle?: ResizeHandle
  ) => {
    if (toolMode !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(shape.id);

    const pt = clientToMm(e.clientX, e.clientY);
    onTransformStart(shape.id);

    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Alguns ambientes sinteticos de teste nao suportam pointer capture
    }

    setInteraction({
      mode,
      shapeId: shape.id,
      handle,
      pointerId: e.pointerId,
      startClientMm: pt,
      startRect: {
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height
      },
      startRotation: shape.rotation || 0,
      lockAspect: Boolean(shape.lockAspect),
      moved: false
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interaction || interaction.pointerId !== e.pointerId) return;
    e.preventDefault();
    const pt = clientToMm(e.clientX, e.clientY);
    const dx = pt.x - interaction.startClientMm.x;
    const dy = pt.y - interaction.startClientMm.y;

    if (!interaction.moved && Math.hypot(dx, dy) < 0.2) return;
    if (!interaction.moved) {
      setInteraction((prev) => (prev ? { ...prev, moved: true } : null));
    }

    if (interaction.mode === 'move') {
      const next = computeMovedRect(
        interaction.startRect,
        dx,
        dy,
        profile.workAreaWidthMm,
        profile.workAreaHeightMm
      );
      onTransformShape(interaction.shapeId, next);
    } else if (interaction.mode === 'resize' && interaction.handle) {
      // Shift alterna temporariamente a trava de proporcao durante o redimensionamento
      const effectiveLock = e.shiftKey ? !interaction.lockAspect : interaction.lockAspect;
      const next = computeResizedRect(
        interaction.startRect,
        interaction.handle,
        dx,
        dy,
        effectiveLock,
        profile.workAreaWidthMm,
        profile.workAreaHeightMm,
        interaction.startRotation
      );
      onTransformShape(interaction.shapeId, next);
    } else if (interaction.mode === 'rotate') {
      const center = {
        x: interaction.startRect.x + interaction.startRect.width / 2,
        y: interaction.startRect.y + interaction.startRect.height / 2
      };
      const nextRotation = computeRotatedDegrees(
        center,
        interaction.startClientMm,
        pt,
        interaction.startRotation,
        e.shiftKey
      );
      onTransformShape(interaction.shapeId, { rotation: nextRotation });
    }
  };

  const finishInteraction = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interaction || interaction.pointerId !== e.pointerId) return;
    try {
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignora caso ja tenha sido liberado
    }
    const { shapeId, mode, moved } = interaction;
    setInteraction(null);
    if (moved) {
      onTransformEnd(shapeId, mode);
    }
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
        pointerEvents="none"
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
        pointerEvents="none"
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
      parts.push(
        `translate(${cx} ${cy}) scale(${shape.flipX ? -1 : 1} ${shape.flipY ? -1 : 1}) translate(${-cx} ${-cy})`
      );
    }
    return parts.join(' ') || undefined;
  };

  // Limita segmentos no SVG para manter 60fps em imagens raster densas
  const renderedPreview =
    previewSegments.length > 4000
      ? previewSegments.filter((_, idx) => idx % Math.ceil(previewSegments.length / 4000) === 0)
      : previewSegments;

  const selectedShape = shapes.find((s) => s.id === selectedId) || null;
  const handleSize = Math.max(2.6, 3.8 / zoom);
  const hitSize = Math.max(6, 8 / zoom);

  const renderResizeHandles = (shape: WorkspaceShape) => {
    if (toolMode !== 'select' || shape.type === 'line') return null;

    const svgYTop = toSvgY(shape.y + shape.height);
    const xLeft = shape.x;
    const xMid = shape.x + shape.width / 2;
    const xRight = shape.x + shape.width;
    const yTop = svgYTop;
    const yMid = svgYTop + shape.height / 2;
    const yBottom = svgYTop + shape.height;

    const handles: Array<{ id: ResizeHandle; cx: number; cy: number }> = [
      { id: 'nw', cx: xLeft, cy: yTop },
      { id: 'n', cx: xMid, cy: yTop },
      { id: 'ne', cx: xRight, cy: yTop },
      { id: 'e', cx: xRight, cy: yMid },
      { id: 'se', cx: xRight, cy: yBottom },
      { id: 's', cx: xMid, cy: yBottom },
      { id: 'sw', cx: xLeft, cy: yBottom },
      { id: 'w', cx: xLeft, cy: yMid }
    ];

    const overlayTransform = shape.rotation ? `rotate(${-shape.rotation} ${xMid} ${yMid})` : undefined;
    const rotOffset = Math.max(5.5, 7 / zoom);
    const rotX = xRight + rotOffset;
    const rotY = yTop - rotOffset;
    const rotRadius = Math.max(2.2, 3.1 / zoom);

    const isInteractingThis = interaction?.shapeId === shape.id && interaction.moved;
    const badgeText =
      interaction?.mode === 'resize'
        ? `${shape.width.toFixed(1)} × ${shape.height.toFixed(1)} mm`
        : interaction?.mode === 'rotate'
          ? `${Math.round(shape.rotation || 0)}°`
          : `X ${shape.x.toFixed(1)} · Y ${shape.y.toFixed(1)} mm`;

    return (
      <g>
        <g transform={overlayTransform}>
          <rect
            x={xLeft}
            y={yTop}
            width={shape.width}
            height={shape.height}
            fill="none"
            stroke="#f97316"
            strokeWidth={0.9 / zoom}
            strokeDasharray={`${3 / zoom} ${2 / zoom}`}
            pointerEvents="none"
          />

          {/* Haste + Alca circular de rotacao no canto superior direito */}
          <line
            x1={xRight}
            y1={yTop}
            x2={rotX}
            y2={rotY}
            stroke="#38bdf8"
            strokeWidth={0.8 / zoom}
            strokeDasharray={`${1.6 / zoom} ${1.2 / zoom}`}
            pointerEvents="none"
          />
          <g
            style={{
              cursor:
                interaction?.mode === 'rotate' && interaction.shapeId === shape.id
                  ? 'grabbing'
                  : 'grab'
            }}
            onPointerDown={(e) => startInteraction(e, shape, 'rotate')}
          >
            <title>Arraste para rotacionar (Shift = passos de 15°)</title>
            <circle cx={rotX} cy={rotY} r={hitSize * 0.75} fill="transparent" />
            <circle
              cx={rotX}
              cy={rotY}
              r={rotRadius}
              fill="#0f172a"
              stroke="#38bdf8"
              strokeWidth={0.95 / zoom}
            />
            <path
              d={`M ${rotX - rotRadius * 0.45} ${rotY - rotRadius * 0.15} A ${rotRadius * 0.5} ${rotRadius * 0.5} 0 1 1 ${rotX + rotRadius * 0.35} ${rotY + rotRadius * 0.35}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={0.75 / zoom}
              strokeLinecap="round"
              pointerEvents="none"
            />
          </g>

          {handles.map((h) => (
            <g
              key={h.id}
              style={{ cursor: HANDLE_CURSORS[h.id] }}
              onPointerDown={(e) => startInteraction(e, shape, 'resize', h.id)}
            >
              <rect
                x={h.cx - hitSize / 2}
                y={h.cy - hitSize / 2}
                width={hitSize}
                height={hitSize}
                fill="transparent"
              />
              <rect
                x={h.cx - handleSize / 2}
                y={h.cy - handleSize / 2}
                width={handleSize}
                height={handleSize}
                rx={0.7 / zoom}
                fill="#0f172a"
                stroke="#f97316"
                strokeWidth={0.9 / zoom}
              />
            </g>
          ))}
        </g>

        {isInteractingThis && (
          <g pointerEvents="none" transform={`translate(${xMid}, ${Math.max(8, yTop - 6 / zoom)})`}>
            <rect
              x={-26 / zoom}
              y={-5.5 / zoom}
              width={52 / zoom}
              height={8.5 / zoom}
              rx={2 / zoom}
              fill="#0f172aee"
              stroke="#f97316"
              strokeWidth={0.5 / zoom}
            />
            <text
              x={0}
              y={0.6 / zoom}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize={4.4 / zoom}
              fontWeight="600"
            >
              {badgeText}
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div className="canvas-wrapper">
      <div className="canvas-hud">
        <span>Mesa: {profile.workAreaWidthMm} × {profile.workAreaHeightMm} mm</span>
        <span>
          {showPreview
            ? `Preview Ativo (${previewSegments.length} segmentos · vermelho=laser · azul=deslocamento)`
            : 'Arraste para mover · Alças laranja = redimensionar · Bolinha azul = rotacionar'}
        </span>
        <div className="zoom-controls">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}>-</button>
          <button type="button" onClick={() => setZoom(1)} title="Ajustar mesa ao quadro">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}>+</button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="canvas-scroll"
        onWheel={(e) => {
          if (!e.ctrlKey) return;
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.12 : -0.12;
          setZoom((z) => Math.max(0.5, Math.min(3, +(z + delta).toFixed(2))));
        }}
      >
        <svg
          ref={svgRef}
          className="laser-bed"
          viewBox={`0 0 ${profile.workAreaWidthMm} ${profile.workAreaHeightMm}`}
          style={{
            width: `${svgWidthPx}px`,
            height: `${svgHeightPx}px`,
            touchAction: 'none',
            userSelect: 'none'
          }}
          onClick={handleCanvasClick}
          onPointerMove={handlePointerMove}
          onPointerUp={finishInteraction}
          onPointerCancel={finishInteraction}
          onDragStart={(e) => e.preventDefault()}
        >
          <rect
            data-bed-bg="true"
            width={profile.workAreaWidthMm}
            height={profile.workAreaHeightMm}
            fill="#0e1117"
            onPointerDown={handleBackgroundPointerDown}
          />
          {gridLines}

          <circle cx={3} cy={profile.workAreaHeightMm - 3} r={2.2} fill="#22c55e" pointerEvents="none" />
          <text x={7} y={profile.workAreaHeightMm - 1.5} fill="#94a3b8" fontSize="6" pointerEvents="none">
            0,0
          </text>

          {shapes.map((shape) => {
            const layer = layerMap.get(shape.layerId);
            const stroke = layer?.color || '#38bdf8';
            const fill = layer?.mode === 'fill' ? `${stroke}33` : 'transparent';
            const isSelected = shape.id === selectedId;
            const opacity = layer?.enabled === false ? 0.25 : 1;
            const transform = shapeTransformAttr(shape);
            const moveCursor =
              toolMode === 'select'
                ? interaction?.mode === 'move' && interaction.shapeId === shape.id
                  ? 'grabbing'
                  : 'grab'
                : 'crosshair';

            if (shape.type === 'rect') {
              const svgY = toSvgY(shape.y + shape.height);
              return (
                <g
                  key={shape.id}
                  opacity={opacity}
                  transform={transform}
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
                >
                  <rect
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    fill={fill}
                    stroke={isSelected ? '#ffffff' : stroke}
                    strokeWidth={isSelected ? 1.4 : 0.9}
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
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
                >
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={shape.width / 2}
                    ry={shape.height / 2}
                    fill={fill}
                    stroke={isSelected ? '#ffffff' : stroke}
                    strokeWidth={isSelected ? 1.4 : 0.9}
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
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
                >
                  <line
                    x1={shape.x}
                    y1={toSvgY(shape.y)}
                    x2={shape.x + shape.width}
                    y2={toSvgY(shape.y + shape.height)}
                    stroke={isSelected ? '#ffffff' : stroke}
                    strokeWidth={isSelected ? 1.8 : 1.1}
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
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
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
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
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
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
                >
                  <rect
                    x={shape.x}
                    y={svgYTop}
                    width={shape.width}
                    height={shape.height}
                    fill="transparent"
                    stroke="none"
                  />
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
                  onPointerDown={(e) => startInteraction(e, shape, 'move')}
                  style={{ cursor: moveCursor }}
                >
                  <image
                    href={shape.previewDataUrl || shape.dataUrl}
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    preserveAspectRatio="none"
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  />
                  {/* Hitbox transparente sobre a imagem para garantir arraste sem conflito nativo */}
                  <rect
                    x={shape.x}
                    y={svgY}
                    width={shape.width}
                    height={shape.height}
                    fill="transparent"
                    stroke={isSelected ? '#f97316' : '#475569'}
                    strokeWidth={isSelected ? 1.1 : 0.7}
                  />
                </g>
              );
            }

            return null;
          })}

          {/* Alcas de redimensionamento do objeto selecionado */}
          {selectedShape && renderResizeHandles(selectedShape)}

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
