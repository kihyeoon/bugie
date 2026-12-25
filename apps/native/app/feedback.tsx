import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BusinessRuleViolationError,
  FeedbackRateLimitError,
  FeedbackRules,
  type FeedbackPlatform,
} from '@repo/core';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Typography } from '@/components/ui/Typography';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/shared/ScreenHeader';
import { useServices } from '@/contexts/ServiceContext';
import { useFeedbackNudge } from '@/contexts/FeedbackNudgeContext';

const APP_VERSION = Constants.expoConfig?.version ?? 'unknown';
// 안드로이드의 Platform.Version은 API 레벨(36)이라 사용자가 아는 버전(16)을 따로 읽는다
const OS_VERSION =
  Platform.OS === 'android'
    ? Platform.constants.Release
    : String(Platform.Version);
const OS_LABEL = Platform.OS === 'ios' ? 'iOS' : 'Android';
/**
 * 답장 이메일은 지금 받지 않는다 — "답장 드릴게요"가 부담스러워 입력란을 뺐다(design.md §4.2).
 * 저장 칸(contact_email)과 검사 규칙(FeedbackRules)은 그대로 두었다. 다시 받을 때 입력란만 되살리면 된다.
 */
const NO_CONTACT_EMAIL = null;

/**
 * 의견 보내기
 * 설계: docs/features/feedback/design.md §4
 *
 * 더보기 메뉴(source=menu) 또는 홈 말풍선(source=nudge)에서 들어온다.
 */
export default function FeedbackScreen() {
  const { source: sourceParam } = useLocalSearchParams<{ source?: string }>();
  const source = FeedbackRules.parseSource(sourceParam);
  const navigation = useNavigation();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { feedbackService } = useServices();
  const { markFeedbackScreenOpened, markFeedbackSent } = useFeedbackNudge();
  const insets = useSafeAreaInsets();

  // 한 번 열면 더보기의 의견 보내기 행 점을 지운다(design.md §8.1).
  // 저장값을 다 읽으면 함수가 새로 만들어져 다시 불린다
  useEffect(() => {
    markFeedbackScreenOpened();
  }, [markFeedbackScreenOpened]);

  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const canSend =
    FeedbackRules.isSendable({ message, contactEmail: '' }) && !isSending;
  const hasDraft = message.trim().length > 0;

  // 헤더 뒤로가기와 가장자리 스와이프 모두 여기를 거친다
  usePreventRemove(hasDraft && !submitted, ({ data }) => {
    Alert.alert('그만 쓰고 나갈까요?', '나가면 적은 내용이 사라져요.', [
      { text: '계속 쓰기', style: 'cancel' },
      {
        text: '나가기',
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  const handleSend = async () => {
    if (!canSend) return;

    setIsSending(true);
    try {
      await feedbackService.send({
        message,
        contactEmail: NO_CONTACT_EMAIL,
        platform: Platform.OS as FeedbackPlatform,
        appVersion: APP_VERSION,
        osVersion: OS_VERSION,
        source,
      });
      setSubmitted(true);
      markFeedbackSent();
      // [확인]을 누를 때는 이미 다시 렌더돼 나가기 막기가 풀려 있다
      Alert.alert(
        '의견을 보냈어요',
        '보내 주셔서 감사합니다. 꼼꼼히 읽어 볼게요.',
        [
          {
            text: '확인',
            // 딥 링크로 바로 열려 뒤에 화면이 없으면 더보기로 보낸다
            onPress: () =>
              router.canGoBack()
                ? router.back()
                : router.replace('/(tabs)/more'),
          },
        ]
      );
    } catch (error) {
      if (error instanceof FeedbackRateLimitError) {
        Alert.alert(
          '지금은 더 보낼 수 없어요',
          '하루에 10건까지 보낼 수 있어요. 조금 뒤에 다시 보내 주세요.'
        );
      } else if (error instanceof BusinessRuleViolationError) {
        Alert.alert('보내지 못했어요', error.message);
      } else {
        console.warn('Feedback send error:', error);
        Alert.alert(
          '보내지 못했어요',
          '인터넷 연결을 확인한 뒤 다시 보내 주세요.'
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.backgroundSecondary },
      ]}
    >
      <ScreenHeader
        title="의견 보내기"
        background={colors.backgroundSecondary}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        // 키보드가 올라오면 아래 안전 영역은 키보드에 가려지므로 그만큼 덜 밀어 올린다
        keyboardVerticalOffset={-insets.bottom}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 한글은 기본이 글자 단위 줄바꿈이라 "보내 주/신"처럼 끊긴다 → 어절 단위로 */}
          <Typography
            variant="body1"
            color="secondary"
            lineBreakStrategyIOS="hangul-word"
          >
            불편했던 점이나 있었으면 하는 기능을 알려 주세요.{'\n'}
            서비스 개선에 소중히 참고할게요.
          </Typography>

          <View>
            <TextInput
              style={[
                styles.messageInput,
                {
                  backgroundColor: colors.background,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
              value={message}
              onChangeText={setMessage}
              multiline
              textAlignVertical="top"
              maxLength={FeedbackRules.MESSAGE_MAX_LENGTH}
              autoFocus
              editable={!isSending}
              accessibilityLabel="의견"
            />
            <Typography
              variant="caption"
              color="secondary"
              align="right"
              style={styles.counter}
            >
              {message.length}/{FeedbackRules.MESSAGE_MAX_LENGTH}
            </Typography>
          </View>

          <Typography variant="caption" color="secondary">
            앱 버전 {APP_VERSION}, {OS_LABEL} {OS_VERSION}도 같이 보내요.
          </Typography>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
          <Button
            variant="primary"
            size="large"
            fullWidth
            loading={isSending}
            disabled={!canSend}
            onPress={handleSend}
          >
            보내기
          </Button>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 20,
  },
  messageInput: {
    minHeight: 160,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  counter: {
    marginTop: 6,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
});
