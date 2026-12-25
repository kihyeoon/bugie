import type { RefObject } from 'react';
import { Platform, type TextInput } from 'react-native';

const WINDOW_READY_DELAY_MS = 100;

/**
 * 모달의 onShow에서 입력칸에 포커스한다.
 * 안드로이드는 모달이 별도 창이라, 뜬 직후에 포커스하면 커서만 생기고 키보드가 올라오지 않는다.
 * iOS는 모달과 키보드가 같이 올라오도록 각 화면이 미리 포커스한다.
 */
export function focusOnModalShow(inputRef: RefObject<TextInput | null>) {
  if (Platform.OS !== 'android') return;
  setTimeout(() => inputRef.current?.focus(), WINDOW_READY_DELAY_MS);
}
