import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { ReviewRequestRules, formatLocalDate, type ReviewRequestState } from '@repo/core';

/**
 * App Store 리뷰 요청 (거래 저장 성공 직후에만 부른다)
 * 설계: docs/features/feedback/design.md §7
 *
 * - 만족도를 먼저 묻지 않는다(심사 지침 5.6.3). 조건만 보고 시스템 창을 부른다.
 * - 불러도 창이 안 뜰 수 있다(Apple이 365일에 3번까지만 보여 준다). 그래서 "불렀다"를 기준으로 기록한다.
 */
const STORAGE_KEY = '@bugie/review_request_state';
const STORE_REVIEW_NATIVE_MODULE = 'ExpoStoreReview';
/** 홈 화면이 그려질 틈 */
const REQUEST_DELAY_MS = 1000;

export async function requestReviewIfEligible(): Promise<void> {
  try {
    const today = formatLocalDate(new Date());
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const state = ReviewRequestRules.recordActiveDay(ReviewRequestRules.parse(raw), today);

    if (!ReviewRequestRules.shouldRequest(state, today)) {
      await save(state);
      return;
    }

    // expo-store-review는 불러오는 순간 네이티브 모듈을 찾는다. 모듈이 없는 옛 dev client에서
    // 오류 화면이 뜨지 않도록 있는지 먼저 보고, 있을 때만 불러온다
    if (!requireOptionalNativeModule(STORE_REVIEW_NATIVE_MODULE)) {
      await save(state);
      return;
    }
    const StoreReview = await import('expo-store-review');
    if (!(await StoreReview.isAvailableAsync())) {
      await save(state);
      return;
    }

    // 저장을 먼저 한다 — 창을 부르다 앱이 꺼져도 다시 조르지 않는다
    await save(ReviewRequestRules.markRequested(state, today));
    setTimeout(() => {
      StoreReview.requestReview().catch((e) => console.warn('Review request error:', e));
    }, REQUEST_DELAY_MS);
  } catch (e) {
    console.warn('Review request skipped:', e);
  }
}

async function save(state: ReviewRequestState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
