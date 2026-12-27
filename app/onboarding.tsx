// Onboarding (T4, T13): what Kira is for, when the user gets paid, which categories
// to cap, and the first expense.
//
// The payday is the one thing Kira has to ask before it can show a budget: its
// budget window is the payday-aligned Cycle, not the calendar month (ADR-0001).
// Categories are seeded automatically on first run, and capping them is optional.
//
// Also reached from Profile as a replay, which can be closed at any point.

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AmountField } from '../src/ui/AmountField';
import { ioniconFor } from '../src/ui/categoryIcon';
import { GradientBackground } from '../src/ui/GradientBackground';
import { KiraWordmark } from '../src/ui/KiraWordmark';
import { PaydayPicker } from '../src/ui/PaydayPicker';
import { PillButton } from '../src/ui/PillButton';
import { RoundButton } from '../src/ui/RoundButton';
import { formatCycleRange, formatOrdinalDay } from '../src/ui/format';
import { useTheme } from '../src/design/theme';
import { useBadges } from '../src/store/badgeContext';
import { useBudgets } from '../src/store/budgetContext';
import { useCategories } from '../src/store/categoryContext';
import { useSettings } from '../src/store/settingsContext';
import { currentCycle, type Category } from '../src/core';

const STEPS = ['welcome', 'payday', 'budgets', 'first-expense'] as const;
type Step = (typeof STEPS)[number];

/** Caps typed but not saved yet, by category id; zero is a field left blank. */
type CapDrafts = Readonly<Record<string, number>>;

const VALUE_PROPS: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }[] = [
  { icon: 'flash-outline', text: 'Log a spend in seconds, by hand or from a receipt.' },
  { icon: 'pie-chart-outline', text: 'Set simple caps that reset when you get paid.' },
  { icon: 'flame-outline', text: 'Build a streak. Days you spend nothing count too.' },
  { icon: 'lock-closed-outline', text: 'No bank login. Your data is kept on this device.' },
];

function StepHeading({ title, body }: { title: string; body: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <>
      <Text
        accessibilityRole="header"
        style={{
          marginTop: spacing.xl,
          fontFamily: typography.fontFamily.bold,
          fontSize: typography.size.title,
          lineHeight: typography.lineHeight.title,
          color: colors.textPrimary,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          marginTop: spacing.sm,
          fontFamily: typography.fontFamily.regular,
          fontSize: typography.size.body,
          lineHeight: typography.lineHeight.body,
          color: colors.textSecondary,
        }}
      >
        {body}
      </Text>
    </>
  );
}

/** A full-width step action: filled for the way on, plain for the way around it. */
function StepButton({
  label,
  accessibilityLabel,
  plain = false,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  plain?: boolean;
  onPress: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.cta,
        {
          marginTop: plain ? spacing.sm : spacing.xl,
          backgroundColor: plain ? 'transparent' : colors.accent,
          borderRadius: radius.pill,
          paddingVertical: spacing.lg,
        },
      ]}
    >
      <Text
        style={{
          fontFamily: typography.fontFamily.semibold,
          fontSize: typography.size.label,
          color: plain ? colors.accent : colors.onAccent,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <>
      <StepHeading
        title="Know where your money goes"
        body="Kira makes logging what you spend quick enough to do every day."
      />
      <View style={{ marginTop: spacing.xl, gap: spacing.lg }}>
        {VALUE_PROPS.map(({ icon, text }) => (
          <View key={icon} style={[styles.row, { gap: spacing.md }]}>
            <Ionicons name={icon} size={24} color={colors.accent} />
            <Text
              style={{
                flex: 1,
                fontFamily: typography.fontFamily.medium,
                fontSize: typography.size.body,
                lineHeight: typography.lineHeight.body,
                color: colors.textPrimary,
              }}
            >
              {text}
            </Text>
          </View>
        ))}
      </View>
      <StepButton label="Get started" onPress={onNext} />
    </>
  );
}

function PaydayStep({ onNext }: { onNext: () => void }) {
  const { colors, radius, spacing, typography, elevation } = useTheme();
  const { cycleStartDay, today, completeOnboarding } = useSettings();
  const [startDay, setStartDay] = useState(cycleStartDay);

  // Previewing the real boundaries makes an abstract choice concrete — and shows
  // a 29th–31st picker exactly what clamping will do this month.
  const preview = currentCycle(startDay, today);

  // Saved here rather than after the last step: the payday is all Kira needs, so
  // leaving at the optional steps after it must not mean starting over.
  const save = () => {
    completeOnboarding(startDay);
    onNext();
  };

  return (
    <>
      <StepHeading
        title="When do you get paid?"
        body="Kira budgets from payday to payday, not by calendar month. Your budgets reset on this day every month."
      />

      <View style={{ marginTop: spacing.lg }}>
        <PaydayPicker value={startDay} onChange={setStartDay} />
      </View>

      <View
        style={[
          styles.preview,
          elevation.card,
          {
            marginTop: spacing.lg,
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            padding: spacing.lg,
          },
        ]}
      >
        <Text
          style={{
            fontFamily: typography.fontFamily.medium,
            fontSize: typography.size.caption,
            letterSpacing: 1,
            color: colors.textMuted,
          }}
        >
          YOUR CYCLE RIGHT NOW
        </Text>
        <Text
          style={{
            marginTop: spacing.xs,
            fontFamily: typography.fontFamily.semibold,
            fontSize: typography.size.label,
            color: colors.textPrimary,
          }}
        >
          {formatCycleRange(preview)}
        </Text>
      </View>

      <StepButton
        label="Continue"
        accessibilityLabel={`Continue, payday the ${formatOrdinalDay(startDay)}`}
        onPress={save}
      />
    </>
  );
}

/** One category: its cap, and a way to drop it. */
function CategoryCapRow({
  category,
  capMinor,
  archived,
  canArchive,
  onChangeCap,
  onArchive,
  onUndo,
}: {
  category: Category;
  capMinor: number;
  archived: boolean;
  canArchive: boolean;
  onChangeCap: (capMinor: number) => void;
  onArchive: () => void;
  onUndo: () => void;
}) {
  const { colors, radius, spacing, typography, categoryColor } = useTheme();
  return (
    <View style={[styles.row, styles.capRow, { gap: spacing.sm }]}>
      <View
        style={[
          styles.icon,
          { backgroundColor: categoryColor(category.color), borderRadius: radius.pill },
          archived && styles.archived,
        ]}
      >
        <Ionicons name={ioniconFor(category.icon)} size={18} color="#FFFFFF" />
      </View>
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.body,
          color: archived ? colors.textMuted : colors.textPrimary,
        }}
      >
        {archived ? `${category.name} archived` : category.name}
      </Text>
      {archived ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Undo archiving ${category.name}`}
          onPress={onUndo}
          hitSlop={12}
        >
          <Text
            style={{
              fontFamily: typography.fontFamily.semibold,
              fontSize: typography.size.body,
              color: colors.accent,
            }}
          >
            Undo
          </Text>
        </Pressable>
      ) : (
        <>
          <View style={styles.capField}>
            <AmountField
              valueMinor={capMinor}
              label={`Cap for ${category.name}`}
              onChange={onChangeCap}
            />
          </View>
          {canArchive && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Archive ${category.name}`}
              onPress={onArchive}
              hitSlop={8}
            >
              <Ionicons name="archive-outline" size={20} color={colors.textMuted} />
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

function BudgetsStep({
  draftsMinor,
  onChangeCap,
  onNext,
}: {
  draftsMinor: CapDrafts;
  onChangeCap: (categoryId: string, capMinor: number) => void;
  onNext: () => void;
}) {
  const { spacing } = useTheme();
  const { activeCategories, archive, unarchive } = useCategories();
  const { capFor, setCaps } = useBudgets();
  // The list as the step opened, so a category archived here stays to be undone.
  const [listed] = useState(activeCategories);
  const capMinorOf = (categoryId: string) => draftsMinor[categoryId] ?? capFor(categoryId) ?? 0;

  const save = () => {
    // Archived ones are left out, so each keeps the cap it had if it ever returns.
    setCaps(Object.fromEntries(activeCategories.map((c) => [c.id, capMinorOf(c.id)])));
    onNext();
  };

  return (
    <>
      <StepHeading
        title="Set your budgets"
        body="Choose the most you want to spend in each category per Cycle. Leave one blank to track it without a cap, or archive any you don’t need."
      />

      <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
        {listed.map((category) => (
          <CategoryCapRow
            key={category.id}
            category={category}
            capMinor={capMinorOf(category.id)}
            archived={!activeCategories.some((c) => c.id === category.id)}
            // An expense needs a category to count against, so the last one stays.
            canArchive={activeCategories.length > 1}
            onChangeCap={(capMinor) => onChangeCap(category.id, capMinor)}
            onArchive={() => archive(category.id)}
            onUndo={() => unarchive(category.id)}
          />
        ))}
      </View>

      <StepButton label="Continue" accessibilityLabel="Save budgets and continue" onPress={save} />
    </>
  );
}

function FirstExpenseStep({ onLog, onSkip }: { onLog: () => void; onSkip: () => void }) {
  const { badges } = useBadges();
  // Someone replaying this, or back after signing out, may have logged plenty.
  const isFirst = badges.some((b) => b.id === 'first-expense' && b.timesEarned === 0);
  return (
    <>
      <StepHeading
        title="You’re all set"
        body="Bought anything today? Log it now and start your streak. It only takes a few seconds."
      />
      <StepButton label={isFirst ? 'Log my first expense' : 'Log an expense'} onPress={onLog} />
      <StepButton label="Not now" plain onPress={onSkip} />
    </>
  );
}

export default function OnboardingScreen() {
  const { spacing } = useTheme();
  const router = useRouter();
  const { onboarded } = useSettings();
  // Read once: the payday step itself turns `onboarded` on.
  const [replaying] = useState(onboarded);
  const [step, setStep] = useState<Step>('welcome');
  // Drafts until Continue: a half-typed cap is a tiny one, and saving it would set
  // off the over-budget Alerts of someone replaying this with spend logged. Held
  // here so going back to check the payday doesn't lose them.
  const [draftsMinor, setDraftsMinor] = useState<CapDrafts>({});

  // To Home: under this screen when replaying, in place of it on a first run.
  const finish = () => router.dismissTo('/(tabs)');

  const logExpense = () => {
    finish();
    router.push('/quick-add');
  };

  const leaveBudgets = () => {
    setDraftsMinor({});
    setStep('first-expense');
  };

  const back = () => setStep(STEPS[STEPS.indexOf(step) - 1] ?? 'welcome');

  return (
    <GradientBackground>
      <SafeAreaView style={styles.fill}>
        <View
          style={[
            styles.row,
            styles.header,
            { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
          ]}
        >
          <KiraWordmark size={32} />
          <View style={[styles.row, { gap: spacing.sm }]}>
            {/* Up here so it stays in reach however long the category list is. */}
            {step === 'budgets' && (
              <PillButton
                label="Skip"
                accessibilityLabel="Skip budgets, changing no caps"
                onPress={leaveBudgets}
              />
            )}
            {step !== 'welcome' && (
              <RoundButton icon="chevron-back" label="Back" onPress={back} />
            )}
            {replaying && <RoundButton icon="close" label="Close" onPress={finish} />}
          </View>
        </View>

        {/* Keyed by step so each one opens scrolled to its top. */}
        <ScrollView
          key={step}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xl }}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {step === 'welcome' && <WelcomeStep onNext={() => setStep('payday')} />}
          {step === 'payday' && <PaydayStep onNext={() => setStep('budgets')} />}
          {step === 'budgets' && (
            <BudgetsStep
              draftsMinor={draftsMinor}
              onChangeCap={(categoryId, capMinor) =>
                setDraftsMinor((drafts) => ({ ...drafts, [categoryId]: capMinor }))
              }
              onNext={leaveBudgets}
            />
          )}
          {step === 'first-expense' && <FirstExpenseStep onLog={logExpense} onSkip={finish} />}
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { justifyContent: 'space-between', minHeight: 40 },
  preview: { width: '100%' },
  cta: { alignItems: 'center' },
  capRow: { minHeight: 48 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  archived: { opacity: 0.4 },
  capField: { width: 136 },
});
