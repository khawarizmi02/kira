// Every recurring expense with its next date (T12), on Insights — where one is
// removed, or an expired one is said to be still active.

import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import type { RecurringExpense } from '../core';
import { useTheme } from '../design/theme';
import { useExpenses } from '../store/expenseContext';
import { useRecurring } from '../store/recurringContext';
import { formatMoney, formatRecurringStatus } from './format';
import { PillButton } from './PillButton';

function RecurringRow({ recurring }: { recurring: RecurringExpense }) {
  const { colors, spacing, typography } = useTheme();
  const { today } = useExpenses();
  const { keep, remove } = useRecurring();
  const { merchant, amountMinor, status } = recurring;

  const confirmRemoval = () =>
    Alert.alert(
      `Stop tracking ${merchant}?`,
      'Kira won’t suggest it again unless you add it. Expenses you’ve logged stay as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => remove(recurring) },
      ],
    );

  return (
    <View style={{ paddingVertical: spacing.sm }}>
      <View style={[styles.row, { gap: spacing.md }]}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontFamily: typography.fontFamily.medium,
            fontSize: typography.size.body,
            color: status === 'expired' ? colors.textMuted : colors.textPrimary,
          }}
        >
          {merchant}
        </Text>
        <Text
          style={{
            fontFamily: typography.fontFamily.semibold,
            fontSize: typography.size.body,
            color: status === 'expired' ? colors.textMuted : colors.textPrimary,
          }}
        >
          ≈{formatMoney(amountMinor)}
        </Text>
      </View>
      <View style={[styles.row, { gap: spacing.md }]}>
        <Text
          style={{
            flex: 1,
            fontFamily: typography.fontFamily.regular,
            fontSize: typography.size.caption,
            color: colors.textSecondary,
          }}
        >
          {formatRecurringStatus(recurring, today)}
        </Text>
        {status === 'expired' && (
          <PillButton
            label="Yes"
            accessibilityLabel={`${merchant} is still active`}
            onPress={() => keep(recurring)}
          />
        )}
        <PillButton
          label="Remove"
          accessibilityLabel={`Remove ${merchant}`}
          tone="danger"
          onPress={confirmRemoval}
        />
      </View>
    </View>
  );
}

export function RecurringList() {
  const { colors, radius, spacing, typography } = useTheme();
  const { recurring } = useRecurring();

  if (recurring.length === 0) {
    return (
      <Text
        style={{
          fontFamily: typography.fontFamily.regular,
          fontSize: typography.size.body,
          color: colors.textSecondary,
        }}
      >
        No subscriptions yet. Add one, or Kira will spot it after three regular charges from the
        same merchant.
      </Text>
    );
  }
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
      }}
    >
      {recurring.map((item) => (
        <RecurringRow key={item.id} recurring={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
