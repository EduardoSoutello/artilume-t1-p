export type ToolMode = 'select' | 'rect' | 'ellipse' | 'line' | 'text';

export type CutMode = 'line' | 'fill';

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
export type ShapeType = VectorShapeType | 'text';

export interface BaseShape {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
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

export type WorkspaceShape = VectorShape | TextShape;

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
