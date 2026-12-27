// No-Spend Day (T11) — marks today or a past day as one nothing was spent on. A
// past day matters as much as today: closing it is how a broken Streak heals
// (ADR-0002).

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { DayPicker } from '../src/ui/DayPicker';
import { GradientBackground } from '../src/ui/GradientBackground';
import { RoundButton } from '../src/ui/RoundButton';
import { formatDayToMark } from '../src/ui/format';
import { useMarkNoSpend } from '../src/ui/useMarkNoSpend';
import { useTheme } from '../src/design/theme';
import { useExpenses } from '../src/store/expenseContext';
import { useStreak } from '../src/store/streakContext';

export default function NoSpendModal() {
  const { colors, elevation, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const { today } = useExpenses();
  const { closureOf } = useStreak();
  const markNoSpend = useMarkNoSpend();
  const [day, setDay] = useState(today);

  const closure = closureOf(day);
  const canMark = closure === undefined;

  const mark = () => {
    markNoSpend(day);
    router.back();
  };

  return (
    <GradientBackground>
      <SafeAreaView style={styles.fill}>
        <View style={[styles.header, { paddingHorizontal: spacing.lg, paddingTop: spacing.md }]}>
          <RoundButton icon="close" label="Close" onPress={() => router.back()} />
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: typography.fontFamily.bold,
              fontSize: typography.size.title,
              lineHeight: typography.lineHeight.title,
              color: colors.textPrimary,
            }}
          >
            No-Spend Day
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
            Spent nothing? That counts. Mark today, or a day you missed to repair your streak.
          </Text>

          <DayPicker value={day} maxDay={today} onChange={setDay} />

          <Text
            accessibilityLiveRegion="polite"
            style={{
              marginTop: spacing.lg,
              textAlign: 'center',
              fontFamily: typography.fontFamily.medium,
              fontSize: typography.size.body,
              color: colors.textSecondary,
            }}
          >
            {formatDayToMark(day, today, closure)}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canMark }}
            disabled={!canMark}
            onPress={mark}
            style={[
              styles.mark,
              elevation.card,
              {
                marginTop: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: canMark ? colors.accent : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: typography.fontFamily.semibold,
                fontSize: typography.size.label,
                color: canMark ? colors.onAccent : colors.textMuted,
              }}
            >
              Mark No-Spend Day
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row' },
  mark: { height: 52, alignItems: 'center', justifyContent: 'center' },
});
