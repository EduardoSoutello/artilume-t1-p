import { Capacitor, registerPlugin } from '@capacitor/core';

export interface ArtilumeWifiPluginInterface {
  connectToLaserAp(options: { ssid: string; password: string }): Promise<{
    bound: boolean;
    ssid: string;
    message: string;
  }>;
  releaseLaserAp(): Promise<{ released: boolean }>;
  httpCommand(options: { host: string; port?: number; command: string }): Promise<{
    statusCode: number;
    body: string;
  }>;
}

const ArtilumeWifi = registerPlugin<ArtilumeWifiPluginInterface>('ArtilumeWifi');

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function bindAndroidLaserWifi(ssid: string, password: string): Promise<string> {
  if (!isAndroidNative()) {
    return 'Execução fora do Android nativo — usando rede padrão do sistema.';
  }
  const result = await ArtilumeWifi.connectToLaserAp({ ssid, password });
  return result.message;
}

export async function releaseAndroidLaserWifi(): Promise<void> {
  if (!isAndroidNative()) return;
  await ArtilumeWifi.releaseLaserAp();
}

export async function sendAndroidBoundHttpCommand(
  host: string,
  port: number,
  command: string
): Promise<{ statusCode: number; body: string }> {
  return ArtilumeWifi.httpCommand({ host, port, command });
}
