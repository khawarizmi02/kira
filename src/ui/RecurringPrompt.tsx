// The "due — log it?" prompt for one recurring expense (T12), on Home. Leaving it
// alone logs nothing (ADR-0003); it goes once the charge is logged.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RecurringExpense } from '../core';
import { useTheme } from '../design/theme';
import { useExpenses } from '../store/expenseContext';
import { formatDayHeading, formatRecurringPrompt } from './format';
import { PillButton } from './PillButton';
import { useConfirmRecurring } from './useConfirmRecurring';

export function RecurringPrompt({ recurring }: { recurring: RecurringExpense }) {
  const { colors, radius, spacing, typography } = useTheme();
  const { today } = useExpenses();
  const { confirm, edit } = useConfirmRecurring();

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={[styles.row, { gap: spacing.md }]}>
        <Ionicons name="repeat" size={24} color={colors.accent} />
        <View style={styles.body}>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: typography.fontFamily.semibold,
              fontSize: typography.size.label,
              color: colors.textPrimary,
            }}
          >
            {recurring.merchant}
          </Text>
          <Text
            style={{
              fontFamily: typography.fontFamily.regular,
              fontSize: typography.size.caption,
              color: colors.textSecondary,
            }}
          >
            {formatDayHeading(recurring.day, today)} · {formatRecurringPrompt(recurring)}
          </Text>
        </View>
      </View>
      <View style={[styles.row, styles.actions, { gap: spacing.md }]}>
        <PillButton
          label="Change amount"
          accessibilityLabel={`Change the amount for ${recurring.merchant}, then log it`}
          onPress={() => edit(recurring)}
        />
        <PillButton
          label="Log it"
          accessibilityLabel={`Log ${recurring.merchant}`}
          tone="filled"
          onPress={() => confirm(recurring)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  actions: { justifyContent: 'flex-end' },
  body: { flex: 1 },
});
