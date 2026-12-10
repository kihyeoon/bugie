import { parseLocalDate } from '../shared/utils';

/**
 * App Store 리뷰 요청 판정
 * 설계: docs/features/feedback/design.md §7
 *
 * 날짜는 모두 'YYYY-MM-DD'(formatLocalDate) 문자열이다.
 */
export interface ReviewRequestState {
  /** 거래를 등록한 서로 다른 날 수 */
  activeDays: number;
  lastActiveDate: string | null;
  lastRequestedDate: string | null;
}

export const INITIAL_REVIEW_REQUEST_STATE: ReviewRequestState = {
  activeDays: 0,
  lastActiveDate: null,
  lastRequestedDate: null,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export class ReviewRequestRules {
  static readonly MIN_ACTIVE_DAYS = 7;
  /** Apple은 365일에 3번까지만 창을 보여 준다. 그 안에 들어오는 간격 */
  static readonly MIN_DAYS_BETWEEN_REQUESTS = 120;

  static recordActiveDay(state: ReviewRequestState, today: string): ReviewRequestState {
    if (state.lastActiveDate === today) {
      return state;
    }
    return { ...state, activeDays: state.activeDays + 1, lastActiveDate: today };
  }

  static shouldRequest(state: ReviewRequestState, today: string): boolean {
    if (state.activeDays < ReviewRequestRules.MIN_ACTIVE_DAYS) {
      return false;
    }
    if (state.lastRequestedDate === null) {
      return true;
    }
    return (
      daysBetween(state.lastRequestedDate, today) >= ReviewRequestRules.MIN_DAYS_BETWEEN_REQUESTS
    );
  }

  static markRequested(state: ReviewRequestState, today: string): ReviewRequestState {
    return { ...state, lastRequestedDate: today };
  }

  /** 기기 저장값(JSON)을 읽는다. 깨졌거나 타입이 틀린 항목은 처음 값으로 둔다 */
  static parse(raw: string | null): ReviewRequestState {
    const value = parseObject(raw);
    return {
      activeDays:
        typeof value.activeDays === 'number'
          ? value.activeDays
          : INITIAL_REVIEW_REQUEST_STATE.activeDays,
      lastActiveDate: stringOrNull(value.lastActiveDate),
      lastRequestedDate: stringOrNull(value.lastRequestedDate),
    };
  }
}

function daysBetween(from: string, to: string): number {
  // 하루가 23·25시간인 날(서머타임)이 있어도 반올림하면 날 수가 맞다
  return Math.round((parseLocalDate(to).getTime() - parseLocalDate(from).getTime()) / MS_PER_DAY);
}

function parseObject(raw: string | null): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
