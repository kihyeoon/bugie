import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

/**
 * 새 소식 빨간 점(탭 아이콘, 메뉴 행). 크기·색은 여기서만 정하고, 위치는 쓰는 쪽이 style로 준다.
 */
export function NewDot({ style }: { style?: StyleProp<ViewStyle> }) {
  const colorScheme = useColorScheme();
  return (
    <View
      style={[
        styles.dot,
        { backgroundColor: Colors[colorScheme].badge },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
