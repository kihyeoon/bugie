import { useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router/react-navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FeedbackNudgeRules } from '@repo/core';
import { useFeedbackNudge } from '@/contexts/FeedbackNudgeContext';
import { useLedger } from '@/contexts/LedgerContext';
import { useServices } from '@/contexts/ServiceContext';
import { queryKeys } from '@/utils/queryClient';

/** 홈이 자리 잡을 틈. 스플래시·캘린더가 움직이는 동안 함께 나타나지 않게 한다 */
const SHOW_DELAY_MS = 1500;

/**
 * 홈의 의견 보내기 말풍선을 띄울지 정한다. 한 번 보이면 끝이다.
 * 그리기는 탭 레이아웃이 컨텍스트의 bubbleVisible을 보고 한다.
 * 설계: docs/features/feedback/design.md §8.3~8.4
 *
 * @param enabled 홈이 정상 화면으로 그려졌고 보이는 달 데이터를 다 받았는가(가계부 없음·오류·불러오는 중이면 false)
 * @param hasTransactionsInView 캘린더에 보이는 달에 거래가 있는가. 바뀔 때마다 다시 판정한다.
 *   보이는 달이 비었으면 가계부에 거래가 하나라도 있는지 따로 한 번 조회한다.
 */
export function useFeedbackNudgeBubble(
  enabled: boolean,
  hasTransactionsInView: boolean
) {
  const nudge = useFeedbackNudge();
  const { markBubbleShown, showBubble, hideBubble } = nudge;
  // 포커스는 state가 아니라 ref로만 본다 — 탭을 오갈 때마다 홈 전체를 다시 그리지 않게
  const focusedRef = useRef(false);

  const hasEarlierTransactions = useLedgerHasTransactions(
    enabled &&
      !hasTransactionsInView &&
      nudge.ready &&
      FeedbackNudgeRules.isBubblePending(nudge.state)
  );

  const shouldShow =
    enabled &&
    nudge.ready &&
    FeedbackNudgeRules.shouldShowBubble(nudge.state, {
      hasTransactions: hasTransactionsInView || hasEarlierTransactions,
    });

  // 다른 탭·화면으로 가면 닫는다. 이미 "봤음"으로 저장돼 다시 뜨지 않는다.
  // 띄우는 타이머와 따로 둔다 — 같이 두면 저장 직후 조건이 바뀔 때 정리 함수가 막 띄운 말풍선을 닫는다
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      return () => {
        focusedRef.current = false;
        hideBubble();
      };
    }, [hideBubble])
  );

  // 포커스된 동안에만 돌고, 조건이 바뀌면 다시 돈다
  useFocusEffect(
    useCallback(() => {
      if (!shouldShow) return;
      const timer = setTimeout(() => {
        // 저장을 먼저 한다 — 보는 도중 앱이 꺼져도 다시 조르지 않는다.
        // 저장하면 shouldShow가 false로 바뀌어 이 effect가 정리되므로, 정리 여부가 아니라 포커스로만 판단한다.
        void markBubbleShown().then(() => {
          if (focusedRef.current) showBubble();
        });
      }, SHOW_DELAY_MS);
      return () => clearTimeout(timer);
    }, [shouldShow, markBubbleShown, showBubble])
  );
}

/**
 * 지금 가계부에 거래가 하나라도 있는가. 보이는 달이 비었을 때만 부른다 —
 * 대부분은 보이는 달로 판정이 끝나서 요청이 나가지 않는다.
 */
function useLedgerHasTransactions(enabled: boolean): boolean {
  const { currentLedger } = useLedger();
  const { transactionService } = useServices();
  const queryClient = useQueryClient();
  const ledgerId = currentLedger?.id;
  const queryEnabled = enabled && !!ledgerId;

  const { data, refetch } = useQuery({
    queryKey: queryKeys.transactions.any(ledgerId),
    queryFn: () => transactionService.hasAnyTransaction(ledgerId!),
    enabled: queryEnabled,
  });

  // 거래를 바꾸면 이 값은 낡았다고 표시만 된다(invalidateTransactionLists). 홈은 떠 있는 채라
  // 다시 받지 않으므로, 돌아올 때 낡았으면 받는다(예: 빈 가계부에 지난달 거래를 처음 기록)
  useFocusEffect(
    useCallback(() => {
      const state = queryClient.getQueryState(
        queryKeys.transactions.any(ledgerId)
      );
      if (queryEnabled && state?.isInvalidated) void refetch();
    }, [queryEnabled, ledgerId, queryClient, refetch])
  );

  return data ?? false;
}
