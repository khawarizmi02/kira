// The surface logged entries — Expenses and Refunds — are listed on, shared by
// Home's recent list, each of History's day groups and category detail, plus the
// one empty state they all show.

import React from 'react';
import { Text, View } from 'react-native';
import type { Entry } from '../core';
import { useTheme } from '../design/theme';
import { ExpenseRow } from './ExpenseRow';

/** Shown wherever there is nothing logged yet — worded the same on every screen. */
export function EmptyExpenses() {
  const { colors, typography } = useTheme();
  return (
    <Text
      style={{
        fontFamily: typography.fontFamily.regular,
        fontSize: typography.size.body,
        color: colors.textSecondary,
      }}
    >
      Nothing logged yet. Tap ＋ to add your first expense.
    </Text>
  );
}

/** A rounded card holding one run of rows. */
export function ExpenseList({ entries }: { entries: readonly Entry[] }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
      }}
    >
      {entries.map((entry) => (
        <ExpenseRow key={entry.id} entry={entry} />
      ))}
    </View>
  );
}
