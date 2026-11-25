import React, { useMemo, useRef, useState } from 'react';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS, INITIAL_SHAPES } from './core/machineProfile';
import { generateFrameGcode, generateJobGcode } from './core/gcodeGenerator';
import { createTransport } from './transport/transportManager';
import type { LaserTransport } from './transport/types';
import type { ConnectionConfig, ConsoleEntry, MachineStatus } from './types/grbl';
import type { LaserLayer, ToolMode, WorkspaceShape } from './types/workspace';
import { ToolPalette } from './components/ToolPalette';
import { WorkspaceCanvas } from './components/WorkspaceCanvas';
import { CutsLayersPanel } from './components/CutsLayersPanel';
import { LaserControlPanel } from './components/LaserControlPanel';
import { GcodeConsolePanel } from './components/GcodeConsoleModal';

const INITIAL_STATUS: MachineStatus = {
  state: 'Disconnected',
  mpos: { x: 0, y: 0, z: 0 },
  wpos: { x: 0, y: 0, z: 0 },
  feedRate: 0,
  laserPower: 0,
  connectedMode: null,
  endpointLabel: 'Desconectado'
};

export const App: React.FC = () => {
  const [shapes, setShapes] = useState<WorkspaceShape[]>(INITIAL_SHAPES);
  const [layers, setLayers] = useState<LaserLayer[]>(DEFAULT_LAYERS);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_SHAPES[0].id);
  const [activeLayerId, setActiveLayerId] = useState<string>(DEFAULT_LAYERS[0].id);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [jogStepMm, setJogStepMm] = useState<number>(10);
  const [busy, setBusy] = useState<boolean>(false);

  const [connConfig, setConnConfig] = useState<ConnectionConfig>({
    kind: 'simulator',
    host: ARTILUME_T1P_PROFILE.defaultApHost,
    httpPort: ARTILUME_T1P_PROFILE.defaultHttpPort,
    tcpPort: ARTILUME_T1P_PROFILE.defaultTcpPort,
    ssid: ARTILUME_T1P_PROFILE.defaultApSsid,
    password: ARTILUME_T1P_PROFILE.defaultApPassword,
    baudRate: ARTILUME_T1P_PROFILE.baudRate,
    bindAndroidWifiOnly: true
  });

  const [status, setStatus] = useState<MachineStatus>(INITIAL_STATUS);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const transportRef = useRef<LaserTransport | null>(null);

  const appendLog = (direction: ConsoleEntry['direction'], message: string) => {
    const timestamp = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    setConsoleEntries((prev) => [
      ...prev.slice(-149),
      { id: `${Date.now()}-${Math.random()}`, timestamp, direction, message }
    ]);
  };

  const gcodeResult = useMemo(
    () => generateJobGcode(shapes, layers, ARTILUME_T1P_PROFILE),
    [shapes, layers]
  );

  const selectedShape = shapes.find((s) => s.id === selectedId) || null;

  const handleConnect = async () => {
    setBusy(true);
    try {
      const transport = createTransport(connConfig.kind);
      transportRef.current = transport;
      await transport.connect(connConfig, {
        onLine: (line) => appendLog('rx', line),
        onStatus: (patch) => setStatus((prev) => ({ ...prev, ...patch })),
        onError: (msg) => appendLog('error', msg),
        onDisconnected: () => {
          setStatus(INITIAL_STATUS);
          appendLog('info', 'Conexão encerrada.');
        }
      });
      appendLog('info', `Conectado em modo ${connConfig.kind}.`);
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Falha ao conectar.');
      setStatus(INITIAL_STATUS);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    await transportRef.current?.disconnect();
    transportRef.current = null;
    setStatus(INITIAL_STATUS);
  };

  const sendLine = async (line: string) => {
    const transport = transportRef.current;
    if (!transport?.isConnected()) return;
    appendLog('tx', `> ${line}`);
    await transport.sendCommand(line);
  };

  const handleJog = async (dx: number, dy: number) => {
    try {
      await sendLine(`$J=G91 G21 X${dx} Y${dy} F2400`);
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Erro no Jog.');
    }
  };

  const handleHome = async () => {
    try {
      await sendLine('$H');
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Erro ao executar Home.');
    }
  };

  const handleFrame = async () => {
    const frameLines = generateFrameGcode(shapes, ARTILUME_T1P_PROFILE, false);
    if (frameLines.length === 0) return;
    setBusy(true);
    try {
      for (const line of frameLines) {
        if (!line.startsWith(';')) {
          await sendLine(line);
        }
      }
      appendLog('info', 'Moldura (Frame) concluída com laser desligado.');
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Erro na moldura.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartJob = async () => {
    if (status.connectedMode !== 'simulator') {
      const ok = window.confirm(
        'Atenção: você está conectado à gravadora física Artilume T1-P. Confirma o disparo do trabalho a laser? Use óculos de proteção.'
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      for (const line of gcodeResult.lines) {
        if (!line.startsWith(';')) {
          await sendLine(line);
        }
      }
      appendLog('info', 'Envio de G-code finalizado.');
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Falha durante execução.');
    } finally {
      setBusy(false);
    }
  };

  const handleStopJob = async () => {
    try {
      await sendLine('!');
      await sendLine('M5');
      appendLog('info', 'Parada de emergência (Feed Hold + M5) enviada.');
    } catch (err) {
      appendLog('error', err instanceof Error ? err.message : 'Falha ao enviar parada.');
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <strong>Artilume T1-P Studio</strong>
          <span className="brand-sub">LightBurn Mobile & Desktop · 12W GRBL-ESP32</span>
        </div>

        {selectedShape && (
          <div className="props-bar">
            <label>
              X
              <input
                type="number"
                value={Math.round(selectedShape.x)}
                onChange={(e) =>
                  setShapes((prev) =>
                    prev.map((s) => (s.id === selectedShape.id ? { ...s, x: Number(e.target.value) || 0 } : s))
                  )
                }
              />
            </label>
            <label>
              Y
              <input
                type="number"
                value={Math.round(selectedShape.y)}
                onChange={(e) =>
                  setShapes((prev) =>
                    prev.map((s) => (s.id === selectedShape.id ? { ...s, y: Number(e.target.value) || 0 } : s))
                  )
                }
              />
            </label>
            <label>
              L
              <input
                type="number"
                value={Math.round(selectedShape.width)}
                onChange={(e) =>
                  setShapes((prev) =>
                    prev.map((s) =>
                      s.id === selectedShape.id ? { ...s, width: Math.max(1, Number(e.target.value) || 1) } : s
                    )
                  )
                }
              />
            </label>
            <label>
              A
              <input
                type="number"
                value={Math.round(selectedShape.height)}
                onChange={(e) =>
                  setShapes((prev) =>
                    prev.map((s) =>
                      s.id === selectedShape.id ? { ...s, height: Math.max(1, Number(e.target.value) || 1) } : s
                    )
                  )
                }
              />
            </label>
            <select
              value={selectedShape.layerId}
              onChange={(e) =>
                setShapes((prev) =>
                  prev.map((s) => (s.id === selectedShape.id ? { ...s, layerId: e.target.value } : s))
                )
              }
            >
              {layers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} - {l.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      <main className="main-layout">
        <ToolPalette
          toolMode={toolMode}
          onChangeTool={setToolMode}
          hasSelection={Boolean(selectedId)}
          onDeleteSelected={() => {
            if (!selectedId) return;
            setShapes((prev) => prev.filter((s) => s.id !== selectedId));
            setSelectedId(null);
          }}
        />

        <WorkspaceCanvas
          profile={ARTILUME_T1P_PROFILE}
          shapes={shapes}
          layers={layers}
          selectedId={selectedId}
          toolMode={toolMode}
          laserPos={{ x: status.wpos.x, y: status.wpos.y }}
          activeLayerId={activeLayerId}
          onSelect={setSelectedId}
          onAddShape={(shape) => {
            setShapes((prev) => [...prev, shape]);
            setToolMode('select');
          }}
          onMoveShape={(id, x, y) => {
            setShapes((prev) => prev.map((s) => (s.id === id ? { ...s, x, y } : s)));
          }}
        />

        <aside className="right-dock">
          <LaserControlPanel
            config={connConfig}
            status={status}
            busy={busy}
            jogStepMm={jogStepMm}
            onChangeJogStep={setJogStepMm}
            onChangeConfig={(patch) => setConnConfig((prev) => ({ ...prev, ...patch }))}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
            onJog={handleJog}
            onHome={handleHome}
            onFrame={handleFrame}
            onStartJob={handleStartJob}
            onStopJob={handleStopJob}
          />

          <CutsLayersPanel
            layers={layers}
            activeLayerId={activeLayerId}
            onSelectLayer={setActiveLayerId}
            onUpdateLayer={(id, patch) =>
              setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
            }
          />

          <GcodeConsolePanel
            gcode={gcodeResult.gcode}
            estimatedDistanceMm={gcodeResult.estimatedDistanceMm}
            estimatedDurationSeconds={gcodeResult.estimatedDurationSeconds}
            consoleEntries={consoleEntries}
            connected={status.connectedMode !== null}
            onSendManualCommand={(cmd) => {
              sendLine(cmd).catch((err) =>
                appendLog('error', err instanceof Error ? err.message : 'Erro ao enviar comando.')
              );
            }}
          />
        </aside>
      </main>
    </div>
  );
};
