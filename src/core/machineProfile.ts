import type { LaserLayer, MachineProfile, WorkspaceShape } from '../types/workspace';

export const ARTILUME_T1P_PROFILE: MachineProfile = {
  name: 'Artilume T1-P (12W)',
  model: 'T1-P ESP32 / MKS GRBL',
  laserPowerWatts: 12,
  workAreaWidthMm: 400,
  workAreaHeightMm: 400,
  maxSpindleS: 1000,
  defaultApSsid: 'artilume_T1',
  defaultApPassword: '12345678',
  defaultApHost: '192.168.4.1',
  defaultHttpPort: 80,
  defaultTcpPort: 8080,
  baudRate: 115200,
  framePowerPercent: 1,
  frameSpeedMmMin: 2400
};

export const DEFAULT_LAYERS: LaserLayer[] = [
  {
    id: 'layer-c00',
    code: 'C00',
    name: 'Corte (MDF 3mm)',
    color: '#ef4444',
    mode: 'line',
    speedMmMin: 350,
    powerPercent: 90,
    passes: 2,
    enabled: true
  },
  {
    id: 'layer-c01',
    code: 'C01',
    name: 'Gravação Linha',
    color: '#38bdf8',
    mode: 'line',
    speedMmMin: 2000,
    powerPercent: 35,
    passes: 1,
    enabled: true
  },
  {
    id: 'layer-c02',
    code: 'C02',
    name: 'Preenchimento',
    color: '#22c55e',
    mode: 'fill',
    speedMmMin: 3000,
    powerPercent: 45,
    passes: 1,
    enabled: true
  },
  {
    id: 'layer-c03',
    code: 'C03',
    name: 'Marcação Leve',
    color: '#f59e0b',
    mode: 'line',
    speedMmMin: 3500,
    powerPercent: 20,
    passes: 1,
    enabled: true
  }
];

export const INITIAL_SHAPES: WorkspaceShape[] = [
  {
    id: 'shape-1',
    type: 'rect',
    layerId: 'layer-c00',
    x: 40,
    y: 40,
    width: 120,
    height: 70,
    label: 'Moldura externa'
  },
  {
    id: 'shape-2',
    type: 'ellipse',
    layerId: 'layer-c01',
    x: 65,
    y: 55,
    width: 40,
    height: 40,
    label: 'Emblema'
  },
  {
    id: 'shape-3',
    type: 'text',
    layerId: 'layer-c02',
    x: 112,
    y: 78,
    width: 42,
    height: 16,
    text: 'T1-P',
    fontSizeMm: 14,
    label: 'Texto T1-P'
  }
];
