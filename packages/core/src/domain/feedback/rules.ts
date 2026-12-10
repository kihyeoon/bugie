import { BusinessRuleViolationError } from '../shared/errors';
import type { FeedbackForm, FeedbackInput, FeedbackSource } from './types';

/**
 * 의견 입력값 규칙. 화면의 보내기 버튼 상태와 저장 전 검증이 같은 규칙을 쓴다.
 * DB check 제약(supabase/migrations/20261210000001_feedback.sql)과 값이 같아야 한다.
 */
export class FeedbackRules {
  static readonly MESSAGE_MAX_LENGTH = 1000;
  static readonly EMAIL_MAX_LENGTH = 254;

  /** 오타 정도만 잡는다. 엄밀한 RFC 검사는 하지 않는다 */
  private static readonly EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /** 애플 로그인 "이메일 가리기" 주소. 본인도 모르는 주소라 미리 채우지 않는다 */
  private static readonly APPLE_PRIVATE_RELAY_SUFFIX = '@privaterelay.appleid.com';

  static normalize(input: FeedbackInput): FeedbackInput {
    return {
      ...input,
      message: input.message.trim(),
      contactEmail: FeedbackRules.normalizeEmail(input.contactEmail ?? ''),
    };
  }

  static validate(input: FeedbackInput): void {
    if (!FeedbackRules.isValidMessage(input.message)) {
      throw new BusinessRuleViolationError(
        `의견은 1자 이상 ${FeedbackRules.MESSAGE_MAX_LENGTH}자 이하로 적어 주세요.`
      );
    }
    if (input.contactEmail !== null && !FeedbackRules.isValidEmail(input.contactEmail)) {
      throw new BusinessRuleViolationError('이메일 주소를 다시 확인해 주세요');
    }
  }

  static isValidEmail(value: string): boolean {
    return (
      value.length <= FeedbackRules.EMAIL_MAX_LENGTH && FeedbackRules.EMAIL_PATTERN.test(value)
    );
  }

  /** 보내기 버튼을 누를 수 있는가 */
  static isSendable(form: FeedbackForm): boolean {
    const email = FeedbackRules.normalizeEmail(form.contactEmail);
    return (
      FeedbackRules.isValidMessage(form.message.trim()) &&
      (email === null || FeedbackRules.isValidEmail(email))
    );
  }

  /** 답장 받을 이메일 입력란의 처음 값 */
  static prefillContactEmail(accountEmail: string | null | undefined): string | null {
    if (!accountEmail) {
      return null;
    }
    if (accountEmail.toLowerCase().endsWith(FeedbackRules.APPLE_PRIVATE_RELAY_SUFFIX)) {
      return null;
    }
    return accountEmail;
  }

  /** 라우트 파라미터를 경로로 읽는다. 모르는 값은 메뉴로 본다 */
  static parseSource(value: unknown): FeedbackSource {
    return value === 'nudge' ? 'nudge' : 'menu';
  }

  private static isValidMessage(trimmed: string): boolean {
    return trimmed.length >= 1 && trimmed.length <= FeedbackRules.MESSAGE_MAX_LENGTH;
  }

  private static normalizeEmail(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
