import type { FeedbackInput, FeedbackRepository } from '../../domain/feedback/types';
import { FeedbackRules } from '../../domain/feedback/rules';

/**
 * 의견 보내기
 * 실패하면 BusinessRuleViolationError(입력값), FeedbackRateLimitError(보내기 제한), 그 밖의 오류(네트워크 등)를 던진다.
 */
export class FeedbackService {
  constructor(private feedbackRepo: FeedbackRepository) {}

  async send(input: FeedbackInput): Promise<void> {
    const normalized = FeedbackRules.normalize(input);
    FeedbackRules.validate(normalized);
    await this.feedbackRepo.create(normalized);
  }
}
