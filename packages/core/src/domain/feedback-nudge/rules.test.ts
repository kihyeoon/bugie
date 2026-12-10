import { describe, expect, it } from 'vitest';
import { FeedbackNudgeRules, INITIAL_FEEDBACK_NUDGE_STATE } from './rules';
import type { FeedbackNudgeState } from './rules';

function state(
  overrides: Partial<FeedbackNudgeState> = {}
): FeedbackNudgeState {
  return { ...INITIAL_FEEDBACK_NUDGE_STATE, ...overrides };
}

describe('FeedbackNudgeRules.shouldShowBubble', () => {
  it('가계부에 거래가 있고 처음이면 띄운다', () => {
    expect(
      FeedbackNudgeRules.shouldShowBubble(state(), {
        hasTransactions: true,
      })
    ).toBe(true);
  });

  it('가계부에 거래가 하나도 없으면 띄우지 않는다', () => {
    expect(
      FeedbackNudgeRules.shouldShowBubble(state(), {
        hasTransactions: false,
      })
    ).toBe(false);
  });

  it('한 번 보였으면 다시 띄우지 않는다', () => {
    expect(
      FeedbackNudgeRules.shouldShowBubble(state({ bubbleShown: true }), {
        hasTransactions: true,
      })
    ).toBe(false);
  });

  it('의견을 보낸 적이 있으면 띄우지 않는다', () => {
    expect(
      FeedbackNudgeRules.shouldShowBubble(state({ feedbackSent: true }), {
        hasTransactions: true,
      })
    ).toBe(false);
  });
});

describe('FeedbackNudgeRules.isBubblePending', () => {
  it('보인 적도, 의견을 보낸 적도 없으면 아직 띄울 수 있다', () => {
    expect(FeedbackNudgeRules.isBubblePending(state())).toBe(true);
  });

  it('한 번 보였거나 의견을 보냈으면 끝났다', () => {
    expect(
      FeedbackNudgeRules.isBubblePending(state({ bubbleShown: true }))
    ).toBe(false);
    expect(
      FeedbackNudgeRules.isBubblePending(state({ feedbackSent: true }))
    ).toBe(false);
  });
});

describe('FeedbackNudgeRules.shouldShowTabDot', () => {
  it('더보기에 들어가기 전에는 보인다', () => {
    expect(FeedbackNudgeRules.shouldShowTabDot(state())).toBe(true);
  });

  it('더보기에 들어갔거나 의견을 보냈으면 사라진다', () => {
    expect(
      FeedbackNudgeRules.shouldShowTabDot(state({ moreTabVisited: true }))
    ).toBe(false);
    expect(
      FeedbackNudgeRules.shouldShowTabDot(state({ feedbackSent: true }))
    ).toBe(false);
  });
});

describe('FeedbackNudgeRules.shouldShowMenuDot', () => {
  it('더보기에 들어가도 의견 화면을 열기 전까지는 보인다', () => {
    expect(
      FeedbackNudgeRules.shouldShowMenuDot(state({ moreTabVisited: true }))
    ).toBe(true);
  });

  it('의견 화면을 열었거나 의견을 보냈으면 사라진다', () => {
    expect(
      FeedbackNudgeRules.shouldShowMenuDot(
        state({ feedbackScreenOpened: true })
      )
    ).toBe(false);
    expect(
      FeedbackNudgeRules.shouldShowMenuDot(state({ feedbackSent: true }))
    ).toBe(false);
  });
});

describe('FeedbackNudgeRules.parse', () => {
  it('저장값이 없거나 깨졌으면 처음 상태', () => {
    expect(FeedbackNudgeRules.parse(null)).toEqual(
      INITIAL_FEEDBACK_NUDGE_STATE
    );
    expect(FeedbackNudgeRules.parse('nope')).toEqual(
      INITIAL_FEEDBACK_NUDGE_STATE
    );
  });

  it('이 항목이 생기기 전에 저장된 값은 의견 화면을 안 연 것으로 읽는다', () => {
    expect(
      FeedbackNudgeRules.parse(
        '{"bubbleShown":true,"moreTabVisited":true,"feedbackSent":false}'
      )
    ).toEqual(state({ bubbleShown: true, moreTabVisited: true }));
  });

  it('true로 저장된 항목만 true로 읽는다', () => {
    expect(
      FeedbackNudgeRules.parse('{"bubbleShown":true,"moreTabVisited":"yes"}')
    ).toEqual(state({ bubbleShown: true }));
  });
});
