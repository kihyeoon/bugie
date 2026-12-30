import React, { useState } from 'react';
import { TextInput, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';
import { AmountDisplay } from './AmountDisplay';
import { Typography } from './Typography';

interface AmountInputProps {
  value: number;
  onChange: (value: number) => void;
  type?: 'income' | 'expense' | 'neutral';
  maxValue?: number;
  style?: ViewStyle;
  onSubmitEditing?: () => void;
}

const formatWithComma = (amount: number): string =>
  amount === 0 ? '' : amount.toLocaleString('ko-KR');

const parseNumber = (text: string): number =>
  parseInt(text.replace(/[^0-9]/g, ''), 10) || 0;

export function AmountInput({
  value,
  onChange,
  type = 'neutral',
  maxValue = 9_999_999_999,
  style,
  onSubmitEditing,
}: AmountInputProps) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [isEditing, setIsEditing] = useState(false);

  // 입력할 때마다 바로 알린다. 안드로이드는 키보드를 내려도 포커스가 남아 onBlur를 기다리면 금액이 반영되지 않는다
  const handleChangeText = (text: string) => {
    const amount = parseNumber(text);
    if (amount <= maxValue) onChange(amount);
  };

  // 색상 결정
  const getColor = () => {
    if (type === 'income') return colors.income;
    if (type === 'expense') return colors.expense;
    return colors.text;
  };

  const renderAmount = () => {
    if (isEditing) {
      return (
        <TextInput
          style={[styles.input, { color: getColor() }]}
          value={formatWithComma(value)}
          onChangeText={handleChangeText}
          onBlur={() => setIsEditing(false)}
          onSubmitEditing={onSubmitEditing}
          keyboardType="number-pad"
          returnKeyType="done"
          autoFocus
          // 안드로이드는 빈 칸의 커서를 placeholder 한가운데에 그린다
          caretHidden={value === 0}
          placeholder="0"
          placeholderTextColor={getColor()}
          maxLength={13}
        />
      );
    }

    if (value === 0) {
      return (
        <Typography color="secondary" style={styles.placeholder}>
          금액 입력
        </Typography>
      );
    }

    return (
      <AmountDisplay
        amount={value}
        type={type}
        size="xlarge"
        showSign={false}
        currency=""
      />
    );
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.container,
        style,
        !isEditing && pressed && styles.pressed,
      ]}
      onPress={() => setIsEditing(true)}
      disabled={isEditing}
    >
      {renderAmount()}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 80,
  },
  pressed: {
    opacity: 0.7,
  },
  input: {
    fontSize: 48,
    fontWeight: '700',
    letterSpacing: -1,
    textAlign: 'center',
    minWidth: 200,
    // 안드로이드 기본 안쪽 여백 때문에 누를 때 아래 항목이 밀리지 않게 한다
    paddingVertical: 0,
  },
  placeholder: {
    fontSize: 36,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: -1,
  },
});
