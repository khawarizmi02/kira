// Declare a subscription (T12) — for one Kira hasn't spotted yet. It logs nothing:
// Kira asks on each expected day, until the user removes it (ADR-0003).

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { addDays, namesMerchant, type Cadence } from '../src/core';
import { AmountField } from '../src/ui/AmountField';
import { CategoryChips } from '../src/ui/CategoryChips';
import { DayPicker } from '../src/ui/DayPicker';
import { GradientBackground } from '../src/ui/GradientBackground';
import { RoundButton } from '../src/ui/RoundButton';
import { CADENCE_NAMES } from '../src/ui/format';
import { useTheme } from '../src/design/theme';
import { useExpenses } from '../src/store/expenseContext';
import { useRecurring } from '../src/store/recurringContext';
import { useRules } from '../src/store/ruleContext';

const CADENCES = Object.keys(CADENCE_NAMES) as Cadence[];

/** How far ahead the first charge may be: far enough for any yearly one. */
const MAX_DAYS_AHEAD = 366;

export default function DeclareRecurringModal() {
  const { colors, elevation, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const { today } = useExpenses();
  const { declare } = useRecurring();
  const { guess } = useRules();
  const [merchant, setMerchant] = useState('');
  const [amountMinor, setAmountMinor] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [cadence, setCadence] = useState<Cadence>('monthly');
  const [firstDay, setFirstDay] = useState(today);

  const categoryId = pickedId ?? guess(merchant) ?? null;
  const canSave = namesMerchant(merchant) && amountMinor > 0 && categoryId !== null;

  const save = () => {
    if (!canSave) {
      return;
    }
    declare({ merchant, amountMinor, categoryId, cadence, firstDay });
    router.back();
  };

  const sectionLabel = {
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
    letterSpacing: 1,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  };

  return (
    <GradientBackground>
      <SafeAreaView style={styles.fill}>
        <View style={[styles.row, { paddingHorizontal: spacing.lg, paddingTop: spacing.md }]}>
          <RoundButton icon="close" label="Close" onPress={() => router.back()} />
        </View>

        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: typography.fontFamily.bold,
              fontSize: typography.size.title,
              lineHeight: typography.lineHeight.title,
              color: colors.textPrimary,
            }}
          >
            Add a subscription
          </Text>
          <Text
            style={{
              marginTop: spacing.xs,
              marginBottom: spacing.lg,
              fontFamily: typography.fontFamily.regular,
              fontSize: typography.size.body,
              lineHeight: typography.lineHeight.body,
              color: colors.textSecondary,
            }}
          >
            Kira asks you each time it’s due. Nothing is logged until you say so.
          </Text>

          <TextInput
            value={merchant}
            onChangeText={setMerchant}
            placeholder="Merchant"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Merchant"
            style={{
              marginBottom: spacing.sm,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: spacing.md,
              fontFamily: typography.fontFamily.regular,
              fontSize: typography.size.body,
              color: colors.textPrimary,
            }}
          />
          <AmountField valueMinor={amountMinor} label="Amount" onChange={setAmountMinor} />

          <Text style={sectionLabel}>CATEGORY</Text>
          <CategoryChips
            selectedId={categoryId}
            guessed={pickedId === null}
            onPick={setPickedId}
          />

          <Text style={sectionLabel}>REPEATS</Text>
          <View style={[styles.row, { gap: spacing.sm }]}>
            {CADENCES.map((option) => {
              const selected = option === cadence;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setCadence(option)}
                  style={{
                    borderRadius: radius.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    backgroundColor: selected ? colors.accent : colors.surface,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: typography.fontFamily.medium,
                      fontSize: typography.size.caption,
                      color: selected ? colors.onAccent : colors.textPrimary,
                    }}
                  >
                    {CADENCE_NAMES[option]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={sectionLabel}>NEXT CHARGE</Text>
          <DayPicker
            value={firstDay}
            minDay={today}
            maxDay={addDays(today, MAX_DAYS_AHEAD)}
            onChange={setFirstDay}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            disabled={!canSave}
            onPress={save}
            style={[
              styles.save,
              elevation.card,
              {
                marginTop: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: canSave ? colors.accent : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: typography.fontFamily.semibold,
                fontSize: typography.size.label,
                color: canSave ? colors.onAccent : colors.textMuted,
              }}
            >
              Add subscription
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  save: { height: 52, alignItems: 'center', justifyContent: 'center' },
});
