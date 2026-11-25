import type { ConnectionConfig } from '../types/grbl';
import type { LaserTransport, TransportCallbacks } from './types';
import { parseGrblStatusLine } from './types';

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable?: ReadableStream<Uint8Array>;
  writable?: WritableStream<Uint8Array>;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
}

export class UsbSerialTransport implements LaserTransport {
  readonly kind = 'usb-serial' as const;
  private port: SerialPortLike | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private connected = false;
  private callbacks: TransportCallbacks | null = null;

  async connect(config: ConnectionConfig, callbacks: TransportCallbacks): Promise<void> {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      throw new Error('USB Serial (CH340) requer o app Windows (Electron) ou navegador compatível com Web Serial.');
    }

    this.callbacks = callbacks;
    const port = await nav.serial.requestPort();
    await port.open({ baudRate: config.baudRate || 115200 });
    this.port = port;
    this.writer = port.writable ? port.writable.getWriter() : null;
    this.connected = true;

    callbacks.onStatus({
      state: 'Idle',
      connectedMode: 'usb-serial',
      endpointLabel: `USB Serial CH340 (${config.baudRate} baud)`
    });

    this.readLoop(port);
    await this.requestStatus();
  }

  private async readLoop(port: SerialPortLike) {
    if (!port.readable) return;
    const decoder = new TextDecoder();
    let buffer = '';
    this.reader = port.readable.getReader();

    try {
      while (this.connected) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const clean = line.trim();
            if (!clean) continue;
            this.callbacks?.onLine(clean);
            const parsed = parseGrblStatusLine(clean);
            if (parsed) this.callbacks?.onStatus(parsed);
          }
        }
      }
    } catch (err) {
      if (this.connected) {
        this.callbacks?.onError(err instanceof Error ? err.message : 'Erro na leitura USB Serial.');
      }
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    try {
      await this.reader?.cancel();
      this.reader?.releaseLock();
      this.writer?.releaseLock();
      await this.port?.close();
    } catch {
      // ignora erro de fechamento
    }
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.callbacks?.onDisconnected();
  }

  async sendCommand(command: string): Promise<void> {
    if (!this.connected || !this.writer) throw new Error('Porta USB Serial não conectada.');
    const payload = command.endsWith('\n') ? command : `${command}\n`;
    await this.writer.write(new TextEncoder().encode(payload));
  }

  async requestStatus(): Promise<void> {
    await this.sendCommand('?');
  }

  isConnected(): boolean {
    return this.connected;
  }
}
