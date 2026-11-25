import React from 'react';
import { Sparkles } from 'lucide-react';
import type { ImageShape, RasterMode, RasterSettings } from '../types/workspace';

interface RasterSettingsPanelProps {
  shape: ImageShape;
  onUpdateRaster: (patch: Partial<RasterSettings>) => void;
  onTraceImage: () => void;
  tracing: boolean;
}

export const RasterSettingsPanel: React.FC<RasterSettingsPanelProps> = ({
  shape,
  onUpdateRaster,
  onTraceImage,
  tracing
}) => {
  const r = shape.raster;

  return (
    <section className="panel-card">
      <div className="panel-header">
        <h3>Imagem Raster (LightBurn)</h3>
        <button type="button" className="btn-mini primary" onClick={onTraceImage} disabled={tracing}>
          <Sparkles size={13} /> {tracing ? 'Vetorizando...' : 'Vetorizar (Trace)'}
        </button>
      </div>

      <label className="field">
        <span>Modo de Conversão</span>
        <select
          value={r.mode}
          onChange={(e) => onUpdateRaster({ mode: e.target.value as RasterMode })}
        >
          <option value="floyd-steinberg">Pontilhado — Floyd-Steinberg</option>
          <option value="stucki">Pontilhado — Stucki</option>
          <option value="jarvis">Pontilhado — Jarvis</option>
          <option value="atkinson">Pontilhado — Atkinson</option>
          <option value="grayscale">Escala de Cinza (M4 Dinâmico)</option>
          <option value="threshold">Limiar (Preto & Branco)</option>
        </select>
      </label>

      <div className="slider-grid">
        <label className="field">
          <span>Brilho ({r.brightness})</span>
          <input
            type="range"
            min={-100}
            max={100}
            value={r.brightness}
            onChange={(e) => onUpdateRaster({ brightness: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>Contraste ({r.contrast})</span>
          <input
            type="range"
            min={-100}
            max={100}
            value={r.contrast}
            onChange={(e) => onUpdateRaster({ contrast: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>Gama ({r.gamma.toFixed(2)})</span>
          <input
            type="range"
            min={0.3}
            max={2.5}
            step={0.05}
            value={r.gamma}
            onChange={(e) => onUpdateRaster({ gamma: Number(e.target.value) })}
          />
        </label>
        {r.mode === 'threshold' && (
          <label className="field">
            <span>Limiar ({r.threshold})</span>
            <input
              type="range"
              min={10}
              max={245}
              value={r.threshold}
              onChange={(e) => onUpdateRaster({ threshold: Number(e.target.value) })}
            />
          </label>
        )}
      </div>

      <div className="grid-2">
        <label className="field">
          <span>Resolução (DPI)</span>
          <input
            type="number"
            min={50}
            max={318}
            step={10}
            value={r.dpi}
            onChange={(e) => {
              const dpi = Math.max(50, Math.min(318, Number(e.target.value) || 200));
              onUpdateRaster({ dpi, lineIntervalMm: +(25.4 / dpi).toFixed(3) });
            }}
          />
        </label>
        <label className="field">
          <span>Overscan (mm)</span>
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={r.overscanMm}
            onChange={(e) => onUpdateRaster({ overscanMm: Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>
      </div>

      <div className="checkbox-row">
        <label className="checkbox-line">
          <input
            type="checkbox"
            checked={r.bidirectional}
            onChange={(e) => onUpdateRaster({ bidirectional: e.target.checked })}
          />
          <span>Varredura bidirecional</span>
        </label>
        <label className="checkbox-line">
          <input
            type="checkbox"
            checked={r.invert}
            onChange={(e) => onUpdateRaster({ invert: e.target.checked })}
          />
          <span>Inverter cores</span>
        </label>
      </div>
    </section>
  );
};