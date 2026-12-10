/**
 * @repo/core - 비즈니스 로직과 도메인 레이어를 포함하는 코어 패키지
 */

// 도메인 레이어 Export
// 도메인 타입
export * from './domain/shared/types';
export * from './domain/shared/errors';
export * from './domain/auth/types';
export * from './domain/ledger/types';
export * from './domain/transaction/types';
export * from './domain/payment-method/types';
export * from './domain/profile/types';
export * from './domain/app-version/types';
export * from './domain/feedback/types';

// 도메인 규칙
export {
  LedgerRules,
  LedgerMemberRules,
  CategoryRules,
} from './domain/ledger/rules';
export { TransactionRules } from './domain/transaction/rules';
export {
  normalizeKeyword,
  memoMatchSnippet,
} from './domain/transaction/search';
export { PaymentMethodRules } from './domain/payment-method/rules';
export { ProfileRules } from './domain/profile/rules';
export { AppVersionRules } from './domain/app-version/rules';
export { FeedbackRules } from './domain/feedback/rules';
export {
  ReviewRequestRules,
  INITIAL_REVIEW_REQUEST_STATE,
  type ReviewRequestState,
} from './domain/review-request/rules';
export {
  FeedbackNudgeRules,
  INITIAL_FEEDBACK_NUDGE_STATE,
  type FeedbackNudgeState,
} from './domain/feedback-nudge/rules';

// 도메인 상수
export { DELETE_ACCOUNT } from './domain/profile/constants';

// 도메인 유틸리티
export {
  formatLocalDate,
  parseLocalDate,
  isCurrencyCode,
  toCurrencyCode,
} from './domain/shared/utils';

// 애플리케이션 레이어 Export
// 입력 타입
export type {
  CreateLedgerInput,
  UpdateLedgerInput,
  InviteMemberInput,
  CreateInviteInput,
  DeleteCategoryResult,
} from './application/ledger/types';

export type {
  CreateTransactionInput,
  UpdateTransactionInput,
  TransactionFilterInput,
  TransactionSearchInput,
} from './application/transaction/types';

export type {
  CreatePaymentMethodInput,
  UpdatePaymentMethodInput,
} from './application/payment-method/types';

export type {
  UpdateProfileInput,
  DeleteAccountInput,
  ProfileDetail,
} from './application/profile/types';

// UI/응답 타입
export type {
  LedgerWithMembers,
  LedgerDetail,
  CategoryDetail,
  TransactionWithDetails,
  CalendarDayData,
  CalendarData,
  CategorySummary,
  DailySummary,
} from './shared/types';

// 서비스 팩토리 함수
import type { SupabaseClient } from '@supabase/supabase-js';
import { LedgerService } from './application/ledger/LedgerService';
import { TransactionService } from './application/transaction/TransactionService';
import { PaymentMethodService } from './application/payment-method/PaymentMethodService';
import { ProfileService } from './application/profile/ProfileService';
import { AppVersionService } from './application/app-version/AppVersionService';
import { FeedbackService } from './application/feedback/FeedbackService';

// Infrastructure imports
import {
  LedgerRepository,
  LedgerMemberRepository,
  CategoryRepository,
} from './infrastructure/supabase/repositories/LedgerRepository';
import { TransactionRepository } from './infrastructure/supabase/repositories/TransactionRepository';
import { TransactionViewRepository } from './infrastructure/supabase/repositories/TransactionViewRepository';
import { SupabasePaymentMethodRepository } from './infrastructure/supabase/repositories/SupabasePaymentMethodRepository';
import { SupabaseAuthService } from './infrastructure/supabase/auth/SupabaseAuthService';
import { SupabaseProfileRepository } from './infrastructure/supabase/profile/SupabaseProfileRepository';
import { SupabaseAppVersionPolicyRepository } from './infrastructure/supabase/app-version/SupabaseAppVersionPolicyRepository';
import { SupabaseFeedbackRepository } from './infrastructure/supabase/feedback/SupabaseFeedbackRepository';

export function createLedgerService(supabase: SupabaseClient): LedgerService {
  const ledgerRepo = new LedgerRepository(supabase);
  const memberRepo = new LedgerMemberRepository(supabase);
  const categoryRepo = new CategoryRepository(supabase);
  const authService = new SupabaseAuthService(supabase);
  const transactionRepo = new TransactionRepository(supabase);

  return new LedgerService(
    ledgerRepo,
    memberRepo,
    categoryRepo,
    authService,
    transactionRepo
  );
}

export function createTransactionService(
  supabase: SupabaseClient
): TransactionService {
  const transactionRepo = new TransactionRepository(supabase);
  const transactionViewRepo = new TransactionViewRepository(supabase);
  const memberRepo = new LedgerMemberRepository(supabase);
  const authService = new SupabaseAuthService(supabase);

  return new TransactionService(
    transactionRepo,
    memberRepo,
    authService,
    transactionViewRepo
  );
}

export function createPaymentMethodService(
  supabase: SupabaseClient
): PaymentMethodService {
  const paymentMethodRepo = new SupabasePaymentMethodRepository(supabase);
  const memberRepo = new LedgerMemberRepository(supabase);
  const authService = new SupabaseAuthService(supabase);

  return new PaymentMethodService(paymentMethodRepo, memberRepo, authService);
}

export function createProfileService(supabase: SupabaseClient): ProfileService {
  const profileRepo = new SupabaseProfileRepository(supabase);
  const ledgerRepo = new LedgerRepository(supabase);
  const authService = new SupabaseAuthService(supabase);
  const ledgerMemberRepo = new LedgerMemberRepository(supabase);

  return new ProfileService(
    profileRepo,
    ledgerRepo,
    authService,
    ledgerMemberRepo
  );
}

export function createAppVersionService(
  supabase: SupabaseClient
): AppVersionService {
  return new AppVersionService(new SupabaseAppVersionPolicyRepository(supabase));
}

export function createFeedbackService(supabase: SupabaseClient): FeedbackService {
  return new FeedbackService(new SupabaseFeedbackRepository(supabase));
}

// 서비스 클래스 Export (타입용)
export type {
  LedgerService,
  TransactionService,
  PaymentMethodService,
  ProfileService,
  AppVersionService,
  FeedbackService,
};

// 권한 관리 서비스 Export
export { PermissionService } from './application/permission/PermissionService';

// AuthService Export (네이티브 앱에서 사용)
export { SupabaseAuthService } from './infrastructure/supabase/auth/SupabaseAuthService';
