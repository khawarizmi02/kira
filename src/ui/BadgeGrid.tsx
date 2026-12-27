// Every Badge (T13): earned ones in colour, locked ones saying what earns them.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Badge, BadgeId } from '../core';
import { useTheme } from '../design/theme';
import { useBadges } from '../store/badgeContext';
import { BADGE_COPY, formatBadgeStatus } from './format';

const ICONS: Record<BadgeId, React.ComponentProps<typeof Ionicons>['name']> = {
  'first-expense': 'receipt',
  'first-no-spend-day': 'sparkles',
  'first-7-day-streak': 'flame',
  'streak-7': 'ribbon',
  'streak-30': 'medal',
  'streak-100': 'trophy',
  'under-every-cap': 'shield-checkmark',
};

function BadgeTile({ badge }: { badge: Badge }) {
  const { colors, radius, spacing, typography } = useTheme();
  const { name, howToEarn } = BADGE_COPY[badge.id];
  const earned = badge.timesEarned > 0;
  const status = formatBadgeStatus(badge);
  return (
    <View
      accessible
      accessibilityLabel={`${name}. ${status}. ${howToEarn}`}
      style={[
        styles.tile,
        {
          padding: spacing.md,
          borderRadius: radius.md,
          borderColor: colors.border,
          backgroundColor: earned ? colors.surface : 'transparent',
        },
      ]}
    >
      <Ionicons
        name={earned ? ICONS[badge.id] : 'lock-closed-outline'}
        size={26}
        color={earned ? colors.accent : colors.textMuted}
      />
      <Text
        style={{
          marginTop: spacing.sm,
          textAlign: 'center',
          fontFamily: typography.fontFamily.semibold,
          fontSize: typography.size.body,
          color: earned ? colors.textPrimary : colors.textSecondary,
        }}
      >
        {name}
      </Text>
      <Text
        style={{
          marginTop: spacing.xs,
          textAlign: 'center',
          fontFamily: typography.fontFamily.regular,
          fontSize: typography.size.caption,
          lineHeight: typography.lineHeight.caption,
          color: colors.textSecondary,
        }}
      >
        {howToEarn}
      </Text>
      <Text
        style={{
          marginTop: spacing.xs,
          fontFamily: typography.fontFamily.medium,
          fontSize: typography.size.caption,
          color: earned ? colors.success : colors.textSecondary,
        }}
      >
        {status}
      </Text>
    </View>
  );
}

export function BadgeGrid() {
  const { spacing } = useTheme();
  const { badges } = useBadges();
  return (
    <View style={[styles.grid, { gap: spacing.sm }]}>
      {badges.map((badge) => (
        <BadgeTile key={badge.id} badge={badge} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Two to a row, whatever the gap takes.
  tile: { flexGrow: 1, flexBasis: '45%', alignItems: 'center', borderWidth: 1 },
});
