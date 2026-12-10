import type { SupabaseClient } from '@supabase/supabase-js';
import {
  FeedbackRateLimitError,
  type FeedbackInput,
  type FeedbackRepository,
} from '../../../domain/feedback/types';

/** DB 트리거 feedback_enforce_rate_limit이 던지는 오류 */
const RATE_LIMIT_ERROR = { code: 'P0001', message: 'feedback_rate_limited' } as const;

export class SupabaseFeedbackRepository implements FeedbackRepository {
  constructor(private supabase: SupabaseClient) {}

  async create(input: FeedbackInput): Promise<void> {
    // 열 단위 GRANT(insert만)라 .select()를 붙이면 42501이 난다. 배열이 아니라 객체 하나로 넣는다.
    const { error } = await this.supabase.from('feedback').insert({
      message: input.message,
      contact_email: input.contactEmail,
      platform: input.platform,
      app_version: input.appVersion,
      os_version: input.osVersion,
      source: input.source,
    });

    if (!error) {
      return;
    }
    if (error.code === RATE_LIMIT_ERROR.code && error.message === RATE_LIMIT_ERROR.message) {
      throw new FeedbackRateLimitError();
    }
    throw error;
  }
}
