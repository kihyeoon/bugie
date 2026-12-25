import { Platform } from 'react-native';

/** Bugie App Store 페이지 */
export const APP_STORE_URL = 'https://apps.apple.com/app/id6754210865';
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.kihyeon.bugie';

/** 지금 기기에서 앱을 업데이트할 스토어 페이지 */
export const UPDATE_STORE_URL =
  Platform.OS === 'android' ? PLAY_STORE_URL : APP_STORE_URL;
