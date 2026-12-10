import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Typography } from '@/components/ui/Typography';
import { IconSymbol } from '@/components/ui/IconSymbol';

const SIDE_MARGIN = 16;
const CARD_RADIUS = 18;
/** 꼬리는 45도 돌린 사각형의 아래 절반만 보인다. 끝 모서리를 둥글려 뾰족하지 않게 한다 */
const TAIL_SQUARE = 16;
const TAIL_TIP_RADIUS = 4;
const TAIL_DEPTH = TAIL_SQUARE / Math.SQRT2;
const TAIL_BOX_WIDTH = TAIL_SQUARE * Math.SQRT2;
/** 몸통과 꼬리가 같이 쓰는 그림자. 꼬리만 다르면 꼬리가 더 짙거나 옅어 보인다 */
const BUBBLE_SHADOW = {
  shadowOpacity: 0.14,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 8,
} as const;
const BUBBLE_SHADOW_OPACITY_DARK = 0.45;
/** 꼬리 그림자가 잘리지 않도록 자르는 상자를 이만큼 넓힌다(그림자 반경 + 아래로 밀린 거리보다 크게) */
const TAIL_SHADOW_ROOM =
  BUBBLE_SHADOW.shadowRadius + BUBBLE_SHADOW.shadowOffset.height + 2;
/** 홈·＋·더보기 세 탭이 같은 폭이라 더보기 아이콘 가운데는 화면 폭의 5/6이다 */
const MORE_TAB_CENTER_RATIO = 5 / 6;
const BLUR_INTENSITY = 60;

interface FeedbackNudgeBubbleProps {
  /** 화면 아래 끝에서 카드 아랫선까지. 탭 바 높이보다 조금 작게 주면 탭 바에 걸친다 */
  bottom: number;
  onPress: () => void;
  onClose: () => void;
}

/**
 * 탭 바에 살짝 걸쳐 뜨는 의견 보내기 말풍선. 꼬리가 더보기 탭을 가리킨다.
 * 설계: docs/features/feedback/design.md §8.2
 *
 * 탭 레이아웃이 탭 바 위 층에 absolute로 둔다. 뒤를 덮지 않아 홈과 탭 바는 그대로 쓸 수 있다.
 */
export function FeedbackNudgeBubble({
  bottom,
  onPress,
  onClose,
}: FeedbackNudgeBubbleProps) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const isDark = colorScheme === 'dark';
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // iPad에서는 탭 항목이 가운데로 모여 5/6 위치가 맞지 않는다 → 꼬리를 그리지 않는다
  const showTail = !(Platform.OS === 'ios' && Platform.isPad);
  const tailLeft =
    width * MORE_TAB_CENTER_RATIO -
    SIDE_MARGIN -
    TAIL_BOX_WIDTH / 2 -
    TAIL_SHADOW_ROOM;

  // 카드와 꼬리가 같은 유리(흐림 + 옅은 파랑)여야 이음매 없이 한 덩어리로 보인다
  const glass = (
    <>
      <BlurView
        intensity={BLUR_INTENSITY}
        tint={isDark ? 'systemMaterialDark' : 'systemMaterialLight'}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.nudgeBubble },
        ]}
      />
    </>
  );

  return (
    <Animated.View
      entering={(reduceMotion ? FadeIn : FadeInUp).duration(200)}
      exiting={FadeOut.duration(150)}
      style={[styles.container, { bottom }]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.shadow,
          { shadowColor: colors.shadow },
          isDark && styles.shadowDark,
        ]}
      >
        <View style={styles.card}>
          {glass}
          <Pressable
            onPress={onPress}
            style={styles.body}
            accessibilityRole="button"
            accessibilityLabel="의견 보내기. 불편한 점이나 바라는 점이 있으신가요?"
          >
            <IconSymbol name="envelope.fill" size={20} color={colors.tint} />
            {/* 한 줄로 가볍게. 자세한 안내는 의견 화면에서 한다 */}
            <Typography
              variant="body1"
              weight="600"
              style={styles.title}
              lineBreakStrategyIOS="hangul-word"
            >
              불편한 점이나 바라는 점이 있으신가요?
            </Typography>
          </Pressable>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel="닫기"
          >
            <IconSymbol name="xmark" size={14} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
      {showTail && (
        // 카드 아랫선 밑만 보이게 잘라 카드와 겹치지 않는다(겹치면 반투명이 두 번 칠해져 진해진다).
        // 몸통 그림자는 잘라내기에 함께 잘리므로 꼬리에도 같은 그림자를 따로 준다
        <View
          style={[styles.tailClip, { left: tailLeft }]}
          pointerEvents="none"
        >
          <View
            style={[
              styles.tail,
              styles.tailShadow,
              { shadowColor: colors.shadow },
              isDark && styles.shadowDark,
            ]}
          >
            <View style={styles.tailGlass}>{glass}</View>
          </View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: SIDE_MARGIN,
    right: SIDE_MARGIN,
  },
  shadow: {
    borderRadius: CARD_RADIUS,
    ...BUBBLE_SHADOW,
  },
  shadowDark: {
    shadowOpacity: BUBBLE_SHADOW_OPACITY_DARK,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    paddingLeft: 16,
    paddingRight: 8,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  title: {
    flex: 1,
  },
  close: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tailClip: {
    position: 'absolute',
    top: '100%',
    width: TAIL_BOX_WIDTH + TAIL_SHADOW_ROOM * 2,
    height: TAIL_DEPTH + TAIL_SHADOW_ROOM,
    overflow: 'hidden',
  },
  // 그림자는 잘라내기(overflow: hidden)가 없는 바깥에, 유리는 둥근 끝으로 잘리는 안쪽에 둔다
  tail: {
    position: 'absolute',
    top: -TAIL_SQUARE / 2,
    left: TAIL_SHADOW_ROOM + (TAIL_BOX_WIDTH - TAIL_SQUARE) / 2,
    width: TAIL_SQUARE,
    height: TAIL_SQUARE,
    // 45도 돌리면 오른쪽 아래 모서리가 꼬리 끝이 된다
    borderBottomRightRadius: TAIL_TIP_RADIUS,
    transform: [{ rotate: '45deg' }],
  },
  tailShadow: BUBBLE_SHADOW,
  tailGlass: {
    ...StyleSheet.absoluteFill,
    borderBottomRightRadius: TAIL_TIP_RADIUS,
    overflow: 'hidden',
  },
});
