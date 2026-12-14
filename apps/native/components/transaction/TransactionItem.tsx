import { memo } from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Typography, AmountDisplay } from '@/components/ui';
import { getIoniconName } from '@/constants/categories';
import { formatAmount } from '@/utils/currency';
import type { TransactionWithDetails } from '@repo/core';

interface TransactionItemProps {
  transaction: TransactionWithDetails;
  /**
   * id를 인자로 받는다. 호출부가 행마다 새 클로저를 만들면 memo가 매번 깨지므로,
   * 안정적인 핸들러 하나를 넘기고 id는 여기서 붙인다.
   */
  onPress: (transactionId: string) => void;
  /** 마지막 행처럼 구분선이 군더더기가 되는 자리에서 끈다. */
  showDivider?: boolean;
  /** 두 번째 줄. 없으면 결제 수단과 메모 (검색에서 메모 일치를 보일 때 쓴다) */
  subtitle?: string;
}

/**
 * 카테고리는 왼쪽 아이콘으로 알 수 있어 두 번째 줄엔 결제 수단과 메모를 둔다.
 * 여러 줄 메모도 한 줄로 이어 보여준다.
 */
function paymentMethodAndMemo(transaction: TransactionWithDetails): string {
  const memo = (transaction.description ?? '').replace(/\s+/g, ' ').trim();
  return [transaction.payment_method_name, memo].filter(Boolean).join(' · ');
}

const TYPE_LABEL = { income: '수입', expense: '지출' } as const;

/**
 * 스크린 리더가 읽을 문장. 화면에서 뺀 카테고리 이름은 여기서 읽어 준다.
 * "-12,000원"보다 "지출 12,000원"이 귀로 듣기에 분명하다.
 */
function accessibilityLabelOf(
  transaction: TransactionWithDetails,
  secondLine: string
): string {
  const amount = formatAmount({
    amount: Number(transaction.amount),
    type: transaction.type,
    showSign: false,
    showCurrency: true,
  }).formatted;
  return [
    transaction.title,
    transaction.category_name,
    // 가운뎃점은 소리 내어 읽히므로 쉼표로 끊는다
    secondLine.replaceAll(' · ', ', '),
    `${TYPE_LABEL[transaction.type]} ${amount}`,
  ]
    .filter(Boolean)
    .join(', ');
}

export const TransactionItem = memo(function TransactionItem({
  transaction,
  onPress,
  showDivider = true,
  subtitle,
}: TransactionItemProps) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const secondLine = subtitle ?? paymentMethodAndMemo(transaction);

  return (
    <Pressable
      style={[
        styles.container,
        { backgroundColor: colors.background },
        showDivider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
      ]}
      onPress={() => onPress(transaction.id)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabelOf(transaction, secondLine)}
    >
      <View style={styles.left}>
        <View
          style={[
            styles.categoryIcon,
            { backgroundColor: transaction.category_color + '20' },
          ]}
        >
          <Ionicons
            name={getIoniconName(transaction.category_icon, true)}
            size={20}
            color={transaction.category_color}
          />
        </View>
        <View style={styles.info}>
          <Typography variant="body1" weight="500">
            {transaction.title}
          </Typography>
          {/* 둘 다 없으면 빈 줄을 남기지 않고 제목만 가운데에 둔다 */}
          {secondLine !== '' && (
            <Typography variant="caption" color="secondary" numberOfLines={1}>
              {secondLine}
            </Typography>
          )}
        </View>
      </View>
      <AmountDisplay
        amount={Number(transaction.amount)}
        type={transaction.type}
        size="medium"
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
});
