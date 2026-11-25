import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.artilume.t1p',
  appName: 'Artilume T1-P',
  webDir: 'dist',
  android: {
    allowMixedContent: true
  },
  server: {
    cleartext: true
  }
};

export default config;
