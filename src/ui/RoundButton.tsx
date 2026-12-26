// The round icon button that closes a full-screen capture view.

import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../design/theme';

export interface RoundButtonProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Read out in place of the icon. */
  label: string;
  onPress: () => void;
}

export function RoundButton({ icon, label, onPress }: RoundButtonProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.button, { backgroundColor: colors.surface, borderRadius: radius.pill }]}
    >
      <Ionicons name={icon} size={22} color={colors.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
