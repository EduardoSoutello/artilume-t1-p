export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface RectMm {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_SIZE_MM = 4;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeMovedRect(
  start: RectMm,
  dx: number,
  dy: number,
  workW: number,
  workH: number
): RectMm {
  const maxX = Math.max(0, workW - start.width);
  const maxY = Math.max(0, workH - start.height);
  return {
    x: round1(clamp(start.x + dx, 0, maxX)),
    y: round1(clamp(start.y + dy, 0, maxY)),
    width: start.width,
    height: start.height
  };
}

export function computeResizedRect(
  start: RectMm,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  lockAspect: boolean,
  workW: number,
  workH: number
): RectMm {
  const ratio = start.width > 0 && start.height > 0 ? start.width / start.height : 1;

  let left = start.x;
  let right = start.x + start.width;
  let bottom = start.y;
  let top = start.y + start.height;

  const affectsW = handle.includes('w');
  const affectsE = handle.includes('e');
  const affectsS = handle.includes('s');
  const affectsN = handle.includes('n');

  if (affectsW) left = clamp(start.x + dx, 0, right - MIN_SIZE_MM);
  if (affectsE) right = clamp(start.x + start.width + dx, left + MIN_SIZE_MM, workW);
  if (affectsS) bottom = clamp(start.y + dy, 0, top - MIN_SIZE_MM);
  if (affectsN) top = clamp(start.y + start.height + dy, bottom + MIN_SIZE_MM, workH);

  let width = right - left;
  let height = top - bottom;

  if (lockAspect && ratio > 0) {
    const isCorner = (affectsW || affectsE) && (affectsN || affectsS);
    if (isCorner) {
      const scaleW = width / Math.max(MIN_SIZE_MM, start.width);
      const scaleH = height / Math.max(MIN_SIZE_MM, start.height);
      const useWidth = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1);

      if (useWidth) {
        height = Math.max(MIN_SIZE_MM, width / ratio);
      } else {
        width = Math.max(MIN_SIZE_MM, height * ratio);
      }

      // Garante que nao ultrapasse os limites da mesa mantendo a ancora no canto oposto
      const maxAvailW = affectsW ? right : workW - left;
      const maxAvailH = affectsS ? top : workH - bottom;
      if (width > maxAvailW) {
        width = maxAvailW;
        height = width / ratio;
      }
      if (height > maxAvailH) {
        height = maxAvailH;
        width = height * ratio;
      }

      if (affectsW) left = right - width;
      if (affectsS) bottom = top - height;
    } else if (affectsW || affectsE) {
      const cy = start.y + start.height / 2;
      height = Math.max(MIN_SIZE_MM, width / ratio);
      if (height > workH) {
        height = workH;
        width = height * ratio;
        if (affectsW) left = right - width;
      }
      bottom = clamp(cy - height / 2, 0, workH - height);
    } else if (affectsN || affectsS) {
      const cx = start.x + start.width / 2;
      width = Math.max(MIN_SIZE_MM, height * ratio);
      if (width > workW) {
        width = workW;
        height = width / ratio;
        if (affectsS) bottom = top - height;
      }
      left = clamp(cx - width / 2, 0, workW - width);
    }
  }

  return {
    x: round1(clamp(left, 0, Math.max(0, workW - MIN_SIZE_MM))),
    y: round1(clamp(bottom, 0, Math.max(0, workH - MIN_SIZE_MM))),
    width: round1(Math.max(MIN_SIZE_MM, Math.min(workW, width))),
    height: round1(Math.max(MIN_SIZE_MM, Math.min(workH, height)))
  };
}
