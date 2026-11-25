export type ToolMode = 'select' | 'rect' | 'ellipse' | 'line' | 'text';

export type CutMode = 'line' | 'fill';

export type RasterMode =
  | 'grayscale'
  | 'floyd-steinberg'
  | 'stucki'
  | 'jarvis'
  | 'atkinson'
  | 'threshold';

export interface Point2D {
  x: number;
  y: number;
}

export interface RasterSettings {
  mode: RasterMode;
  brightness: number; // -100 a 100
  contrast: number;   // -100 a 100
  gamma: number;      // 0.2 a 3.0
  invert: boolean;
  threshold: number;  // 0 a 255
  dpi: number;        // ex.: 127, 200, 254
  lineIntervalMm: number; // derivado ou manual
  bidirectional: boolean;
  overscanMm: number; // margem de aceleracao (ex.: 2.5 mm)
}

export interface LaserLayer {
  id: string;
  code: string;
  name: string;
  color: string;
  mode: CutMode;
  speedMmMin: number;
  powerPercent: number;
  passes: number;
  enabled: boolean;
}

export type VectorShapeType = 'rect' | 'ellipse' | 'line';
export type ShapeType = VectorShapeType | 'text' | 'path' | 'image';

export interface BaseShape {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  lockAspect?: boolean;
  label?: string;
}

export interface VectorShape extends BaseShape {
  type: VectorShapeType;
}

export interface TextShape extends BaseShape {
  type: 'text';
  text: string;
  fontSizeMm: number;
}

export interface PathShape extends BaseShape {
  type: 'path';
  /** Polilinhas em coordenadas locais (0..width, 0..height), origem inferior esquerda do shape */
  polylines: Point2D[][];
  closed?: boolean;
}

export interface ImageShape extends BaseShape {
  type: 'image';
  dataUrl: string;
  previewDataUrl?: string;
  naturalWidth: number;
  naturalHeight: number;
  raster: RasterSettings;
}

export type WorkspaceShape = VectorShape | TextShape | PathShape | ImageShape;

export interface MachineProfile {
  name: string;
  model: string;
  laserPowerWatts: number;
  workAreaWidthMm: number;
  workAreaHeightMm: number;
  maxSpindleS: number;
  defaultApSsid: string;
  defaultApPassword: string;
  defaultApHost: string;
  defaultHttpPort: number;
  defaultTcpPort: number;
  baudRate: number;
  framePowerPercent: number;
  frameSpeedMmMin: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface PreviewSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'travel' | 'cut';
  powerRatio: number;
}

export interface MaterialPreset {
  id: string;
  name: string;
  category: 'Corte' | 'Gravação';
  mode: CutMode;
  speedMmMin: number;
  powerPercent: number;
  passes: number;
  notes: string;
}

export interface ProjectFile {
  version: 2;
  app: 'Artilume T1-P Studio';
  savedAt: string;
  machine: Pick<MachineProfile, 'workAreaWidthMm' | 'workAreaHeightMm'>;
  layers: LaserLayer[];
  shapes: WorkspaceShape[];
}