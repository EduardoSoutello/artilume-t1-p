import { ARTILUME_T1P_PROFILE } from '../core/machineProfile';
import type { ConnectionConfig } from '../types/grbl';
import type { LaserTransport, TransportCallbacks } from './types';
import { parseGrblStatusLine } from './types';

export class SimulatorTransport implements LaserTransport {
  readonly kind = 'simulator' as const;
  private connected = false;
  private callbacks: TransportCallbacks | null = null;
  private pos = { x: 0, y: 0, z: 0 };

  async connect(_config: ConnectionConfig, callbacks: TransportCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.connected = true;
    this.callbacks.onLine('[SIM] Artilume T1-P (12W) Simulador GRBL 1.1h conectado.');
    this.callbacks.onStatus({
      state: 'Idle',
      connectedMode: 'simulator',
      endpointLabel: 'Simulador Artilume T1-P (Local)',
      mpos: { ...this.pos },
      wpos: { ...this.pos }
    });
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.callbacks?.onDisconnected();
  }

  async sendCommand(command: string): Promise<void> {
    if (!this.connected) throw new Error('Simulador desconectado.');
    const cmd = command.trim();
    if (!cmd || cmd.startsWith(';')) return;

    if (cmd === '?') {
      await this.requestStatus();
      return;
    }

    if (cmd === '$H') {
      this.pos = { x: 0, y: 0, z: 0 };
      this.callbacks?.onLine('[SIM] Homing concluido -> X0 Y0');
      this.emitStatus('Idle');
      return;
    }

    const xMatch = cmd.match(/X(-?\d+(?:\.\d+)?)/i);
    const yMatch = cmd.match(/Y(-?\d+(?:\.\d+)?)/i);
    const isRelative = cmd.includes('G91');

    if (xMatch) {
      const val = Number.parseFloat(xMatch[1]);
      this.pos.x = Math.max(0, Math.min(ARTILUME_T1P_PROFILE.workAreaWidthMm, isRelative ? this.pos.x + val : val));
    }
    if (yMatch) {
      const val = Number.parseFloat(yMatch[1]);
      this.pos.y = Math.max(0, Math.min(ARTILUME_T1P_PROFILE.workAreaHeightMm, isRelative ? this.pos.y + val : val));
    }

    this.callbacks?.onLine('ok');
    this.emitStatus('Idle');
  }

  async requestStatus(): Promise<void> {
    this.emitStatus('Idle');
  }

  isConnected(): boolean {
    return this.connected;
  }

  private emitStatus(state: 'Idle' | 'Run') {
    const line = `<${state}|MPos:${this.pos.x.toFixed(2)},${this.pos.y.toFixed(2)},0.00|FS:0,0>`;
    const parsed = parseGrblStatusLine(line);
    if (parsed) this.callbacks?.onStatus(parsed);
  }
}
