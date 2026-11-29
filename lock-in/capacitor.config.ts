import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: process.env.IOS_BUNDLE_ID ?? 'app.lockin.build',
  appName: 'LOCK IN',
  webDir: 'dist',
  backgroundColor: '#08080a',
  ios: {
    contentInset: 'never',
    scheme: 'LOCK IN',
    backgroundColor: '#08080a',
  },
  plugins: {
    CapacitorHttp: { enabled: false },
  },
};

export default config;
