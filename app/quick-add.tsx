// QuickAdd (T3) — reachable from the center ＋ button on any tab. Logs a manual
// Expense, or hands over to Scan for one that is on a receipt (T9), to Refund for
// money that came back (T10), or to No-Spend Day for nothing spent at all (T11).

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ExpenseForm } from '../src/ui/ExpenseForm';
import { useTheme } from '../src/design/theme';

/** Another way to log something, offered above the amount. */
function AlternativeButton({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.alternative,
        {
          gap: spacing.xs,
          paddingHorizontal: spacing.md,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <Ionicons name={icon} size={16} color={colors.accent} />
      <Text
        style={{
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.caption,
          color: colors.accent,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function QuickAddModal() {
  const router = useRouter();
  const { spacing } = useTheme();
  return (
    <ExpenseForm
      source="manual"
      // Replaced rather than stacked, so finishing any of them lands back on the tabs.
      banner={
        <View style={[styles.alternatives, { gap: spacing.sm, marginBottom: spacing.md }]}>
          <AlternativeButton
            icon="scan-outline"
            label="Scan receipt"
            onPress={() => router.replace('/scan')}
          />
          <AlternativeButton
            icon="arrow-undo-outline"
            label="Log a refund"
            onPress={() => router.replace('/refund')}
          />
          <AlternativeButton
            icon="sparkles-outline"
            label="No-Spend Day"
            onPress={() => router.replace('/no-spend')}
          />
        </View>
      }
      onClose={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  alternatives: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  alternative: { flexDirection: 'row', alignItems: 'center', height: 36 },
});
