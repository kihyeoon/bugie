import { describe, expect, it } from 'vitest';
import { INITIAL_REVIEW_REQUEST_STATE, ReviewRequestRules } from './rules';
import type { ReviewRequestState } from './rules';

function state(overrides: Partial<ReviewRequestState> = {}): ReviewRequestState {
  return { ...INITIAL_REVIEW_REQUEST_STATE, ...overrides };
}

describe('ReviewRequestRules.recordActiveDay', () => {
  it('처음 기록한 날은 1일', () => {
    const result = ReviewRequestRules.recordActiveDay(state(), '2026-12-10');
    expect(result).toEqual(state({ activeDays: 1, lastActiveDate: '2026-12-10' }));
  });

  it('같은 날 여러 번 기록해도 하루로 센다', () => {
    const once = ReviewRequestRules.recordActiveDay(state(), '2026-12-10');
    const twice = ReviewRequestRules.recordActiveDay(once, '2026-12-10');
    expect(twice.activeDays).toBe(1);
  });

  it('다음 날 기록하면 하루 늘어난다(자정 경계)', () => {
    const day1 = ReviewRequestRules.recordActiveDay(state(), '2026-12-31');
    const day2 = ReviewRequestRules.recordActiveDay(day1, '2027-01-01');
    expect(day2.activeDays).toBe(2);
  });
});

describe('ReviewRequestRules.shouldRequest', () => {
  it('기록한 날이 7일 미만이면 요청하지 않는다', () => {
    expect(ReviewRequestRules.shouldRequest(state({ activeDays: 6 }), '2026-12-10')).toBe(false);
  });

  it('7일을 채웠고 요청한 적이 없으면 요청한다', () => {
    expect(ReviewRequestRules.shouldRequest(state({ activeDays: 7 }), '2026-12-10')).toBe(true);
  });

  it('마지막 요청에서 119일이면 요청하지 않고, 120일이면 요청한다', () => {
    const requested = state({ activeDays: 30, lastRequestedDate: '2026-01-01' });
    // 2026-01-01 + 119일 = 2026-04-30, + 120일 = 2026-05-01
    expect(ReviewRequestRules.shouldRequest(requested, '2026-04-30')).toBe(false);
    expect(ReviewRequestRules.shouldRequest(requested, '2026-05-01')).toBe(true);
  });
});

describe('ReviewRequestRules.markRequested', () => {
  it('요청한 날을 남기고, 같은 날 다시 요청하지 않는다', () => {
    const requested = ReviewRequestRules.markRequested(state({ activeDays: 7 }), '2026-12-10');
    expect(requested.lastRequestedDate).toBe('2026-12-10');
    expect(ReviewRequestRules.shouldRequest(requested, '2026-12-10')).toBe(false);
  });
});

describe('ReviewRequestRules.parse', () => {
  it('저장값이 없거나 깨졌으면 처음 상태', () => {
    expect(ReviewRequestRules.parse(null)).toEqual(INITIAL_REVIEW_REQUEST_STATE);
    expect(ReviewRequestRules.parse('{broken')).toEqual(INITIAL_REVIEW_REQUEST_STATE);
    expect(ReviewRequestRules.parse('"text"')).toEqual(INITIAL_REVIEW_REQUEST_STATE);
  });

  it('저장값을 그대로 읽고, 빠진 항목은 처음 값으로 채운다', () => {
    expect(ReviewRequestRules.parse('{"activeDays":3}')).toEqual(state({ activeDays: 3 }));
  });

  it('타입이 틀린 항목은 처음 값으로 둔다', () => {
    expect(ReviewRequestRules.parse('{"activeDays":"3","lastActiveDate":5}')).toEqual(
      INITIAL_REVIEW_REQUEST_STATE
    );
  });
});
