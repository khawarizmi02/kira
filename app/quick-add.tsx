// QuickAdd (T3) — reachable from the center ＋ button on any tab. Logs a manual
// Expense, or hands over to Scan for one that is on a receipt (T9).

import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ExpenseForm } from '../src/ui/ExpenseForm';
import { useTheme } from '../src/design/theme';

function ScanReceiptButton({ onPress }: { onPress: () => void }) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.scan,
        {
          gap: spacing.xs,
          marginBottom: spacing.md,
          paddingHorizontal: spacing.md,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <Ionicons name="scan-outline" size={16} color={colors.accent} />
      <Text
        style={{
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.caption,
          color: colors.accent,
        }}
      >
        Scan receipt
      </Text>
    </Pressable>
  );
}

export default function QuickAddModal() {
  const router = useRouter();
  return (
    <ExpenseForm
      source="manual"
      // Replaced rather than stacked, so finishing a scan lands back on the tabs.
      banner={<ScanReceiptButton onPress={() => router.replace('/scan')} />}
      onClose={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  scan: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', height: 36 },
});
