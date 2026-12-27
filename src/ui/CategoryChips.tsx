// The category picker: one chip per active category. Archived ones are never
// offered (CONTEXT.md § Category).

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../design/theme';
import { useCategories } from '../store/categoryContext';
import { ioniconFor } from './categoryIcon';

export function CategoryChips({
  selectedId,
  guessed = false,
  onPick,
}: {
  selectedId: string | null;
  /** Whether the selection was guessed from the merchant rather than tapped. */
  guessed?: boolean;
  onPick: (categoryId: string) => void;
}) {
  const { colors, radius, typography, categoryColor } = useTheme();
  const { activeCategories } = useCategories();
  return (
    <View style={styles.chips}>
      {activeCategories.map((category) => {
        const selected = category.id === selectedId;
        const auto = selected && guessed;
        const tint = categoryColor(category.color);
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={
              auto ? `${category.name}, matched from the merchant` : category.name
            }
            onPress={() => onPick(category.id)}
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
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  autoTag: { marginLeft: 6, paddingHorizontal: 6, borderWidth: 1 },
});
