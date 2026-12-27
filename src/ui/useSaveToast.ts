// The toast after logging an entry (spec story 52), the same from every way of
// logging one.

import { isRefund, saveFeedback, type Entry } from '../core';
import { useBudgets } from '../store/budgetContext';
import { useStreak } from '../store/streakContext';
import { formatSaveFeedback } from './format';
import { toneFor, useToast } from './Toast';

/** Shows where the save of a just-logged entry left its category or the Streak. */
export function useSaveToast(): (entry: Entry) => void {
  const { viewAfter } = useBudgets();
  const { streak, streakAfter } = useStreak();
  const { show } = useToast();
  return (entry) => {
    // The state the save *landed* on, not the one it started from: `viewAfter`
    // and `streakAfter` count the new entry that React hasn't re-rendered the
    // providers with yet. The push notification for a crossing is the
    // AlertProvider's job — this is only the in-app half.
    const feedback = saveFeedback(viewAfter(entry.categoryId, [entry]), {
      before: streak,
      after: streakAfter(entry),
    });
    show(formatSaveFeedback(feedback, isRefund(entry) ? 'refund' : 'expense'), toneFor(feedback));
  };
}
