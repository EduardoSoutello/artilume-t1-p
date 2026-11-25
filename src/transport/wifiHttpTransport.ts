import type { ConnectionConfig } from '../types/grbl';
import type { LaserTransport, TransportCallbacks } from './types';
import { parseGrblStatusLine } from './types';
import {
  bindAndroidLaserWifi,
  isAndroidNative,
  releaseAndroidLaserWifi,
  sendAndroidBoundHttpCommand
} from './androidWifiBridge';

declare global {
  interface Window {
    artilumeDesktop?: {
      platform: string;
      openExternal?: (url: string) => Promise<{ opened: boolean }>;
      httpCommand: (host: string, port: number, command: string) => Promise<{ statusCode: number; body: string }>;
      tcpConnect: (host: string, port: number) => Promise<{ connected: boolean }>;
      tcpSend: (line: string) => Promise<{ sent: boolean }>;
      tcpDisconnect: () => Promise<{ disconnected: boolean }>;
      onTcpLine: (cb: (line: string) => void) => () => void;
      onTcpClosed: (cb: () => void) => () => void;
      onTcpError: (cb: (msg: string) => void) => () => void;
    };
  }
}

export class WifiHttpTransport implements LaserTransport {
  readonly kind = 'wifi-http' as const;
  private connected = false;
  private config: ConnectionConfig | null = null;
  private callbacks: TransportCallbacks | null = null;

  async connect(config: ConnectionConfig, callbacks: TransportCallbacks): Promise<void> {
    this.config = config;
    this.callbacks = callbacks;

    if (isAndroidNative() && config.bindAndroidWifiOnly) {
      const msg = await bindAndroidLaserWifi(config.ssid, config.password);
      callbacks.onLine(`[Android Wi-Fi Dual] ${msg}`);
    }

    const res = await this.rawHttp(config.host, config.httpPort, '?');
    this.connected = true;
    callbacks.onStatus({
      state: 'Idle',
      connectedMode: 'wifi-http',
      endpointLabel: `Wi-Fi HTTP (${config.host}:${config.httpPort})`
    });

    if (res.body.trim()) {
      for (const line of res.body.split(/\r?\n/)) {
        const clean = line.trim();
        if (!clean) continue;
        callbacks.onLine(clean);
        const parsed = parseGrblStatusLine(clean);
        if (parsed) callbacks.onStatus(parsed);
      }
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    if (isAndroidNative()) {
      await releaseAndroidLaserWifi();
    }
    this.callbacks?.onDisconnected();
  }

  async sendCommand(command: string): Promise<void> {
    if (!this.connected || !this.config) throw new Error('Wi-Fi HTTP desconectado.');
    const res = await this.rawHttp(this.config.host, this.config.httpPort, command);
    for (const line of res.body.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean) continue;
      this.callbacks?.onLine(clean);
      const parsed = parseGrblStatusLine(clean);
      if (parsed) this.callbacks?.onStatus(parsed);
    }
  }

  async requestStatus(): Promise<void> {
    await this.sendCommand('?');
  }

  isConnected(): boolean {
    return this.connected;
  }

  private async rawHttp(host: string, port: number, command: string): Promise<{ statusCode: number; body: string }> {
    if (isAndroidNative()) {
      return sendAndroidBoundHttpCommand(host, port, command);
    }
    if (window.artilumeDesktop) {
      return window.artilumeDesktop.httpCommand(host, port, command);
    }
    const url = `http://${host}:${port}/command?commandText=${encodeURIComponent(command)}`;
    const response = await fetch(url, { method: 'GET' });
    return { statusCode: response.status, body: await response.text() };
  }
}

export class DesktopTcpTransport implements LaserTransport {
  readonly kind = 'tcp-grbl' as const;
  private connected = false;
  private callbacks: TransportCallbacks | null = null;
  private cleanups: Array<() => void> = [];

  async connect(config: ConnectionConfig, callbacks: TransportCallbacks): Promise<void> {
    if (!window.artilumeDesktop) {
      throw new Error('Conexão TCP direta está disponível no aplicativo Desktop (Windows).');
    }
    this.callbacks = callbacks;
    this.cleanups.push(
      window.artilumeDesktop.onTcpLine((line) => {
        callbacks.onLine(line);
        const parsed = parseGrblStatusLine(line);
        if (parsed) callbacks.onStatus(parsed);
      }),
      window.artilumeDesktop.onTcpError((msg) => callbacks.onError(msg)),
      window.artilumeDesktop.onTcpClosed(() => {
        this.connected = false;
        callbacks.onDisconnected();
      })
    );

    await window.artilumeDesktop.tcpConnect(config.host, config.tcpPort);
    this.connected = true;
    callbacks.onStatus({
      state: 'Idle',
      connectedMode: 'tcp-grbl',
      endpointLabel: `TCP GRBL (${config.host}:${config.tcpPort})`
    });
    await this.requestStatus();
  }

  async disconnect(): Promise<void> {
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
    if (window.artilumeDesktop) {
      await window.artilumeDesktop.tcpDisconnect();
    }
    this.connected = false;
    this.callbacks?.onDisconnected();
  }

  async sendCommand(command: string): Promise<void> {
    if (!this.connected || !window.artilumeDesktop) throw new Error('TCP GRBL desconectado.');
    await window.artilumeDesktop.tcpSend(command);
  }

  async requestStatus(): Promise<void> {
    await this.sendCommand('?');
  }

  isConnected(): boolean {
    return this.connected;
  }
}
