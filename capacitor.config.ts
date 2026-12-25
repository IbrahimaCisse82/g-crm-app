import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Application iPhone / iPad de G-CRM.
 * Le site compilé (dist/) est embarqué dans l'application : elle s'ouvre sans réseau
 * jusqu'à l'écran de connexion, et chaque version envoyée sur l'App Store est figée.
 */
const config: CapacitorConfig = {
  appId: 'com.growhubsenegal.gcrm',
  appName: 'G-CRM',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#ffffff',
    limitsNavigationsToAppBoundDomains: false,
    preferredContentMode: 'mobile',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#ffffff',
      showSpinner: false,
    },
    LocalNotifications: {
      iconColor: '#009e7f',
    },
  },
};

export default config;
