import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Frame,
  Home,
  Play,
  Plug,
  Square,
  Unplug,
  Wifi
} from 'lucide-react';
import type { ConnectionConfig, ConnectionKind, MachineStatus } from '../types/grbl';

interface LaserControlPanelProps {
  config: ConnectionConfig;
  status: MachineStatus;
  busy: boolean;
  jogStepMm: number;
  onChangeJogStep: (step: number) => void;
  onChangeConfig: (patch: Partial<ConnectionConfig>) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onJog: (dx: number, dy: number) => void;
  onHome: () => void;
  onFrame: () => void;
  onStartJob: () => void;
  onStopJob: () => void;
}

export const LaserControlPanel: React.FC<LaserControlPanelProps> = ({
  config,
  status,
  busy,
  jogStepMm,
  onChangeJogStep,
  onChangeConfig,
  onConnect,
  onDisconnect,
  onJog,
  onHome,
  onFrame,
  onStartJob,
  onStopJob
}) => {
  const connected = status.connectedMode !== null;

  return (
    <section className="panel-card">
      <div className="panel-header">
        <h3>Controle Artilume T1-P</h3>
        <span className={`status-pill ${connected ? 'online' : 'offline'}`}>
          {status.state}
        </span>
      </div>

      <div className="connection-box">
        <label className="field">
          <span>Modo de Conexão</span>
          <select
            value={config.kind}
            disabled={connected}
            onChange={(e) => onChangeConfig({ kind: e.target.value as ConnectionKind })}
          >
            <option value="simulator">Simulador Local (Seguro)</option>
            <option value="wifi-http">Wi-Fi HTTP (ESP32 AP / STA · Android sem conexão)</option>
            <option value="tcp-grbl">TCP GRBL :8080 (Windows Desktop)</option>
            <option value="usb-serial">USB Serial CH340 (Windows)</option>
          </select>
        </label>

        {(config.kind === 'wifi-http' || config.kind === 'tcp-grbl') && (
          <div className="grid-2">
            <label className="field">
              <span>IP / Host</span>
              <input
                type="text"
                disabled={connected}
                value={config.host}
                onChange={(e) => onChangeConfig({ host: e.target.value })}
                placeholder="192.168.4.1"
              />
            </label>
            <label className="field">
              <span>Porta</span>
              <input
                type="number"
                disabled={connected}
                value={config.kind === 'wifi-http' ? config.httpPort : config.tcpPort}
                onChange={(e) =>
                  onChangeConfig(
                    config.kind === 'wifi-http'
                      ? { httpPort: Number(e.target.value) || 80 }
                      : { tcpPort: Number(e.target.value) || 8080 }
                  )
                }
              />
            </label>
          </div>
        )}

        {config.kind === 'wifi-http' && (
          <label className="checkbox-line">
            <input
              type="checkbox"
              disabled={connected}
              checked={config.bindAndroidWifiOnly}
              onChange={(e) => onChangeConfig({ bindAndroidWifiOnly: e.target.checked })}
            />
            <span>
              <Wifi size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Android (em desenvolvimento — ainda sem conexão ativa): manter 4G/5G no AP ({config.ssid})
            </span>
          </label>
        )}

        <div className="btn-row">
          {!connected ? (
            <button type="button" className="btn primary" onClick={onConnect} disabled={busy}>
              <Plug size={15} /> Conectar
            </button>
          ) : (
            <button type="button" className="btn danger" onClick={onDisconnect}>
              <Unplug size={15} /> Desconectar
            </button>
          )}
        </div>
      </div>

      <div className="coords-bar">
        <span>X: <strong>{status.wpos.x.toFixed(1)}</strong> mm</span>
        <span>Y: <strong>{status.wpos.y.toFixed(1)}</strong> mm</span>
        <span>Laser: <strong>{Math.round(status.laserPower / 10)}%</strong></span>
      </div>

      <div className="jog-section">
        <div className="jog-pad">
          <div />
          <button type="button" disabled={!connected} onClick={() => onJog(0, jogStepMm)} title="Mover Y+">
            <ArrowUp size={16} />
          </button>
          <div />
          <button type="button" disabled={!connected} onClick={() => onJog(-jogStepMm, 0)} title="Mover X-">
            <ArrowLeft size={16} />
          </button>
          <button type="button" disabled={!connected} onClick={onHome} title="Home ($H)">
            <Home size={16} />
          </button>
          <button type="button" disabled={!connected} onClick={() => onJog(jogStepMm, 0)} title="Mover X+">
            <ArrowRight size={16} />
          </button>
          <div />
          <button type="button" disabled={!connected} onClick={() => onJog(0, -jogStepMm)} title="Mover Y-">
            <ArrowDown size={16} />
          </button>
          <div />
        </div>

        <div className="jog-steps">
          {[1, 5, 10, 25].map((step) => (
            <button
              key={step}
              type="button"
              className={jogStepMm === step ? 'active' : ''}
              onClick={() => onChangeJogStep(step)}
            >
              {step}mm
            </button>
          ))}
        </div>
      </div>

      <div className="job-actions">
        <button type="button" className="btn" disabled={!connected || busy} onClick={onFrame}>
          <Frame size={15} /> Moldura
        </button>
        <button type="button" className="btn success" disabled={!connected || busy} onClick={onStartJob}>
          <Play size={15} /> Iniciar
        </button>
        <button type="button" className="btn danger" disabled={!connected} onClick={onStopJob}>
          <Square size={15} /> Parar (M5)
        </button>
      </div>
    </section>
  );
};
