// The form every logging path ends in: keypad amount, category, optional
// merchant/note, and a date that may be back-dated. QuickAdd opens it empty (T3);
// Scan opens it with what the receipt said, for the user to confirm (T9);
// Refund reuses it without a merchant, since a Refund has none (T10).
//
// A recognised merchant pre-selects its category, tagged "auto"; picking another
// one teaches Kira for next time (T8). Nothing is logged until Save is tapped.

import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  MAX_AMOUNT_MINOR,
  saveFeedback,
  type CaptureSource,
  type Entry,
  type LocalDay,
} from '../core';
import { GradientBackground } from './GradientBackground';
import { DayPicker } from './DayPicker';
import { RoundButton } from './RoundButton';
import { toneFor, useToast } from './Toast';
import { ioniconFor } from './categoryIcon';
import { formatDayHeading, formatMoney, formatSaveFeedback } from './format';
import { useTheme } from '../design/theme';
import { useBudgets } from '../store/budgetContext';
import { useCategories } from '../store/categoryContext';
import { useExpenses } from '../store/expenseContext';
import { useRules } from '../store/ruleContext';
import { useStreak } from '../store/streakContext';

// Keypad digits accumulate as minor units up to the shared MAX_AMOUNT_MINOR
// ceiling (RM 99,999.99). Capping input beats validating it after the fact: the
// extra key simply doesn't register.

/** The keypad, row-major. `00` is the shortcut for whole-ringgit amounts. */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'backspace'] as const;

/** What Save logs — an Expense by default. */
type LoggedKind =
  | { kind?: 'expense'; /** How the Expense is being captured. */ source: CaptureSource }
  // Refunds are only ever logged by hand, so they carry no capture source.
  | { kind: 'refund'; source?: undefined };

export type ExpenseFormProps = LoggedKind & {
  /** What a capture has already filled in; every field stays editable. */
  initial?: {
    readonly amountMinor?: number | null;
    readonly merchant?: string;
    readonly day?: LocalDay | null;
  };
  /** Shown above the amount: what is being logged, or another way in. */
  banner?: React.ReactNode;
  onClose: () => void;
  /** Called once the entry has been logged. */
  onSaved: () => void;
};

export function ExpenseForm({
  kind = 'expense',
  source,
  initial,
  banner,
  onClose,
  onSaved,
}: ExpenseFormProps) {
  const { colors, typography, spacing, radius, elevation, categoryColor } = useTheme();
  const { activeCategories } = useCategories();
  const { log, logRefund, today } = useExpenses();
  const { guess, learn } = useRules();
  const { viewAfter } = useBudgets();
  const { streak, streakAfter } = useStreak();
  const { show } = useToast();

  const [amountMinor, setAmountMinor] = useState(initial?.amountMinor ?? 0);
  /** The category the user tapped; null while they leave it to the guess. */
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [merchant, setMerchant] = useState(initial?.merchant ?? '');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(initial?.day ?? today);
  const [showPicker, setShowPicker] = useState(false);

  // Derived, not stored, so the guess tracks the merchant as it is typed and never
  // overwrites a category the user picked themselves.
  const guessedId = guess(merchant) ?? null;
  const categoryId = pickedId ?? guessedId;

  const canSave = amountMinor > 0 && categoryId !== null;
  const dayLabel = useMemo(() => formatDayHeading(day, today), [day, today]);

  const press = (key: (typeof KEYS)[number]) => {
    if (key === 'backspace') {
      setAmountMinor((current) => Math.floor(current / 10));
      return;
    }
    setAmountMinor((current) => {
      const next = Number(`${current}${key}`);
      return next > MAX_AMOUNT_MINOR ? current : next;
    });
  };

  const save = () => {
    if (!canSave) {
      return;
    }
    let entry: Entry;
    if (kind === 'refund') {
      entry = logRefund({ amountMinor, categoryId, note, day });
    } else {
      entry = log({ amountMinor, categoryId, merchant, note, day, source });
      learn(merchant, categoryId);
    }
    // The state the save *landed* on, not the one it started from: `viewAfter`
    // and `streakAfter` count the new entry that React hasn't re-rendered the
    // providers with yet. The push notification for a crossing is the AlertProvider's job —
    // this is only the in-app half (spec story 52).
    const feedback = saveFeedback(viewAfter(categoryId, [entry]), {
      before: streak,
      after: streakAfter(entry),
    });
    show(formatSaveFeedback(feedback, kind), toneFor(feedback));
    onSaved();
  };

  return (
    <GradientBackground>
      <SafeAreaView style={styles.fill}>
        <View style={[styles.header, { paddingHorizontal: spacing.lg, paddingTop: spacing.md }]}>
          <RoundButton icon="close" label="Close" onPress={onClose} />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Date: ${dayLabel}. Tap to change.`}
            onPress={() => setShowPicker((open) => !open)}
            style={[
              styles.dayChip,
              {
                backgroundColor: colors.surface,
                borderRadius: radius.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
            <Text
              style={{
                marginLeft: spacing.xs,
                fontFamily: typography.fontFamily.medium,
                fontSize: typography.size.caption,
                color: colors.textSecondary,
              }}
            >
              {dayLabel}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          keyboardShouldPersistTaps="handled"
        >
          {banner}

          <Text
            accessibilityLabel={`Amount ${formatMoney(amountMinor)}`}
            style={{
              textAlign: 'center',
              fontFamily: typography.fontFamily.bold,
              fontSize: typography.size.hero,
              lineHeight: typography.lineHeight.hero,
              color: amountMinor > 0 ? colors.textPrimary : colors.textMuted,
            }}
          >
            {formatMoney(amountMinor)}
          </Text>

          {showPicker && (
            <View style={{ marginTop: spacing.md }}>
              <DayPicker
                value={day}
                maxDay={today}
                onChange={(next) => {
                  setDay(next);
                  setShowPicker(false);
                }}
              />
            </View>
          )}

          <Text
            style={[
              styles.sectionLabel,
              {
                marginTop: spacing.lg,
                fontFamily: typography.fontFamily.medium,
                fontSize: typography.size.caption,
                color: colors.textMuted,
              },
            ]}
          >
            CATEGORY
          </Text>
          <View style={styles.chips}>
            {activeCategories.map((category) => {
              const selected = category.id === categoryId;
              const auto = selected && pickedId === null;
              const tint = categoryColor(category.color);
              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={
                    auto ? `${category.name}, matched from the merchant` : category.name
                  }
                  onPress={() => setPickedId(category.id)}
                  style={[
                    styles.chip,
                    {
                      borderRadius: radius.pill,
                      borderColor: selected ? tint : colors.border,
                      backgroundColor: selected ? tint : colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={ioniconFor(category.icon)}
                    size={15}
                    color={selected ? colors.onAccent : tint}
                  />
                  <Text
                    style={{
                      marginLeft: 6,
                      fontFamily: typography.fontFamily.medium,
                      fontSize: typography.size.caption,
                      color: selected ? colors.onAccent : colors.textPrimary,
                    }}
                  >
                    {category.name}
                  </Text>
                  {auto && (
                    <Text
                      style={[
                        styles.autoTag,
                        {
                          borderColor: colors.onAccent,
                          borderRadius: radius.pill,
                          fontFamily: typography.fontFamily.medium,
                          fontSize: typography.size.caption,
                          color: colors.onAccent,
                        },
                      ]}
                    >
                      auto
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          {kind === 'expense' && (
            <TextInput
              value={merchant}
              onChangeText={setMerchant}
              placeholder="Merchant (optional)"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Merchant"
              style={[
                styles.input,
                {
                  marginTop: spacing.lg,
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  fontFamily: typography.fontFamily.regular,
                  fontSize: typography.size.body,
                  color: colors.textPrimary,
                },
              ]}
            />
          )}
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Note"
            style={[
              styles.input,
              {
                marginTop: kind === 'expense' ? spacing.sm : spacing.lg,
                backgroundColor: colors.surface,
                borderRadius: radius.md,
                padding: spacing.md,
                fontFamily: typography.fontFamily.regular,
                fontSize: typography.size.body,
                color: colors.textPrimary,
              },
            ]}
          />

          <View style={[styles.keypad, { marginTop: spacing.lg }]}>
            {KEYS.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={key === 'backspace' ? 'Delete' : key}
                onPress={() => press(key)}
                style={styles.key}
              >
                {key === 'backspace' ? (
                  <Ionicons name="backspace-outline" size={24} color={colors.textPrimary} />
                ) : (
                  <Text
                    style={{
                      fontFamily: typography.fontFamily.medium,
                      fontSize: typography.size.title,
                      color: colors.textPrimary,
                    }}
                  >
                    {key}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Save ${kind}`}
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
              Save
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayChip: { flexDirection: 'row', alignItems: 'center', height: 36 },
  sectionLabel: { letterSpacing: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  autoTag: { marginLeft: 6, paddingHorizontal: 6, borderWidth: 1 },
  input: { width: '100%' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap' },
  key: {
    width: `${100 / 3}%`,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  save: { height: 52, alignItems: 'center', justifyContent: 'center' },
});
