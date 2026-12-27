// One logged entry as a list row — shared by Home's recent list, History and
// category detail. A Refund reads as a minus, matching what it does to the totals
// printed around it.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { findCategory, isRefund, spendOf, type CaptureSource, type Entry } from '../core';
import { useTheme } from '../design/theme';
import { useCategories } from '../store/categoryContext';
import { ioniconFor } from './categoryIcon';
import { formatMoney } from './format';

/** How a captured Expense is tagged; a manual one needs no tag. */
const SOURCE_TAGS: Record<CaptureSource, string | null> = {
  manual: null,
  ocr: 'Scanned',
  'recurring-confirmed': 'Recurring',
};

export function ExpenseRow({ entry }: { entry: Entry }) {
  const { colors, spacing, typography, radius, categoryColor } = useTheme();
  const { categories } = useCategories();

  // Resolved from the full list, archived included: a past entry keeps its
  // category even after the user archives it (see CONTEXT.md § Category).
  const category = findCategory(categories, entry.categoryId);
  const tint = category ? categoryColor(category.color) : colors.textMuted;
  const refund = isRefund(entry);
  const merchant = refund ? '' : entry.merchant;
  // Merchant is the headline when known; otherwise the category carries the row.
  const title = merchant || category?.name || (refund ? 'Refund' : 'Expense');
  // The category only repeats below the title when the merchant is the title.
  const subtitle = [
    merchant ? category?.name : null,
    refund ? 'Refund' : SOURCE_TAGS[entry.source],
    entry.note,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.row, { paddingVertical: spacing.sm }]}>
      <View
        style={[
          styles.icon,
          { backgroundColor: tint, borderRadius: radius.md },
        ]}
      >
        <Ionicons name={ioniconFor(category?.icon ?? '')} size={17} color="#FFFFFF" />
      </View>

      <View style={[styles.body, { marginLeft: spacing.md }]}>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: typography.fontFamily.medium,
            fontSize: typography.size.body,
            color: colors.textPrimary,
          }}
        >
          {title}
        </Text>
        {subtitle !== '' && (
          <Text
            numberOfLines={1}
            style={{
              fontFamily: typography.fontFamily.regular,
              fontSize: typography.size.caption,
              color: colors.textSecondary,
            }}
          >
            {subtitle}
          </Text>
        )}
      </View>

      <Text
        style={{
          fontFamily: typography.fontFamily.semibold,
          fontSize: typography.size.body,
          color: refund ? colors.success : colors.textPrimary,
        }}
      >
        {formatMoney(spendOf(entry))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
});
