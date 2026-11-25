export type ConnectionKind = 'simulator' | 'wifi-http' | 'tcp-grbl' | 'usb-serial';

export type MachineRunState = 'Disconnected' | 'Idle' | 'Run' | 'Hold' | 'Home' | 'Alarm';

export interface MachineStatus {
  state: MachineRunState;
  mpos: { x: number; y: number; z: number };
  wpos: { x: number; y: number; z: number };
  feedRate: number;
  laserPower: number;
  connectedMode: ConnectionKind | null;
  endpointLabel: string;
}

export interface ConnectionConfig {
  kind: ConnectionKind;
  host: string;
  httpPort: number;
  tcpPort: number;
  ssid: string;
  password: string;
  baudRate: number;
  bindAndroidWifiOnly: boolean;
}

export interface ConsoleEntry {
  id: string;
  timestamp: string;
  direction: 'tx' | 'rx' | 'info' | 'error';
  message: string;
}
