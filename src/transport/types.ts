import type { ConnectionConfig, MachineStatus } from '../types/grbl';

export interface TransportCallbacks {
  onLine: (line: string) => void;
  onStatus: (status: Partial<MachineStatus>) => void;
  onError: (message: string) => void;
  onDisconnected: () => void;
}

export interface LaserTransport {
  readonly kind: ConnectionConfig['kind'];
  connect(config: ConnectionConfig, callbacks: TransportCallbacks): Promise<void>;
  disconnect(): Promise<void>;
  sendCommand(command: string): Promise<void>;
  requestStatus(): Promise<void>;
  isConnected(): boolean;
}

export function parseGrblStatusLine(line: string): Partial<MachineStatus> | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) return null;

  const inner = trimmed.slice(1, -1);
  const parts = inner.split('|');
  const rawState = parts[0]?.split(':')[0] || 'Idle';
  const validStates = ['Idle', 'Run', 'Hold', 'Home', 'Alarm'] as const;
  const state = (validStates.includes(rawState as (typeof validStates)[number])
    ? rawState
    : 'Idle') as MachineStatus['state'];

  const status: Partial<MachineStatus> = { state };

  for (const token of parts.slice(1)) {
    if (token.startsWith('MPos:') || token.startsWith('WPos:')) {
      const coords = token.slice(5).split(',').map((v) => Number.parseFloat(v) || 0);
      const pos = { x: coords[0] || 0, y: coords[1] || 0, z: coords[2] || 0 };
      if (token.startsWith('MPos:')) {
        status.mpos = pos;
        status.wpos = pos;
      } else {
        status.wpos = pos;
      }
    } else if (token.startsWith('FS:')) {
      const [feed, spindle] = token.slice(3).split(',').map((v) => Number.parseFloat(v) || 0);
      status.feedRate = feed;
      status.laserPower = spindle;
    }
  }

  return status;
}
