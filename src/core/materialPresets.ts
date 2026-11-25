import type { MaterialPreset, RasterSettings } from '../types/workspace';

export const DEFAULT_RASTER_SETTINGS: RasterSettings = {
  mode: 'floyd-steinberg',
  brightness: 0,
  contrast: 10,
  gamma: 1.0,
  invert: false,
  threshold: 128,
  dpi: 200,
  lineIntervalMm: 0.127,
  bidirectional: true,
  overscanMm: 2.5
};

export const MATERIAL_PRESETS_12W: MaterialPreset[] = [
  {
    id: 'mdf-3mm-cut',
    name: 'MDF 3 mm — Corte',
    category: 'Corte',
    mode: 'line',
    speedMmMin: 320,
    powerPercent: 95,
    passes: 2,
    notes: 'Ideal com air-assist ligado'
  },
  {
    id: 'mdf-3mm-engrave',
    name: 'MDF 3 mm — Gravação',
    category: 'Gravação',
    mode: 'fill',
    speedMmMin: 3200,
    powerPercent: 40,
    passes: 1,
    notes: 'Bom contraste sem carbonizar'
  },
  {
    id: 'plywood-3mm-cut',
    name: 'Compensado 3 mm — Corte',
    category: 'Corte',
    mode: 'line',
    speedMmMin: 400,
    powerPercent: 90,
    passes: 1,
    notes: 'Compensado de baixa resina'
  },
  {
    id: 'leather-engrave',
    name: 'Couro Natural — Gravação',
    category: 'Gravação',
    mode: 'fill',
    speedMmMin: 3500,
    powerPercent: 30,
    passes: 1,
    notes: 'Baixa potência para não ressecar'
  },
  {
    id: 'cardboard-cut',
    name: 'Papelão / Kraft — Corte',
    category: 'Corte',
    mode: 'line',
    speedMmMin: 900,
    powerPercent: 55,
    passes: 1,
    notes: 'Rápido; manter vigilância'
  },
  {
    id: 'acrylic-black-3mm',
    name: 'Acrílico Preto 3 mm — Corte',
    category: 'Corte',
    mode: 'line',
    speedMmMin: 240,
    powerPercent: 95,
    passes: 2,
    notes: 'Apenas acrílico opaco escuro (diodo 450 nm)'
  },
  {
    id: 'anodized-alu',
    name: 'Alumínio Anodizado — Marcação',
    category: 'Gravação',
    mode: 'fill',
    speedMmMin: 1800,
    powerPercent: 85,
    passes: 1,
    notes: 'Remove a camada anodizada com nitidez'
  },
  {
    id: 'photo-wood',
    name: 'Foto em Madeira (Dithering)',
    category: 'Gravação',
    mode: 'fill',
    speedMmMin: 3000,
    powerPercent: 45,
    passes: 1,
    notes: 'Combine com Floyd-Steinberg ou Stucki 200 DPI'
  }
];