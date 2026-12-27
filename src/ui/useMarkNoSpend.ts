// Marking a No-Spend Day and celebrating it, the same way from Home and from the
// No-Spend screen.

import type { LocalDay } from '../core';
import { useStreak } from '../store/streakContext';
import { formatNoSpendCelebration } from './format';
import { useToast } from './Toast';

export function useMarkNoSpend(): (day: LocalDay) => void {
  const { markNoSpend } = useStreak();
  const { show } = useToast();
  return (day) => show(formatNoSpendCelebration(markNoSpend(day)), 'celebration');
}
