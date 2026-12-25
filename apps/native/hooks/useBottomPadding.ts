import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ANDROID_GAP = 16;

/**
 * 화면 맨 아래 요소의 여백. iOS는 디자인 값을 그대로 쓰고,
 * 안드로이드는 기기마다 다른 시스템 버튼 높이만큼 띄운다.
 */
export function useBottomPadding(iosPadding: number): number {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? iosPadding : bottom + ANDROID_GAP;
}
