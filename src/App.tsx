import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  Copy,
  Download,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  ImagePlus,
  Info,
  Lock,
  Redo2,
  Save,
  Shapes,
  Undo2,
  Unlock
} from 'lucide-react';
import { ARTILUME_T1P_PROFILE, DEFAULT_LAYERS, INITIAL_SHAPES } from './core/machineProfile';
import { DEFAULT_RASTER_SETTINGS } from './core/materialPresets';
import { generateFrameGcode, generateJobGcode } from './core/gcodeGenerator';
import {
  processRasterPixels,
  renderBurnMapToDataUrl,
  sampleImageDataUrl,
  traceBurnMapToPolylines,
  type ProcessedRaster
} from './core/rasterEngine';
import { parseDxfToPathShape, parseSvgToPathShape } from './core/vectorImporters';
import { createTransport } from './transport/transportManager';
import type { LaserTransport } from './transport/types';
import type { ConnectionConfig, ConsoleEntry, MachineStatus } from './types/grbl';
import type {
  ImageShape,
  LaserLayer,
  ProjectFile,
  RasterSettings,
  ToolMode,
  WorkspaceShape
} from './types/workspace';
import { ToolPalette } from './components/ToolPalette';
import { WorkspaceCanvas } from './components/WorkspaceCanvas';
import { CutsLayersPanel } from './components/CutsLayersPanel';
import { LaserControlPanel } from './components/LaserControlPanel';
import { GcodeConsolePanel } from './components/GcodeConsoleModal';
import { RasterSettingsPanel } from './components/RasterSettingsPanel';
import { AboutModal } from './components/AboutModal';

const INITIAL_STATUS: MachineStatus = {
  state: 'Disconnected',
  mpos: { x: 0, y: 0, z: 0 },
  wpos: { x: 0, y: 0, z: 0 },
  feedRate: 0,
  laserPower: 0,
  connectedMode: null,
  endpointLabel: 'Desconectado'
};

function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const App: React.FC = () => {
  const [shapes, setShapes] = useState<WorkspaceShape[]>(INITIAL_SHAPES);
  const [past, setPast] = useState<WorkspaceShape[][]>([]);
  const [future, setFuture] = useState<WorkspaceShape[][]>([]);
  const [layers, setLayers] = useState<LaserLayer[]>(DEFAULT_LAYERS);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_SHAPES[0].id);
  const [activeLayerId, setActiveLayerId] = useState<string>(DEFAULT_LAYERS[0].id);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [jogStepMm, setJogStepMm] = useState<number>(10);
  const [busy, setBusy] = useState<boolean>(false);
  const [tracing, setTracing] = useState<boolean>(false);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [showAbout, setShowAbout] = useState<boolean>(false);
  const [rasterMap, setRasterMap] = useState<Map<string, ProcessedRaster>>(() => new Map());

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const transformSnapshotRef = useRef<WorkspaceShape[] | null>(null);
  const shapesRef = useRef<WorkspaceShape[]>(shapes);
  shapesRef.current = shapes;
  const vectorInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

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

  const appendLog = useCallback((direction: ConsoleEntry['direction'], message: string) => {
    const timestamp = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    setConsoleEntries((prev) => [
      ...prev.slice(-149),
      { id: `${Date.now()}-${Math.random()}`, timestamp, direction, message }
    ]);
  }, []);

  const commitShapes = useCallback((updater: (prev: WorkspaceShape[]) => WorkspaceShape[]) => {
    setShapes((prev) => {
      const next = updater(prev);
      setPast((h) => [...h.slice(-29), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setShapes((curr) => {
        setFuture((f) => [curr, ...f.slice(0, 29)]);
        return previous;
      });
      return prevPast.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setShapes((curr) => {
        setPast((p) => [...p.slice(-29), curr]);
        return next;
      });
      return prevFuture.slice(1);
    });
  }, []);

  // Atalhos Ctrl+Z / Ctrl+Y / Delete
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' && selectedId) {
        commitShapes((prev) => prev.filter((s) => s.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedId, commitShapes]);

  // Processa uma imagem raster e atualiza o preview visual + buffer de G-code
  const processImageShape = useCallback(
    async (shape: ImageShape) => {
      try {
        const pxW = Math.max(16, Math.min(360, Math.round((shape.width / 25.4) * shape.raster.dpi)));
        const pxH = Math.max(16, Math.min(480, Math.round((shape.height / 25.4) * shape.raster.dpi)));
        const sampled = await sampleImageDataUrl(shape.dataUrl, pxW, pxH);
        const processed = processRasterPixels(sampled.rgba, sampled.width, sampled.height, shape.raster);
        const previewDataUrl = renderBurnMapToDataUrl(processed);

        setRasterMap((prev) => {
          const next = new Map(prev);
          next.set(shape.id, processed);
          return next;
        });
        setShapes((prev) =>
          prev.map((s) =>
            s.id === shape.id && s.type === 'image' ? { ...s, previewDataUrl } : s
          )
        );
      } catch (err) {
        appendLog('error', err instanceof Error ? err.message : 'Erro ao processar imagem raster.');
      }
    },
    [appendLog]
  );

  // Processa imagens iniciais (ex.: Logo Tentak) ao abrir o app
  useEffect(() => {
    INITIAL_SHAPES.forEach((shape) => {
      if (shape.type === 'image') {
        void processImageShape(shape);
      }
    });
  }, [processImageShape]);

  // Carrega imagem de demonstracao ou arquivo selecionado (PNG, JPG, WebP, BMP)
  const handleImportImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxW = ARTILUME_T1P_PROFILE.workAreaWidthMm - 30;
        const maxH = ARTILUME_T1P_PROFILE.workAreaHeightMm - 40;
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        let width = Math.min(maxW, 80);
        let height = width / aspect;
        if (height > maxH) {
          height = maxH;
          width = height * aspect;
        }
        const newShape: ImageShape = {
          id: `img-${Date.now()}`,
          type: 'image',
          layerId: 'layer-c02',
          x: +((ARTILUME_T1P_PROFILE.workAreaWidthMm - width) / 2).toFixed(1),
          y: +((ARTILUME_T1P_PROFILE.workAreaHeightMm - height) / 2).toFixed(1),
          width: +width.toFixed(1),
          height: +height.toFixed(1),
          lockAspect: true,
          label: file.name,
          dataUrl,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          raster: { ...DEFAULT_RASTER_SETTINGS }
        };
        commitShapes((prev) => [...prev, newShape]);
        setSelectedId(newShape.id);
        appendLog('info', `Imagem "${file.name}" importada (${newShape.width}×${newShape.height} mm).`);
        void processImageShape(newShape);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleImportVectorFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const isDxf = file.name.toLowerCase().endsWith('.dxf');
      const parsed = isDxf
        ? parseDxfToPathShape(text, file.name, activeLayerId, ARTILUME_T1P_PROFILE)
        : parseSvgToPathShape(text, file.name, activeLayerId, ARTILUME_T1P_PROFILE);

      if (!parsed) {
        appendLog('error', `Nenhum caminho vetorial encontrado em "${file.name}".`);
        return;
      }
      commitShapes((prev) => [...prev, parsed]);
      setSelectedId(parsed.id);
      appendLog(
        'info',
        `Vetor "${file.name}" importado (${parsed.polylines.length} caminhos, ${parsed.width}×${parsed.height} mm).`
      );
    };
    reader.readAsText(file);
  };

  const handleSaveProject = () => {
    const project: ProjectFile = {
      version: 2,
      app: 'Artilume T1-P Studio',
      savedAt: new Date().toISOString(),
      machine: {
        workAreaWidthMm: ARTILUME_T1P_PROFILE.workAreaWidthMm,
        workAreaHeightMm: ARTILUME_T1P_PROFILE.workAreaHeightMm
      },
      layers,
      shapes
    };
    triggerDownload('projeto-artilume-t1p.artilume.json', JSON.stringify(project, null, 2), 'application/json');
    appendLog('info', 'Projeto salvo localmente (.artilume.json).');
  };

  const handleOpenProject = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as ProjectFile;
        if (!Array.isArray(parsed.shapes) || !Array.isArray(parsed.layers)) {
          throw new Error('Formato de projeto inválido.');
        }
        setLayers(parsed.layers);
        commitShapes(() => parsed.shapes);
        setSelectedId(parsed.shapes[0]?.id || null);
        parsed.shapes.forEach((s) => {
          if (s.type === 'image') void processImageShape(s);
        });
        appendLog('info', `Projeto "${file.name}" carregado (${parsed.shapes.length} objetos).`);
      } catch (err) {
        appendLog('error', err instanceof Error ? err.message : 'Falha ao abrir projeto.');
      }
    };
    reader.readAsText(file);
  };

  const gcodeResult = useMemo(
    () => generateJobGcode(shapes, layers, ARTILUME_T1P_PROFILE, rasterMap),
    [shapes, layers, rasterMap]
  );

  const selectedShape = shapes.find((s) => s.id === selectedId) || null;

  const updateSelectedShape = (patch: Partial<WorkspaceShape>) => {
    if (!selectedShape) return;
    commitShapes((prev) =>
      prev.map((s) => (s.id === selectedShape.id ? ({ ...s, ...patch } as WorkspaceShape) : s))
    );
  };

  const handleResizeSelected = (axis: 'width' | 'height', value: number) => {
    if (!selectedShape) return;
    const clean = Math.max(1, value);
    let patch: Partial<WorkspaceShape>;
    if (selectedShape.lockAspect && selectedShape.width > 0 && selectedShape.height > 0) {
      const ratio = selectedShape.width / selectedShape.height;
      if (axis === 'width') {
        patch = { width: clean, height: +(clean / ratio).toFixed(1) };
      } else {
        patch = { height: clean, width: +(clean * ratio).toFixed(1) };
      }
    } else {
      patch = { [axis]: clean };
    }
    updateSelectedShape(patch);
    if (selectedShape.type === 'image') {
      void processImageShape({ ...selectedShape, ...patch } as ImageShape);
    }
  };

  const handleUpdateRaster = (patch: Partial<RasterSettings>) => {
    if (!selectedShape || selectedShape.type !== 'image') return;
    const updated: ImageShape = {
      ...selectedShape,
      raster: { ...selectedShape.raster, ...patch }
    };
    setShapes((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    void processImageShape(updated);
  };

  const handleTraceSelectedImage = async () => {
    if (!selectedShape || selectedShape.type !== 'image') return;
    setTracing(true);
    try {
      let processed = rasterMap.get(selectedShape.id);
      if (!processed) {
        const sampled = await sampleImageDataUrl(selectedShape.dataUrl, 160, 160);
        processed = processRasterPixels(sampled.rgba, sampled.width, sampled.height, {
          ...selectedShape.raster,
          mode: 'threshold'
        });
      }
      const polylines = traceBurnMapToPolylines(
        processed.burnMap,
        processed.width,
        processed.height,
        selectedShape.width,
        selectedShape.height,
        128
      );
      if (polylines.length === 0) {
        appendLog('error', 'Trace Image não encontrou contornos. Ajuste o contraste ou limiar.');
        return;
      }
      const tracedShape: WorkspaceShape = {
        id: `trace-${Date.now()}`,
        type: 'path',
        layerId: 'layer-c00',
        x: Math.min(ARTILUME_T1P_PROFILE.workAreaWidthMm - selectedShape.width, selectedShape.x + 6),
        y: Math.max(0, selectedShape.y - 6),
        width: selectedShape.width,
        height: selectedShape.height,
        lockAspect: true,
        label: `Trace (${selectedShape.label || 'imagem'})`,
        polylines
      };
      commitShapes((prev) => [...prev, tracedShape]);
      setSelectedId(tracedShape.id);
      appendLog('info', `Trace Image concluído: ${polylines.length} contornos vetoriais criados na camada C00.`);
    } finally {
      setTracing(false);
    }
  };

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
        if (!line.startsWith(';')) await sendLine(line);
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
        if (!line.startsWith(';')) await sendLine(line);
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
      <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleImportImageFile} />
      <input ref={vectorInputRef} type="file" accept=".svg,.dxf" hidden onChange={handleImportVectorFile} />
      <input ref={projectInputRef} type="file" accept=".json,.artilume.json" hidden onChange={handleOpenProject} />

      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <strong>Artilume T1-P Studio</strong>
          <span className="brand-sub">150×200 mm · 12W GRBL</span>
        </div>

        <div className="action-toolbar">
          <button type="button" className="tb-btn primary" onClick={() => imageInputRef.current?.click()}>
            <ImagePlus size={14} /> Imagem
          </button>
          <button type="button" className="tb-btn" onClick={() => vectorInputRef.current?.click()}>
            <Shapes size={14} /> SVG / DXF
          </button>
          <button
            type="button"
            className={`tb-btn ${showPreview ? 'active' : ''}`}
            onClick={() => setShowPreview((v) => !v)}
          >
            <Eye size={14} /> Preview
          </button>
          <button
            type="button"
            className="tb-btn"
            onClick={() => {
              triggerDownload('artilume-t1p-job.gcode', gcodeResult.gcode);
              appendLog('info', 'Arquivo .gcode exportado.');
            }}
          >
            <Download size={14} /> .gcode
          </button>
          <button type="button" className="tb-btn" onClick={handleSaveProject} title="Salvar projeto">
            <Save size={14} />
          </button>
          <button type="button" className="tb-btn" onClick={() => projectInputRef.current?.click()} title="Abrir projeto">
            <FolderOpen size={14} />
          </button>
          <button type="button" className="tb-btn" onClick={handleUndo} disabled={past.length === 0} title="Desfazer (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button type="button" className="tb-btn" onClick={handleRedo} disabled={future.length === 0} title="Refazer (Ctrl+Y)">
            <Redo2 size={14} />
          </button>
          <button type="button" className="tb-btn about-trigger" onClick={() => setShowAbout(true)} title="Quem Somos — Tentak">
            <Info size={14} /> Quem Somos
          </button>
        </div>

        {selectedShape && (
          <div className="props-bar">
            <label>
              X
              <input
                type="number"
                value={Math.round(selectedShape.x)}
                onChange={(e) => updateSelectedShape({ x: Number(e.target.value) || 0 })}
              />
            </label>
            <label>
              Y
              <input
                type="number"
                value={Math.round(selectedShape.y)}
                onChange={(e) => updateSelectedShape({ y: Number(e.target.value) || 0 })}
              />
            </label>
            <label>
              L
              <input
                type="number"
                value={Math.round(selectedShape.width)}
                onChange={(e) => handleResizeSelected('width', Number(e.target.value) || 1)}
              />
            </label>
            <button
              type="button"
              className={`tb-btn icon-only ${selectedShape.lockAspect ? 'active' : ''}`}
              title="Travar proporção"
              onClick={() => updateSelectedShape({ lockAspect: !selectedShape.lockAspect })}
            >
              {selectedShape.lockAspect ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
            <label>
              A
              <input
                type="number"
                value={Math.round(selectedShape.height)}
                onChange={(e) => handleResizeSelected('height', Number(e.target.value) || 1)}
              />
            </label>
            <label>
              Rot°
              <input
                type="number"
                value={Math.round(selectedShape.rotation || 0)}
                onChange={(e) => updateSelectedShape({ rotation: Number(e.target.value) || 0 })}
              />
            </label>
            <button
              type="button"
              className={`tb-btn icon-only ${selectedShape.flipX ? 'active' : ''}`}
              title="Espelhar horizontal"
              onClick={() => updateSelectedShape({ flipX: !selectedShape.flipX })}
            >
              <FlipHorizontal2 size={13} />
            </button>
            <button
              type="button"
              className={`tb-btn icon-only ${selectedShape.flipY ? 'active' : ''}`}
              title="Espelhar vertical"
              onClick={() => updateSelectedShape({ flipY: !selectedShape.flipY })}
            >
              <FlipVertical2 size={13} />
            </button>
            <button
              type="button"
              className="tb-btn icon-only"
              title="Centralizar na mesa"
              onClick={() =>
                updateSelectedShape({
                  x: +((ARTILUME_T1P_PROFILE.workAreaWidthMm - selectedShape.width) / 2).toFixed(1),
                  y: +((ARTILUME_T1P_PROFILE.workAreaHeightMm - selectedShape.height) / 2).toFixed(1)
                })
              }
            >
              <AlignCenterHorizontal size={13} />
            </button>
            <button
              type="button"
              className="tb-btn icon-only"
              title="Duplicar objeto"
              onClick={() => {
                const clone: WorkspaceShape = {
                  ...selectedShape,
                  id: `copy-${Date.now()}`,
                  x: Math.min(ARTILUME_T1P_PROFILE.workAreaWidthMm - selectedShape.width, selectedShape.x + 8),
                  y: Math.max(0, selectedShape.y - 8)
                };
                commitShapes((prev) => [...prev, clone]);
                setSelectedId(clone.id);
              }}
            >
              <Copy size={13} />
            </button>
            <select
              value={selectedShape.layerId}
              onChange={(e) => updateSelectedShape({ layerId: e.target.value })}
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
            commitShapes((prev) => prev.filter((s) => s.id !== selectedId));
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
          showPreview={showPreview}
          previewSegments={gcodeResult.previewSegments}
          activeLayerId={activeLayerId}
          onSelect={setSelectedId}
          onAddShape={(shape) => {
            commitShapes((prev) => [...prev, shape]);
            setToolMode('select');
          }}
          onTransformStart={() => {
            transformSnapshotRef.current = shapesRef.current;
          }}
          onTransformShape={(id, rect) => {
            setShapes((prev) =>
              prev.map((s) =>
                s.id === id
                  ? { ...s, x: rect.x, y: rect.y, width: rect.width, height: rect.height }
                  : s
              )
            );
          }}
          onTransformEnd={(id, mode) => {
            if (transformSnapshotRef.current) {
              const snapshot = transformSnapshotRef.current;
              setPast((h) => [...h.slice(-29), snapshot]);
              setFuture([]);
              transformSnapshotRef.current = null;
            }
            if (mode === 'resize') {
              const target = shapesRef.current.find((s) => s.id === id);
              if (target && target.type === 'image') {
                void processImageShape(target);
              }
            }
          }}
        />

        <aside className="right-dock">
          {selectedShape?.type === 'image' && (
            <RasterSettingsPanel
              shape={selectedShape}
              onUpdateRaster={handleUpdateRaster}
              onTraceImage={() => void handleTraceSelectedImage()}
              tracing={tracing}
            />
          )}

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

      <AboutModal isOpen={showAbout} onClose={() => setShowAbout(false)} />
    </div>
  );
};