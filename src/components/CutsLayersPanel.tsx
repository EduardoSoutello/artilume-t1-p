import React from 'react';
import { MATERIAL_PRESETS_12W } from '../core/materialPresets';
import type { CutMode, LaserLayer } from '../types/workspace';

interface CutsLayersPanelProps {
  layers: LaserLayer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<LaserLayer>) => void;
}

export const CutsLayersPanel: React.FC<CutsLayersPanelProps> = ({
  layers,
  activeLayerId,
  onSelectLayer,
  onUpdateLayer
}) => {
  const handleApplyPreset = (presetId: string) => {
    const preset = MATERIAL_PRESETS_12W.find((p) => p.id === presetId);
    if (!preset) return;
    onUpdateLayer(activeLayerId, {
      name: preset.name,
      mode: preset.mode,
      speedMmMin: preset.speedMmMin,
      powerPercent: preset.powerPercent,
      passes: preset.passes
    });
  };

  return (
    <section className="panel-card">
      <div className="panel-header">
        <h3>Cortes / Camadas</h3>
        <span className="badge">Presets 12W</span>
      </div>

      <label className="field">
        <span>Aplicar Preset na Camada Ativa</span>
        <select defaultValue="" onChange={(e) => handleApplyPreset(e.target.value)}>
          <option value="" disabled>Escolher material (Artilume 12W)...</option>
          {MATERIAL_PRESETS_12W.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name} ({preset.speedMmMin}mm/m · {preset.powerPercent}% · {preset.passes}x)
            </option>
          ))}
        </select>
      </label>

      <div className="layers-list">
        {layers.map((layer) => (
          <div
            key={layer.id}
            className={`layer-row ${activeLayerId === layer.id ? 'selected' : ''}`}
            onClick={() => onSelectLayer(layer.id)}
          >
            <div className="layer-top">
              <span className="layer-swatch" style={{ backgroundColor: layer.color }} />
              <strong>{layer.code}</strong>
              <span className="layer-name">{layer.name}</span>
              <input
                type="checkbox"
                checked={layer.enabled}
                onChange={(e) => onUpdateLayer(layer.id, { enabled: e.target.checked })}
                title="Ativar camada na gravação"
              />
            </div>
            <div className="layer-controls">
              <select
                value={layer.mode}
                onChange={(e) => onUpdateLayer(layer.id, { mode: e.target.value as CutMode })}
              >
                <option value="line">Linha</option>
                <option value="fill">Preencher</option>
              </select>
              <label>
                Vel.
                <input
                  type="number"
                  min={50}
                  max={6000}
                  step={50}
                  value={layer.speedMmMin}
                  onChange={(e) => onUpdateLayer(layer.id, { speedMmMin: Number(e.target.value) || 100 })}
                />
              </label>
              <label>
                Pot.%
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={layer.powerPercent}
                  onChange={(e) => onUpdateLayer(layer.id, { powerPercent: Number(e.target.value) || 10 })}
                />
              </label>
              <label>
                Pass.
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={layer.passes}
                  onChange={(e) => onUpdateLayer(layer.id, { passes: Number(e.target.value) || 1 })}
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};