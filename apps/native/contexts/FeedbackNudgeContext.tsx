import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  FeedbackNudgeRules,
  INITIAL_FEEDBACK_NUDGE_STATE,
  type FeedbackNudgeState,
} from '@repo/core';
import { useAuth } from './AuthContext';

/**
 * 의견 보내기 알리기 상태 (홈 말풍선, 더보기 탭 점, 의견 보내기 행 점)
 * 설계: docs/features/feedback/design.md §8
 *
 * 계정별 키에 저장한다. 한 기기에서 계정을 바꿔도 다음 계정에 이어지지 않는다.
 */
const storageKey = (userId: string) => `@bugie/feedback_nudge:${userId}`;

interface FeedbackNudgeContextValue {
  /** 저장값을 다 읽었는가. 읽기 전에는 점·말풍선을 그리지 않는다(깜빡임 방지) */
  ready: boolean;
  state: FeedbackNudgeState;
  /** 띄우기 직전에 부른다. 저장이 끝난 뒤 돌아온다 */
  markBubbleShown: () => Promise<void>;
  markMoreTabVisited: () => void;
  markFeedbackScreenOpened: () => void;
  markFeedbackSent: () => void;
  /**
   * 홈 말풍선이 지금 떠 있는가. 띄울지는 홈이 정하고(useFeedbackNudgeBubble),
   * 그리는 것은 탭 레이아웃이 한다 — 탭 바보다 위 층이어야 말풍선이 탭 바에 살짝 걸칠 수 있다.
   */
  bubbleVisible: boolean;
  showBubble: () => void;
  hideBubble: () => void;
}

const FeedbackNudgeContext = createContext<
  FeedbackNudgeContextValue | undefined
>(undefined);

export function FeedbackNudgeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<FeedbackNudgeState>(
    INITIAL_FEEDBACK_NUDGE_STATE
  );
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  // 비동기 저장에서 최신 상태를 쓰려고 둔다(연달아 바꿔도 앞 변경을 덮지 않게)
  const stateRef = useRef(state);

  useEffect(() => {
    setBubbleVisible(false);
    if (!userId) {
      setLoadedUserId(null);
      return;
    }
    let cancelled = false;
    AsyncStorage.getItem(storageKey(userId))
      .catch(() => null)
      .then((raw) => {
        if (cancelled) return;
        const loaded = FeedbackNudgeRules.parse(raw);
        stateRef.current = loaded;
        setState(loaded);
        setLoadedUserId(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const ready = userId !== null && loadedUserId === userId;

  const update = useCallback(
    async (patch: Partial<FeedbackNudgeState>) => {
      // 이 계정의 저장값을 읽기 전에는 쓰지 않는다(이전 계정 상태로 덮어쓰지 않게).
      // 계정이 바뀐 직후에는 loadedUserId가 이전 계정이라 ready가 false다
      if (!ready || !userId) return;
      const current = stateRef.current;
      const unchanged = (
        Object.keys(patch) as (keyof FeedbackNudgeState)[]
      ).every((key) => current[key] === patch[key]);
      if (unchanged) return;
      const next = { ...current, ...patch };
      stateRef.current = next;
      setState(next);
      try {
        await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
      } catch (e) {
        console.warn('Feedback nudge save error:', e);
      }
    },
    [userId, ready]
  );

  const markBubbleShown = useCallback(
    () => update({ bubbleShown: true }),
    [update]
  );
  const markMoreTabVisited = useCallback(() => {
    void update({ moreTabVisited: true });
  }, [update]);
  const markFeedbackScreenOpened = useCallback(() => {
    void update({ feedbackScreenOpened: true });
  }, [update]);
  const markFeedbackSent = useCallback(() => {
    void update({ feedbackSent: true });
  }, [update]);

  const showBubble = useCallback(() => setBubbleVisible(true), []);
  const hideBubble = useCallback(() => setBubbleVisible(false), []);

  const value = useMemo<FeedbackNudgeContextValue>(
    () => ({
      ready,
      state,
      markBubbleShown,
      markMoreTabVisited,
      markFeedbackScreenOpened,
      markFeedbackSent,
      bubbleVisible,
      showBubble,
      hideBubble,
    }),
    [
      ready,
      state,
      markBubbleShown,
      markMoreTabVisited,
      markFeedbackScreenOpened,
      markFeedbackSent,
      bubbleVisible,
      showBubble,
      hideBubble,
    ]
  );

  return (
    <FeedbackNudgeContext.Provider value={value}>
      {children}
    </FeedbackNudgeContext.Provider>
  );
}

export function useFeedbackNudge(): FeedbackNudgeContextValue {
  const context = useContext(FeedbackNudgeContext);
  if (context === undefined) {
    throw new Error(
      'useFeedbackNudge must be used within a FeedbackNudgeProvider'
    );
  }
  return context;
}
