/**
 * 의견 보내기 알리기(홈 말풍선, 더보기 탭 점, 의견 보내기 행 점) 판정
 * 설계: docs/features/feedback/design.md §8
 */
export interface FeedbackNudgeState {
  bubbleShown: boolean;
  moreTabVisited: boolean;
  /** 의견 화면을 한 번이라도 열었음(더보기 행·말풍선 어느 쪽으로든) → 의견 보내기 행 점을 지운다 */
  feedbackScreenOpened: boolean;
  /** 의견을 한 번이라도 보냄 → 알리기를 모두 끝낸다 */
  feedbackSent: boolean;
}

export const INITIAL_FEEDBACK_NUDGE_STATE: FeedbackNudgeState = {
  bubbleShown: false,
  moreTabVisited: false,
  feedbackScreenOpened: false,
  feedbackSent: false,
};

export class FeedbackNudgeRules {
  /** 말풍선을 아직 띄울 수 있는가(보인 적도, 의견을 보낸 적도 없다). 거래를 더 조회할지 가를 때도 쓴다 */
  static isBubblePending(state: FeedbackNudgeState): boolean {
    return !state.bubbleShown && !state.feedbackSent;
  }

  /** 거래가 하나라도 있는 가계부에서 처음 한 번만 띄운다. 빈 가계부에는 띄우지 않는다 */
  static shouldShowBubble(
    state: FeedbackNudgeState,
    context: { hasTransactions: boolean }
  ): boolean {
    return context.hasTransactions && FeedbackNudgeRules.isBubblePending(state);
  }

  static shouldShowTabDot(state: FeedbackNudgeState): boolean {
    return !state.moreTabVisited && !state.feedbackSent;
  }

  /**
   * 더보기의 의견 보내기 행 점. 탭 점을 따라 들어온 사람이 어디를 누르면 되는지 보여 준다.
   * 더보기에 들어올 때가 아니라 의견 화면을 열 때 지운다 — 들어오자마자 지우면 아무도 못 본다.
   */
  static shouldShowMenuDot(state: FeedbackNudgeState): boolean {
    return !state.feedbackScreenOpened && !state.feedbackSent;
  }

  /** 기기 저장값(JSON)을 읽는다. true로 저장된 항목만 true다 */
  static parse(raw: string | null): FeedbackNudgeState {
    let value: Record<string, unknown> = {};
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (typeof parsed === 'object' && parsed !== null) {
        value = parsed as Record<string, unknown>;
      }
    } catch {
      // 깨진 값은 처음 상태로 본다
    }
    return {
      bubbleShown: value.bubbleShown === true,
      moreTabVisited: value.moreTabVisited === true,
      feedbackScreenOpened: value.feedbackScreenOpened === true,
      feedbackSent: value.feedbackSent === true,
    };
  }
}
