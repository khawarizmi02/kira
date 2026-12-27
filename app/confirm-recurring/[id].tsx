// Confirm a recurring prompt with changes (T12) — the shared form, filled in with the
// prediction. Logging it unchanged takes one tap on Home and never comes here.

import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExpenseForm } from '../../src/ui/ExpenseForm';
import { GradientBackground } from '../../src/ui/GradientBackground';
import { useTheme } from '../../src/design/theme';
import { useRecurring } from '../../src/store/recurringContext';

export default function ConfirmRecurringModal() {
  const router = useRouter();
  const { colors, spacing, typography } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { recurring } = useRecurring();
  // Held from the first render: saving settles the prompt before this has closed.
  const [prompt] = useState(() => recurring.find((r) => r.id === id && r.status === 'due'));

  const caption = {
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.caption,
    color: colors.textSecondary,
  };

  if (!prompt) {
    return (
      <GradientBackground>
        <View style={[styles.missing, { gap: spacing.lg }]}>
          <Text style={caption}>That one is no longer due.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
            <Text style={{ fontFamily: typography.fontFamily.semibold, color: colors.accent }}>
              Close
            </Text>
          </Pressable>
        </View>
      </GradientBackground>
    );
  }

  return (
    <ExpenseForm
      source="recurring-confirmed"
      initial={prompt}
      confirms={{ recurringId: prompt.id, day: prompt.day }}
      banner={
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
            {prompt.merchant}
          </Text>
          <Text style={[styles.centered, caption]}>Check the amount, then save.</Text>
        </View>
      }
      onClose={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center' },
});
