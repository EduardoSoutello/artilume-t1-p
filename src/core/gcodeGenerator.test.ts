import { describe, expect, it } from 'vitest';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS, INITIAL_SHAPES } from './machineProfile';
import { computeBounds, generateFrameGcode, generateJobGcode } from './gcodeGenerator';

describe('gcodeGenerator (Artilume T1-P)', () => {
  it('calcula o bounding box corretamente', () => {
    const bounds = computeBounds(INITIAL_SHAPES);
    expect(bounds).not.toBeNull();
    expect(bounds?.minX).toBe(40);
    expect(bounds?.minY).toBe(40);
    expect(bounds?.maxX).toBe(160);
    expect(bounds?.maxY).toBe(110);
  });

  it('gera G-code valido com M4/M5 e unidades em mm', () => {
    const result = generateJobGcode(INITIAL_SHAPES, DEFAULT_LAYERS, ARTILUME_T1P_PROFILE);
    expect(result.lines[2]).toContain('G21');
    expect(result.gcode).toContain('M4 S900');
    expect(result.lines[result.lines.length - 3]).toBe('M5 ; Desligar laser');
    expect(result.estimatedDistanceMm).toBeGreaterThan(0);
  });

  it('gera moldura segura sem acionar laser quando laserOn=false', () => {
    const frame = generateFrameGcode(INITIAL_SHAPES, ARTILUME_T1P_PROFILE, false);
    expect(frame.join('\n')).not.toContain('M3 S');
    expect(frame.join('\n')).toContain('G0 X40 Y40');
    expect(frame[frame.length - 1]).toContain('M5');
  });
});
