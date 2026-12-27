// A small pill button for an action inside a card or a screen header: filled for the
// main one, plain for the rest, red where it removes something.

import React from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '../design/theme';

export function PillButton({
  label,
  accessibilityLabel,
  tone = 'plain',
  onPress,
}: {
  label: string;
  /** Names what the action is on, where the visible label leaves it to context. */
  accessibilityLabel: string;
  tone?: 'filled' | 'plain' | 'danger';
  onPress: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const filled = tone === 'filled';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      style={{
        borderRadius: radius.pill,
        backgroundColor: filled ? colors.accent : 'transparent',
        paddingHorizontal: filled ? spacing.md : spacing.xs,
        paddingVertical: spacing.sm,
      }}
    >
      <Text
        style={{
          fontFamily: typography.fontFamily.semibold,
          fontSize: typography.size.caption,
          color: filled ? colors.onAccent : tone === 'danger' ? colors.danger : colors.accent,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
