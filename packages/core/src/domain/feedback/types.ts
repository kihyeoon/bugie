import { DomainError } from '../shared/errors';

/**
 * 의견 보내기
 * 설계: docs/features/feedback/design.md
 */
export type FeedbackPlatform = 'ios' | 'android' | 'web';

/** 의견이 들어온 경로. 더보기 메뉴 또는 홈 말풍선 */
export type FeedbackSource = 'menu' | 'nudge';

export interface FeedbackInput {
  message: string;
  /** 답장 받을 이메일. 없으면 답장 없이 보낸다 */
  contactEmail: string | null;
  platform: FeedbackPlatform;
  appVersion: string;
  osVersion: string | null;
  source: FeedbackSource;
}

/** 화면 입력란 값 그대로(정리 전) */
export interface FeedbackForm {
  message: string;
  contactEmail: string;
}

export interface FeedbackRepository {
  create(input: FeedbackInput): Promise<void>;
}

/** 한 사람당 24시간 보내기 제한에 걸림 */
export class FeedbackRateLimitError extends DomainError {
  constructor() {
    super('보내기 제한에 걸렸습니다');
    this.name = 'FeedbackRateLimitError';
  }
}
