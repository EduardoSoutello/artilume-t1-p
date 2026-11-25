import React from 'react';
import { MousePointer2, Square, Circle, Minus, Type, Trash2 } from 'lucide-react';
import type { ToolMode } from '../types/workspace';

interface ToolPaletteProps {
  toolMode: ToolMode;
  onChangeTool: (mode: ToolMode) => void;
  onDeleteSelected: () => void;
  hasSelection: boolean;
}

export const ToolPalette: React.FC<ToolPaletteProps> = ({
  toolMode,
  onChangeTool,
  onDeleteSelected,
  hasSelection
}) => {
  const tools: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Selecionar / Mover', icon: <MousePointer2 size={18} /> },
    { id: 'rect', label: 'Retângulo', icon: <Square size={18} /> },
    { id: 'ellipse', label: 'Círculo / Elipse', icon: <Circle size={18} /> },
    { id: 'line', label: 'Linha', icon: <Minus size={18} /> },
    { id: 'text', label: 'Texto', icon: <Type size={18} /> }
  ];

  return (
    <aside className="tool-palette">
      {tools.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={`tool-btn ${toolMode === tool.id ? 'active' : ''}`}
          title={tool.label}
          onClick={() => onChangeTool(tool.id)}
        >
          {tool.icon}
        </button>
      ))}
      <div className="tool-divider" />
      <button
        type="button"
        className="tool-btn danger"
        title="Excluir forma selecionada"
        disabled={!hasSelection}
        onClick={onDeleteSelected}
      >
        <Trash2 size={18} />
      </button>
    </aside>
  );
};
