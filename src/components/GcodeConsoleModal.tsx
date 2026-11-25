import React, { useState } from 'react';
import type { ConsoleEntry } from '../types/grbl';

interface GcodeConsolePanelProps {
  gcode: string;
  estimatedDurationSeconds: number;
  estimatedDistanceMm: number;
  consoleEntries: ConsoleEntry[];
  connected: boolean;
  onSendManualCommand: (cmd: string) => void;
}

export const GcodeConsolePanel: React.FC<GcodeConsolePanelProps> = ({
  gcode,
  estimatedDurationSeconds,
  estimatedDistanceMm,
  consoleEntries,
  connected,
  onSendManualCommand
}) => {
  const [tab, setTab] = useState<'console' | 'gcode'>('console');
  const [cmdInput, setCmdInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim() || !connected) return;
    onSendManualCommand(cmdInput.trim());
    setCmdInput('');
  };

  return (
    <section className="panel-card">
      <div className="panel-header">
        <div className="tab-group">
          <button type="button" className={tab === 'console' ? 'active' : ''} onClick={() => setTab('console')}>
            Console GRBL
          </button>
          <button type="button" className={tab === 'gcode' ? 'active' : ''} onClick={() => setTab('gcode')}>
            G-code ({estimatedDistanceMm}mm · ~{estimatedDurationSeconds}s)
          </button>
        </div>
      </div>

      {tab === 'console' ? (
        <div className="console-body">
          <div className="console-log">
            {consoleEntries.length === 0 ? (
              <div className="console-empty">Sem mensagens GRBL ainda. Conecte no Simulador ou na Artilume T1-P.</div>
            ) : (
              consoleEntries.map((entry) => (
                <div key={entry.id} className={`console-line ${entry.direction}`}>
                  <span className="ts">{entry.timestamp}</span>
                  <span>{entry.message}</span>
                </div>
              ))
            )}
          </div>
          <form className="console-input-row" onSubmit={handleSubmit}>
            <input
              type="text"
              value={cmdInput}
              disabled={!connected}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder="Comando GRBL (ex.: ?, $$, $ESP100=MeuWifi)"
            />
            <button type="submit" className="btn" disabled={!connected}>Enviar</button>
          </form>
        </div>
      ) : (
        <pre className="gcode-preview">{gcode}</pre>
      )}
    </section>
  );
};
