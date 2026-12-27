// Refund (T10) — logs money that came back as a dated credit to a category. It
// never asks which Expense it undoes, because Kira doesn't track that (ADR-0004).

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ExpenseForm } from '../src/ui/ExpenseForm';
import { useTheme } from '../src/design/theme';

function RefundHeading() {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text
        accessibilityRole="header"
        style={[
          styles.centered,
          {
            fontFamily: typography.fontFamily.semibold,
            fontSize: typography.size.label,
            color: colors.textPrimary,
          },
        ]}
      >
        Refund
      </Text>
      <Text
        style={[
          styles.centered,
          {
            fontFamily: typography.fontFamily.regular,
            fontSize: typography.size.caption,
            color: colors.textSecondary,
          },
        ]}
      >
        Date it the day the money came back. It comes off that Cycle’s spending.
      </Text>
    </View>
  );
}

export default function RefundModal() {
  const router = useRouter();
  return (
    <ExpenseForm
      kind="refund"
      banner={<RefundHeading />}
      onClose={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
});
