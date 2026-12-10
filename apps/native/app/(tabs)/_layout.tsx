import { Tabs, Redirect, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { HapticTab } from '@/components/HapticTab';
import { CustomTabBarButton } from '@/components/CustomTabBarButton';
import { IconSymbol } from '@/components/ui/IconSymbol';
import TabBarBackground from '@/components/ui/TabBarBackground';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useAuth } from '@/contexts/AuthContext';
import { useFeedbackNudge } from '@/contexts/FeedbackNudgeContext';
import { FeedbackNudgeBubble } from '@/components/feedback/FeedbackNudgeBubble';
import { FeedbackNudgeRules } from '@repo/core';

const TAB_BAR_HEIGHT = Platform.select({ ios: 80, default: 60 });
/** 말풍선 카드가 탭 바 윗선 아래로 들어오는 길이. 걸쳐 있어야 꼬리가 탭 안쪽까지 내려가 더보기를 가리킨다 */
const BUBBLE_INTO_TAB_BAR = 4;

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const { user } = useAuth();
  const router = useRouter();
  const nudge = useFeedbackNudge();
  const { hideBubble } = nudge;
  // 저장값을 읽기 전에는 그리지 않는다(깜빡임 방지)
  const showMoreDot =
    nudge.ready && FeedbackNudgeRules.shouldShowTabDot(nudge.state);

  const handleBubblePress = useCallback(() => {
    hideBubble();
    router.push('/feedback?source=nudge');
  }, [hideBubble, router]);

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
          tabBarInactiveTintColor:
            Colors[colorScheme ?? 'light'].tabIconDefault,
          headerShown: false,
          tabBarButton: HapticTab,
          tabBarBackground: TabBarBackground,
          tabBarStyle: Platform.select({
            ios: {
              backgroundColor: Colors[colorScheme ?? 'light'].background,
              borderTopWidth: 1,
              borderTopColor: Colors[colorScheme ?? 'light'].border,
              paddingTop: 4,
              height: TAB_BAR_HEIGHT,
            },
            default: {
              backgroundColor: Colors[colorScheme ?? 'light'].background,
              borderTopWidth: 1,
              borderTopColor: Colors[colorScheme ?? 'light'].border,
              height: TAB_BAR_HEIGHT,
              paddingTop: 8,
              paddingBottom: 8,
            },
          }),
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '500',
            letterSpacing: -0.2,
            marginTop: 2,
          },
          tabBarIconStyle: {
            marginTop: 0,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: '홈',
            headerTitle: '홈',
            tabBarIcon: ({ color }) => (
              <IconSymbol size={28} name="house.fill" color={color} />
            ),
          }}
        />
        {/* 리포트 탭은 Phase 2에서 구현 예정
      <Tabs.Screen
        name="reports"
        options={{
          title: '리포트',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="chart.pie.fill" color={color} />
          ),
        }}
      />
      */}
        <Tabs.Screen
          name="add"
          options={{
            title: '',
            tabBarIcon: ({ color }) => (
              <IconSymbol size={28} name="plus" color={color} />
            ),
            tabBarButton: CustomTabBarButton,
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: '더보기',
            tabBarAccessibilityLabel: showMoreDot
              ? '더보기, 새 소식'
              : '더보기',
            tabBarIcon: ({ color }) => (
              <View>
                <IconSymbol size={28} name="ellipsis" color={color} />
                {showMoreDot && (
                  <View
                    style={[
                      styles.newDot,
                      { backgroundColor: Colors[colorScheme ?? 'light'].badge },
                    ]}
                  />
                )}
              </View>
            ),
          }}
        />
      </Tabs>

      {/* 홈이 띄우기로 정하면 여기서 그린다. 탭 바보다 위 층이라 탭 바에 걸칠 수 있다(design.md §8.2) */}
      {nudge.bubbleVisible && (
        <FeedbackNudgeBubble
          bottom={TAB_BAR_HEIGHT - BUBBLE_INTO_TAB_BAR}
          onPress={handleBubblePress}
          onClose={hideBubble}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // 의견 보내기 알리기(docs/features/feedback/design.md §8.1)
  newDot: {
    position: 'absolute',
    top: 0,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
