import { describe, expect, it } from 'vitest';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS, INITIAL_SHAPES } from './machineProfile';
import { computeBounds, generateFrameGcode, generateJobGcode } from './gcodeGenerator';

describe('gcodeGenerator (Artilume T1-P 150x200mm)', () => {
  it('usa area util padrao de 150x200 mm', () => {
    expect(ARTILUME_T1P_PROFILE.workAreaWidthMm).toBe(150);
    expect(ARTILUME_T1P_PROFILE.workAreaHeightMm).toBe(200);
  });

  it('inicia com o logo da Tentak centralizado dentro de 150x200 mm', () => {
    expect(INITIAL_SHAPES).toHaveLength(1);
    expect(INITIAL_SHAPES[0].id).toBe('tentak-logo');
    expect(INITIAL_SHAPES[0].type).toBe('image');

    const bounds = computeBounds(INITIAL_SHAPES);
    expect(bounds).not.toBeNull();
    expect(bounds?.minX).toBe(20);
    expect(bounds?.minY).toBe(73.3);
    expect(bounds?.maxX).toBe(130);
    expect(bounds?.maxY).toBeCloseTo(126.7, 1);
  });

  it('gera G-code valido com M4/M5, cabecalho 150x200mm e aplica soft limits', () => {
    const outOfBoundsShape = [
      {
        id: 'oob-1',
        type: 'rect' as const,
        layerId: 'layer-c00',
        x: 120,
        y: 170,
        width: 80,
        height: 80
      }
    ];
    const result = generateJobGcode(outOfBoundsShape, DEFAULT_LAYERS, ARTILUME_T1P_PROFILE);
    expect(result.gcode).toContain('150x200mm');
    expect(result.gcode).toContain('M4 S900');
    expect(result.gcode).toContain('X150');
    expect(result.gcode).toContain('Y200');
    expect(result.gcode).not.toContain('X200');
    expect(result.gcode).not.toContain('Y250');
    expect(result.lines[result.lines.length - 3]).toBe('M5 ; Desligar laser');
  });

  it('gera moldura segura sem acionar laser quando laserOn=false', () => {
    const frame = generateFrameGcode(INITIAL_SHAPES, ARTILUME_T1P_PROFILE, false);
    expect(frame.join('\n')).not.toContain('M3 S');
    expect(frame.join('\n')).toContain('G0 X20 Y73.3');
    expect(frame[frame.length - 1]).toContain('M5');
  });
});
