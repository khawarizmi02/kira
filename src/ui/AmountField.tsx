// A one-line money field, for amounts entered on a form rather than a keypad.

import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_AMOUNT_MINOR } from '../core';
import { useTheme } from '../design/theme';
import { CURRENCY_SYMBOL, formatAmount } from './format';

/**
 * The amount being typed, as whole minor units.
 *
 * Digits are *accumulated*, never parsed out of a decimal string: typing 2‑5‑0
 * walks 2 → 25 → 250 sen, so no fractional ringgit ever exists to be rounded
 * (ADR-0006). It is the same accumulation QuickAdd's keypad does, driven by a
 * plain field instead of a grid of keys.
 */
function accumulate(text: string, current: number): number {
  const digits = text.replace(/\D/g, '');
  const next = Number(digits);
  // Past the ceiling the extra digit simply doesn't register, as in QuickAdd.
  return Number.isSafeInteger(next) && next <= MAX_AMOUNT_MINOR ? next : current;
}

export function AmountField({
  valueMinor,
  label,
  onChange,
  onSubmit,
}: {
  valueMinor: number;
  /** Read out as the field's name. */
  label: string;
  onChange: (amountMinor: number) => void;
  onSubmit?: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.surface, borderRadius: radius.md, gap: spacing.xs },
      ]}
    >
      <Text
        style={{
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.body,
          color: colors.textMuted,
        }}
      >
        {CURRENCY_SYMBOL}
      </Text>
      <TextInput
        value={valueMinor === 0 ? '' : formatAmount(valueMinor)}
        onChangeText={(text) => onChange(accumulate(text, valueMinor))}
        onSubmitEditing={onSubmit}
        keyboardType="number-pad"
        placeholder="0.00"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        style={{
          flex: 1,
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.label,
          color: colors.textPrimary,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
