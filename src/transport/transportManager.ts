import type { ConnectionKind } from '../types/grbl';
import type { LaserTransport } from './types';
import { SimulatorTransport } from './simulatorTransport';
import { DesktopTcpTransport, WifiHttpTransport } from './wifiHttpTransport';
import { UsbSerialTransport } from './usbSerialTransport';

export function createTransport(kind: ConnectionKind): LaserTransport {
  switch (kind) {
    case 'wifi-http':
      return new WifiHttpTransport();
    case 'tcp-grbl':
      return new DesktopTcpTransport();
    case 'usb-serial':
      return new UsbSerialTransport();
    case 'simulator':
    default:
      return new SimulatorTransport();
  }
}
