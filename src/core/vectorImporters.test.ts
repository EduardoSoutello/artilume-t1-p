import { describe, expect, it } from 'vitest';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS } from './machineProfile';
import { generateJobGcode } from './gcodeGenerator';
import { parseDxfToPathShape, parseSvgToPathShape } from './vectorImporters';

describe('vectorImporters (SVG e DXF -> 150x200 mm)', () => {
  it('importa SVG com path/rect/circle e encaixa dentro da mesa 150x200 mm', () => {
    const svg = `
      <svg viewBox="0 0 300 400" xmlns="http://www.w3.org/2000/svg">
        <rect x="0" y="0" width="300" height="400" />
        <path d="M 10 10 L 100 10 C 120 10 120 80 100 80 Z" />
        <circle cx="150" cy="200" r="40" />
      </svg>
    `;
    const shape = parseSvgToPathShape(svg, 'logo.svg', 'layer-c00', ARTILUME_T1P_PROFILE);
    expect(shape).not.toBeNull();
    expect(shape!.width).toBeLessThanOrEqual(130);
    expect(shape!.height).toBeLessThanOrEqual(180);
    expect(shape!.polylines.length).toBeGreaterThanOrEqual(3);

    const gcode = generateJobGcode([shape!], DEFAULT_LAYERS, ARTILUME_T1P_PROFILE);
    expect(gcode.gcode).toContain('M4 S900');
    expect(gcode.previewSegments.some((s) => s.kind === 'cut')).toBe(true);
  });

  it('importa DXF ASCII com LINE, LWPOLYLINE e CIRCLE e gera preenchimento (Fill)', () => {
    const dxf = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'LWPOLYLINE',
      '70', '1',
      '10', '0', '20', '0',
      '10', '50', '20', '0',
      '10', '50', '20', '40',
      '10', '0', '20', '40',
      '0', 'CIRCLE',
      '10', '25', '20', '20', '40', '10',
      '0', 'ENDSEC',
      '0', 'EOF'
    ].join('\n');

    const shape = parseDxfToPathShape(dxf, 'peca.dxf', 'layer-c02', ARTILUME_T1P_PROFILE);
    expect(shape).not.toBeNull();
    expect(shape!.width).toBe(50);
    expect(shape!.height).toBe(40);
    expect(shape!.polylines.length).toBe(2);

    const gcode = generateJobGcode([shape!], DEFAULT_LAYERS, ARTILUME_T1P_PROFILE);
    expect(gcode.gcode).toContain('M4 S450');
    expect(gcode.previewSegments.filter((s) => s.kind === 'cut').length).toBeGreaterThan(20);
  });
});