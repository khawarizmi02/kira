// One row of Profile's settings: something to open or do, or — without `onPress` — a
// fact about Kira that can't be changed.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../design/theme';

export interface SettingRowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  detail?: string;
  /** The current setting, at the end of the row. */
  value?: string;
  /** Whether it leads to another screen. */
  opens?: boolean;
  accessibilityHint?: string;
  onPress?: () => void;
}

export function SettingRow({
  icon,
  label,
  detail,
  value,
  opens = false,
  accessibilityHint,
  onPress,
}: SettingRowProps) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityHint={accessibilityHint}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.row,
        {
          gap: spacing.md,
          padding: spacing.lg,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <Ionicons name={icon} size={22} color={colors.accent} />
      <View style={styles.body}>
        <Text
          style={{
            fontFamily: typography.fontFamily.medium,
            fontSize: typography.size.label,
            color: colors.textPrimary,
          }}
        >
          {label}
        </Text>
        {detail !== undefined && (
          <Text
            style={{
              fontFamily: typography.fontFamily.regular,
              fontSize: typography.size.caption,
              color: colors.textSecondary,
            }}
          >
            {detail}
          </Text>
        )}
      </View>
      {value !== undefined && (
        <Text
          style={{
            fontFamily: typography.fontFamily.regular,
            fontSize: typography.size.body,
            color: colors.textSecondary,
          }}
        >
          {value}
        </Text>
      )}
      {opens && <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1 },
});
