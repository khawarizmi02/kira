// Home's streak card (T11): the current Streak, whether today is already safe,
// and — while it isn't — the one-tap No-Spend Day.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../design/theme';
import { useExpenses } from '../store/expenseContext';
import { useStreak } from '../store/streakContext';
import { formatStreak, formatStreakStatus } from './format';
import { useMarkNoSpend } from './useMarkNoSpend';

export function StreakCard() {
  const { colors, radius, spacing, typography } = useTheme();
  const { today } = useExpenses();
  const { streak } = useStreak();
  const markNoSpend = useMarkNoSpend();
  const safe = streak.todayClosure !== undefined;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: spacing.md,
        },
      ]}
    >
      <Ionicons
        name={streak.todayClosure === 'no-spend' ? 'sparkles' : safe ? 'flame' : 'flame-outline'}
        size={24}
        color={safe ? colors.success : colors.warning}
      />
      <View style={styles.body}>
        <Text
          style={{
            fontFamily: typography.fontFamily.semibold,
            fontSize: typography.size.label,
            color: colors.textPrimary,
          }}
        >
          {formatStreak(streak.days)}
        </Text>
        <Text
          style={{
            fontFamily: typography.fontFamily.regular,
            fontSize: typography.size.caption,
            color: colors.textSecondary,
          }}
        >
          {formatStreakStatus(streak)}
        </Text>
      </View>
      {!safe && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mark today a No-Spend Day"
          onPress={() => markNoSpend(today)}
          hitSlop={8}
          style={{
            borderRadius: radius.pill,
            backgroundColor: colors.accent,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          }}
        >
          <Text
            style={{
              fontFamily: typography.fontFamily.semibold,
              fontSize: typography.size.caption,
              color: colors.onAccent,
            }}
          >
            No-Spend Day
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1 },
});
