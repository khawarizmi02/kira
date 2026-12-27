// Profile (T13): the Streak and its best run, every Badge, the settings, and what
// happens to the user's data.

import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ALERT_THRESHOLDS } from '../../src/core';
import { BadgeGrid } from '../../src/ui/BadgeGrid';
import { GradientBackground } from '../../src/ui/GradientBackground';
import { SettingRow } from '../../src/ui/SettingRow';
import { useToast } from '../../src/ui/Toast';
import {
  CURRENCY_SYMBOL,
  formatDayCount,
  formatOrdinalDay,
  formatPercent,
} from '../../src/ui/format';
import { useTheme } from '../../src/design/theme';
import { useAlerts } from '../../src/notifications/alertContext';
import { useSettings } from '../../src/store/settingsContext';
import { useStreak } from '../../src/store/streakContext';

/** "80% and 100%" — the fixed thresholds, named from the core's own list. */
const THRESHOLD_LABEL = ALERT_THRESHOLDS.map((t) => formatPercent(t)).join(' and ');

function SectionTitle({ children }: { children: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={{
        marginTop: spacing.xl,
        marginBottom: spacing.sm,
        fontFamily: typography.fontFamily.semibold,
        fontSize: typography.size.label,
        color: colors.textPrimary,
      }}
    >
      {children}
    </Text>
  );
}

function StreakStat({ label, days }: { label: string; days: number }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View accessible style={styles.stat}>
      <Text
        style={{
          fontFamily: typography.fontFamily.bold,
          fontSize: typography.size.title,
          lineHeight: typography.lineHeight.title,
          color: colors.textPrimary,
        }}
      >
        {formatDayCount(days)}
      </Text>
      <Text
        style={{
          marginTop: spacing.xs,
          fontFamily: typography.fontFamily.regular,
          fontSize: typography.size.caption,
          color: colors.textSecondary,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function PrivacyCard() {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View
      style={{
        marginTop: spacing.xl,
        padding: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
      }}
    >
      <View style={[styles.row, { gap: spacing.sm }]}>
        <Ionicons name="lock-closed-outline" size={20} color={colors.success} />
        <Text
          accessibilityRole="header"
          style={{
            flex: 1,
            fontFamily: typography.fontFamily.semibold,
            fontSize: typography.size.label,
            color: colors.textPrimary,
          }}
        >
          Your spending stays yours
        </Text>
      </View>
      <Text
        style={{
          marginTop: spacing.sm,
          fontFamily: typography.fontFamily.regular,
          fontSize: typography.size.body,
          lineHeight: typography.lineHeight.body,
          color: colors.textSecondary,
        }}
      >
        Kira never asks for your bank login and never sells your data. What you log is encrypted
        on this device, and receipt photos are read here, then deleted.
      </Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const { cycleStartDay, signOut } = useSettings();
  const { streak, longest } = useStreak();
  const { notificationsEnabled, enableNotifications } = useAlerts();
  const { show } = useToast();

  // Only the OS can undo a grant, so the row asks once and then explains where
  // the switch lives — it never pretends to a toggle it doesn't own.
  const onNotificationsPress = async () => {
    if (notificationsEnabled) {
      show('Notifications are on. Turn them off in your device settings.');
      return;
    }
    if (!(await enableNotifications())) {
      show('Notifications are off. Enable them for Kira in your device settings.', 'warning');
    }
  };

  const confirmSignOut = () =>
    Alert.alert(
      'Sign out of Kira?',
      'You’ll go back to the welcome screen. Kira has no account, so everything you’ve logged stays on this device for when you return.',
      [
        { text: 'Cancel', style: 'cancel' },
        // The root layout takes a signed-out user to onboarding.
        { text: 'Sign out', onPress: signOut },
      ],
    );

  return (
    <GradientBackground>
      <SafeAreaView style={styles.fill}>
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            // Clear of the floating ＋ button.
            paddingBottom: spacing.xxxl * 2,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: typography.fontFamily.bold,
              fontSize: typography.size.display,
              lineHeight: typography.lineHeight.display,
              color: colors.textPrimary,
            }}
          >
            Profile
          </Text>

          <View
            style={[
              styles.row,
              {
                marginTop: spacing.lg,
                padding: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <StreakStat label="Current streak" days={streak.days} />
            <StreakStat label="Longest streak" days={longest} />
          </View>

          <SectionTitle>Badges</SectionTitle>
          <BadgeGrid />

          <SectionTitle>Settings</SectionTitle>
          <View style={{ gap: spacing.md }}>
            <SettingRow
              icon="pricetags-outline"
              label="Manage categories"
              opens
              onPress={() => router.push('/categories')}
            />
            <SettingRow
              icon="calendar-outline"
              label="Cycle start day"
              value={formatOrdinalDay(cycleStartDay)}
              opens
              accessibilityHint="Choose the day of the month your budgets reset"
              onPress={() => router.push('/cycle-start-day')}
            />
            <SettingRow
              icon="alert-circle-outline"
              label="Over-budget alerts"
              detail={`Once at ${THRESHOLD_LABEL} of a cap, each Cycle`}
            />
            <SettingRow
              icon={notificationsEnabled ? 'notifications-outline' : 'notifications-off-outline'}
              label="Notifications"
              detail="For alerts and recurring expenses"
              value={notificationsEnabled ? 'On' : 'Off'}
              onPress={onNotificationsPress}
            />
            <SettingRow
              icon="cash-outline"
              label="Currency"
              value={`Ringgit (${CURRENCY_SYMBOL})`}
            />
            <SettingRow icon="phone-portrait-outline" label="Your data" value="On this device" />
          </View>

          <PrivacyCard />

          <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
            <SettingRow
              icon="refresh-outline"
              label="Replay onboarding"
              opens
              onPress={() => router.push('/onboarding')}
            />
            <SettingRow icon="log-out-outline" label="Sign out" onPress={confirmSignOut} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1 },
});
