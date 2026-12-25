import React from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

interface PageSheetModalProps {
  visible: boolean;
  onRequestClose: () => void;
  children: React.ReactNode;
}

/**
 * 아래에서 올라오는 전체 폭 모달.
 *
 * iOS는 상태 표시줄 아래에 카드로 뜨지만 안드로이드에는 pageSheet가 없어 화면 전체를 덮는다.
 * 그래서 안드로이드에서만 상태 표시줄과 시스템 버튼 자리를 비운다.
 */
export function PageSheetModal({
  visible,
  onRequestClose,
  children,
}: PageSheetModalProps) {
  const colors = Colors[useColorScheme()];
  const insets = useSafeAreaInsets();
  const systemBarSpace = Platform.OS === 'android' && {
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onRequestClose}
    >
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background },
          systemBarSpace,
        ]}
      >
        {children}
      </View>
    </Modal>
  );
}

/** 끌어내려 닫을 수 있다는 표시. 안드로이드는 끌어서 닫을 수 없어 그리지 않는다. */
export function PageSheetHandle() {
  return Platform.OS === 'ios' ? <View style={styles.handle} /> : null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#C7C7CC',
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
});
