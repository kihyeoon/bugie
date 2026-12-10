import type {
  CreateTransactionInput,
  UpdateTransactionInput,
  TransactionFilterInput,
  TransactionSearchInput,
} from './types';
import type {
  TransactionWithDetails,
  CategorySummary,
} from '../../shared/types';
import type {
  MonthlySummary,
  TransactionFilter,
  TransactionRepository,
} from '../../domain/transaction/types';
import type { LedgerMemberRepository } from '../../domain/ledger/types';
import type { AuthService } from '../../domain/auth/types';
import { TransactionRules } from '../../domain/transaction/rules';
import { TransactionViewRepository } from '../../infrastructure/supabase/repositories/TransactionViewRepository';
import { UnauthorizedError, NotFoundError } from '../../domain/shared/errors';
import { formatLocalDate, parseLocalDate } from '../../domain/shared/utils';
import { PermissionService } from '../permission/PermissionService';

export class TransactionService {
  constructor(
    private transactionRepo: TransactionRepository,
    private memberRepo: LedgerMemberRepository,
    private authService: AuthService,
    private transactionViewRepo: TransactionViewRepository // For UI data access
  ) {}

  /**
   * 거래 내역 조회
   */
  async getTransactions(
    filter: TransactionFilterInput
  ): Promise<{ data: TransactionWithDetails[]; count: number | null }> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      filter.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    // Convert to domain filter
    const domainFilter: TransactionFilter = {
      ledgerId: filter.ledgerId,
      startDate: filter.startDate
        ? parseLocalDate(filter.startDate)
        : undefined,
      endDate: filter.endDate ? parseLocalDate(filter.endDate) : undefined,
      type: filter.type,
      categoryId: filter.categoryId,
      memberId: filter.memberId,
      limit: filter.limit,
      offset: filter.offset,
    };

    // Use view data for UI
    const result = await this.transactionViewRepo.findWithDetails(domainFilter);

    return {
      data: result.data,
      count: result.total,
    };
  }

  /**
   * 거래 검색 (제목·메모 부분 일치, 최신순)
   */
  async searchTransactions(
    input: TransactionSearchInput
  ): Promise<TransactionWithDetails[]> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    const member = await this.memberRepo.findByLedgerAndUser(
      input.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    return this.transactionViewRepo.search(
      input.ledgerId,
      input.keyword,
      input.limit
    );
  }

  /**
   * 특정 거래 상세 조회
   */
  async getTransaction(transactionId: string): Promise<TransactionWithDetails> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 거래 조회
    const transaction = await this.transactionRepo.findById(transactionId);
    if (!transaction || transaction.isDeleted) {
      throw new NotFoundError('거래를 찾을 수 없습니다.');
    }

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      transaction.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    // Get detailed view data
    const detailed =
      await this.transactionViewRepo.findByIdWithDetails(transactionId);
    if (!detailed) {
      throw new NotFoundError('거래 상세 정보를 찾을 수 없습니다.');
    }

    return detailed;
  }

  /**
   * 새 거래 생성
   */
  async createTransaction(input: CreateTransactionInput): Promise<string> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      input.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    // PermissionService로 권한 체크
    if (!PermissionService.canDo('createTransaction', member.role)) {
      throw new UnauthorizedError('거래를 생성할 권한이 없습니다.');
    }

    // 도메인 규칙으로 거래 생성 (ID 없이)
    const transaction = TransactionRules.createTransaction({
      ledgerId: input.ledgerId,
      categoryId: input.categoryId,
      createdBy: currentUser.id,
      paidBy: input.paidBy ?? currentUser.id,
      paymentMethodId: input.paymentMethodId,
      amount: input.amount,
      type: input.type,
      title: input.title,
      description: input.description,
      transactionDate: input.transactionDate
        ? parseLocalDate(input.transactionDate)
        : undefined,
    });

    // DB에서 ID 자동 생성하여 저장
    const transactionId = await this.transactionRepo.create(transaction);

    // Return generated transaction ID
    return transactionId;
  }

  /**
   * 거래 수정
   */
  async updateTransaction(
    transactionId: string,
    input: UpdateTransactionInput
  ): Promise<void> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 기존 거래 조회
    const transaction = await this.transactionRepo.findById(transactionId);
    if (!transaction || transaction.isDeleted) {
      throw new NotFoundError('거래를 찾을 수 없습니다.');
    }

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      transaction.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    // PermissionService로 권한 체크
    if (!PermissionService.canDo('updateTransaction', member.role)) {
      throw new UnauthorizedError('거래를 수정할 권한이 없습니다.');
    }

    // 업데이트
    const updatedTransaction = TransactionRules.updateTransaction(transaction, {
      id: transactionId,
      categoryId: input.categoryId,
      paidBy: input.paidBy,
      paymentMethodId: input.paymentMethodId,
      amount: input.amount,
      type: input.type,
      title: input.title,
      description: input.description,
      transactionDate: input.transactionDate
        ? parseLocalDate(input.transactionDate)
        : undefined,
    });

    await this.transactionRepo.update(updatedTransaction);
  }

  /**
   * 거래 삭제 (Soft Delete)
   */
  async deleteTransaction(transactionId: string): Promise<void> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 기존 거래 조회
    const transaction = await this.transactionRepo.findById(transactionId);
    if (!transaction || transaction.isDeleted) {
      throw new NotFoundError('거래를 찾을 수 없습니다.');
    }

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      transaction.ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    // PermissionService로 권한 체크
    if (!PermissionService.canDo('deleteTransaction', member.role)) {
      throw new UnauthorizedError('거래를 삭제할 권한이 없습니다.');
    }

    await this.transactionRepo.delete(transactionId);
  }

  /**
   * 월별 요약 정보 조회
   */
  async getMonthlySummary(
    ledgerId: string,
    year: number,
    month: number,
    memberId?: string
  ): Promise<MonthlySummary> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    return await this.transactionRepo.getMonthlySummary(
      ledgerId,
      year,
      month,
      memberId
    );
  }

  /**
   * 캘린더용 월별 요약 (일별 합계만)
   */
  async getCalendarSummary(
    ledgerId: string,
    year: number,
    month: number,
    memberId?: string
  ): Promise<{
    dailySummary: Record<string, { income: number; expense: number }>;
    monthlyTotal: { income: number; expense: number; balance: number };
  }> {
    const summary = await this.getMonthlySummary(
      ledgerId,
      year,
      month,
      memberId
    );

    // Convert dailySummaries array back to object format for calendar UI
    const dailySummary: Record<string, { income: number; expense: number }> =
      {};
    summary.dailySummaries.forEach((day) => {
      const dateStr = formatLocalDate(day.date);
      dailySummary[dateStr] = {
        income: day.income,
        expense: day.expense,
      };
    });

    return {
      dailySummary,
      monthlyTotal: {
        income: summary.totalIncome,
        expense: summary.totalExpense,
        balance: summary.netAmount,
      },
    };
  }

  /**
   * 카테고리별 월별 집계
   */
  async getCategoryMonthlySummary(
    ledgerId: string,
    year: number,
    month: number
  ): Promise<CategorySummary[]> {
    const currentUser = await this.authService.getCurrentUser();
    if (!currentUser) throw new UnauthorizedError('인증이 필요합니다.');

    // 권한 확인
    const member = await this.memberRepo.findByLedgerAndUser(
      ledgerId,
      currentUser.id
    );
    if (!member || !member.isActive) {
      throw new UnauthorizedError('가계부에 접근할 권한이 없습니다.');
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    // Use view repository for UI data
    const categorySummaries = await this.transactionViewRepo.getCategorySummary(
      ledgerId,
      startDate,
      endDate
    );

    // Transform to UI format (already includes UI data from view)
    return categorySummaries.map((summary) => ({
      category_id: summary.categoryId,
      category_name: summary.categoryName,
      category_color: '', // TODO: Add color and icon to view
      category_icon: '', // TODO: Add color and icon to view
      total_amount: summary.totalAmount,
      transaction_count: summary.transactionCount,
      percentage: summary.percentage,
    }));
  }

  /**
   * 가계부에 거래가 하나라도 있는가(의견 말풍선 조건).
   * 멤버 확인은 RLS에 맡긴다 — 멤버가 아니면 아무 행도 안 보여 false다.
   */
  async hasAnyTransaction(ledgerId: string): Promise<boolean> {
    return this.transactionViewRepo.hasAny(ledgerId);
  }

  /**
   * 최근 거래 내역 조회
   */
  async getRecentTransactions(
    ledgerId: string,
    limit: number = 10
  ): Promise<TransactionWithDetails[] | null> {
    const { data } = await this.getTransactions({
      ledgerId,
      limit,
    });

    return data;
  }
}
