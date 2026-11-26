import { describe, expect, it } from 'vitest';
import { computeMovedRect, computeResizedRect, computeRotatedDegrees } from './canvasTransform';

describe('canvasTransform (arraste, redimensionamento e rotacao 150x200mm)', () => {
  it('move imagem dentro dos limites da mesa 150x200 mm', () => {
    const start = { x: 20, y: 70, width: 110, height: 53.4 };
    const moved = computeMovedRect(start, 60, 100, 150, 200);
    expect(moved.x).toBe(40);
    expect(moved.y).toBe(146.6);
  });

  it('redimensiona pelo canto mantendo proporcao quando lockAspect=true', () => {
    const start = { x: 20, y: 70, width: 100, height: 50 };
    const resized = computeResizedRect(start, 'se', -20, 0, true, 150, 200);
    expect(resized.width).toBe(80);
    expect(resized.height).toBe(40);
    expect(resized.x).toBe(20);
    expect(resized.y).toBe(80);
  });

  it('redimensiona livremente quando lockAspect=false respeitando minimo de 4mm', () => {
    const start = { x: 20, y: 70, width: 50, height: 40 };
    const resized = computeResizedRect(start, 'e', -100, 0, false, 150, 200);
    expect(resized.width).toBe(4);
    expect(resized.height).toBe(40);
  });

  it('calcula rotacao em graus ao redor do centro e aplica snap de 15 graus com Shift', () => {
    const center = { x: 75, y: 100 };
    const startPt = { x: 105, y: 100 };
    const currPt = { x: 75, y: 130 };
    expect(computeRotatedDegrees(center, startPt, currPt, 0, false)).toBe(90);

    const currSnap = { x: 100, y: 107 };
    expect(computeRotatedDegrees(center, startPt, currSnap, 0, true)).toBe(15);
  });
});
