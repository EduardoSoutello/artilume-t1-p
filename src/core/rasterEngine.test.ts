import { describe, expect, it } from 'vitest';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS } from './machineProfile';
import { DEFAULT_RASTER_SETTINGS } from './materialPresets';
import {
  generateRasterGcode,
  processRasterPixels,
  traceBurnMapToPolylines
} from './rasterEngine';

function createGradientRgba(w: number, h: number): Uint8Array {
  const buf = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = Math.round((x / Math.max(1, w - 1)) * 255);
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

describe('rasterEngine (LightBurn raster & Trace Image)', () => {
  it('processa Grayscale mantendo niveis intermediarios de intensidade', () => {
    const rgba = createGradientRgba(16, 4);
    const res = processRasterPixels(rgba, 16, 4, {
      ...DEFAULT_RASTER_SETTINGS,
      mode: 'grayscale',
      contrast: 0
    });
    expect(res.burnMap[0]).toBeGreaterThan(240); // preto na esquerda -> queima maxima
    expect(res.burnMap[15]).toBeLessThan(15);   // branco na direita -> sem laser
    expect(res.burnMap[8]).toBeGreaterThan(50);
    expect(res.burnMap[8]).toBeLessThan(210);
  });

  it('processa dithering (Floyd-Steinberg, Stucki, Jarvis, Atkinson) gerando mascara binaria', () => {
    const rgba = createGradientRgba(20, 10);
    for (const mode of ['floyd-steinberg', 'stucki', 'jarvis', 'atkinson', 'threshold'] as const) {
      const res = processRasterPixels(rgba, 20, 10, { ...DEFAULT_RASTER_SETTINGS, mode });
      const unique = new Set(res.burnMap);
      for (const v of unique) {
        expect(v === 0 || v === 255).toBe(true);
      }
      expect(unique.size).toBe(2);
    }
  });

  it('gera G-code raster com M4, overscan, bidirecional e respeita soft limits 150x200 mm', () => {
    const rgba = createGradientRgba(12, 6);
    const raster = processRasterPixels(rgba, 12, 6, {
      ...DEFAULT_RASTER_SETTINGS,
      mode: 'floyd-steinberg'
    });
    const out = generateRasterGcode(
      raster,
      {
        x: 135,
        y: 185,
        width: 25,
        height: 25,
        raster: { ...DEFAULT_RASTER_SETTINGS, overscanMm: 4, bidirectional: true }
      },
      DEFAULT_LAYERS[2],
      ARTILUME_T1P_PROFILE
    );
    const text = out.lines.join('\n');
    expect(text).toContain('M4 S0');
    expect(text).toContain('M5');
    expect(text).toContain('X150');
    expect(text).not.toMatch(/X15[1-9]|X16\d/);
    expect(text).not.toMatch(/Y20[1-9]|Y21\d/);
    expect(out.previewSegments.length).toBeGreaterThan(0);
  });

  it('vetoriza (Trace Image) um quadrado solido em polilinha fechada editavel', () => {
    const w = 24;
    const h = 24;
    const burnMap = new Uint8Array(w * h);
    for (let y = 6; y < 18; y++) {
      for (let x = 6; x < 18; x++) {
        burnMap[y * w + x] = 255;
      }
    }
    const polylines = traceBurnMapToPolylines(burnMap, w, h, 40, 40);
    expect(polylines.length).toBeGreaterThan(0);
    expect(polylines[0].length).toBeGreaterThanOrEqual(4);
  });
});