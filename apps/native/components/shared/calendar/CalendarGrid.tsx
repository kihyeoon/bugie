import React from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  AnimatedStyle,
} from 'react-native-reanimated';
import { CalendarDay } from './CalendarDay';
import { useCalendar } from './CalendarContext';
import { useCalendarDates } from './hooks/useCalendarDates';
import { formatDateKey, isSameDay } from './utils/dateHelpers';

interface CalendarGridProps {
  animatedStyle?: AnimatedStyle<ViewStyle>;
}

/** 월간 한 줄 높이. CalendarDay의 칸 높이와 같다 */
const MONTH_ROW_HEIGHT = 60;
/** 주간 한 줄 높이. 금액까지만 보이게 조금 줄인다 */
const WEEK_ROW_HEIGHT = 50;

export function CalendarGrid({ animatedStyle }: CalendarGridProps) {
  const { selectedDate, selectDate, transactions, viewType } = useCalendar();
  const { weekDates, selectedWeekIndex } = useCalendarDates();

  // 월간에서도 높이를 꼭 적는다. 빼 두면 주간에서 넣은 50이 남아 월간 줄이 납작해지고,
  // 목록 화면의 고정 높이 캘린더 아래에 빈 공간이 생긴다.
  const weekAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 1,
    height: viewType === 'month' ? MONTH_ROW_HEIGHT : WEEK_ROW_HEIGHT,
  }));

  return (
    <Animated.View style={[styles.container, animatedStyle]}>
      {weekDates.map((week, weekIndex) => {
        // 월간 뷰: 모든 주 표시
        // 주간 뷰: 선택된 날짜가 속한 주만 표시 (이미 weekDates에서 필터링됨)
        const shouldShow =
          viewType === 'month' ||
          (viewType === 'week' && weekIndex === 0) ||
          weekIndex === selectedWeekIndex;

        if (!shouldShow) return null;

        return (
          <Animated.View
            key={`week-${weekIndex}`}
            style={[styles.week, weekAnimatedStyle]}
          >
            {week.map((day) => {
              const dateKey = formatDateKey(day.date);
              const transaction = transactions?.[dateKey];
              const isSelected = selectedDate
                ? isSameDay(day.date, selectedDate)
                : false;

              return (
                <CalendarDay
                  key={dateKey}
                  date={day.date}
                  isToday={day.isToday}
                  isSelected={isSelected}
                  isCurrentMonth={day.isCurrentMonth}
                  transaction={transaction}
                  onPress={() => selectDate(day.date)}
                />
              );
            })}
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 4,
  },
  week: {
    flexDirection: 'row',
    marginBottom: 2,
  },
});
