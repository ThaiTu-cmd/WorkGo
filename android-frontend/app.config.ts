import type { ConfigContext, ExpoConfig } from 'expo/config';

const baseVersion = '1.0.0';
const version = process.env.ANDROID_VERSION_NAME?.trim() || baseVersion;
const parsedVersionCode = Number.parseInt(process.env.ANDROID_VERSION_CODE || '', 10);
const versionCode = Number.isInteger(parsedVersionCode) && parsedVersionCode > 0 ? parsedVersionCode : 1;

// WORKGO_ALLOW_HTTP=1 lets a release APK reach a plain-HTTP backend on the LAN.
// Release builds for an HTTPS server must leave it unset.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'WorkGo',
  slug: 'workgo',
  version,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'workgo',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.workgo.app',
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
    versionCode,
    adaptiveIcon: {
      backgroundColor: '#1dbf73',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-web-browser',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#1dbf73',
        image: './assets/images/splash-icon.png',
        imageWidth: 120,
      },
    ],
    'expo-secure-store',
    ...(process.env.EXPO_PUBLIC_ENABLE_FCM === 'true' ? ['expo-notifications'] : []),
    [
      'expo-image-picker',
      {
        cameraPermission: 'WorkGo cần camera để chụp ảnh dịch vụ và bằng chứng công việc.',
        photosPermission: 'WorkGo cần truy cập ảnh để bạn chọn ảnh tải lên.',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'WorkGo dùng vị trí để gắn toạ độ vào ảnh bằng chứng công việc.',
      },
    ],
    [
      'expo-build-properties',
      { android: { usesCleartextTraffic: process.env.WORKGO_ALLOW_HTTP === '1' } },
    ],
    './plugins/withReleaseSigning',
  ],
  experiments: {
    reactCompiler: true,
  },
});
