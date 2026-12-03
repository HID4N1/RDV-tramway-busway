import { Platform } from 'react-native';


export const getApiConfig = () => {
  const envBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const publicApiTimeout = process.env.EXPO_PUBLIC_API_TIMEOUT;
  const publicDebug = process.env.EXPO_PUBLIC_DEBUG;

  let baseUrl = envBaseUrl;

  // DEV fallback ONLY
  if (!baseUrl) {
    if (__DEV__) {
      console.warn('⚠️ EXPO_PUBLIC_API_BASE_URL missing — using DEV fallback');

      baseUrl =
        Platform.OS === 'android'
          ? 'http://10.0.2.2:8000'
          : 'http://127.0.0.1:8000';
    } else {
      throw new Error(
        'EXPO_PUBLIC_API_BASE_URL is required in production builds'
      );
    }
  }

  // Ensure protocol
  if (!baseUrl.startsWith('http')) {
    baseUrl = `https://${baseUrl}`;
  }

  const timeoutMs =
    publicApiTimeout && !Number.isNaN(Number(publicApiTimeout))
      ? Number(publicApiTimeout)
      : 15000;

  const debug =
    publicDebug === 'true' ||
    publicDebug === '1' ||
    publicDebug === 'yes';

  return {
    baseUrl,
    timeoutMs,
    debug,
  };
};

