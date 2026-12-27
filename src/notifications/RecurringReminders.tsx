// Schedules a notification for the morning of each recurring expense's next few
// expected days (T12), so the prompt arrives without the app being open. Renders nothing.
//
// Rebuilt whenever the list changes: a charge logged early, or a subscription
// removed, must not be followed by a reminder about it.

import { useEffect } from 'react';
import { useRecurring } from '../store/recurringContext';
import { formatRecurringPrompt } from '../ui/format';
import { useAlerts } from './alertContext';
import { scheduleReminders } from './notifier';

export function RecurringReminders() {
  const { ready, recurring } = useRecurring();
  // Read so that turning notifications on schedules what was skipped until then.
  const { notificationsEnabled } = useAlerts();

  useEffect(() => {
    if (!ready) {
      return;
    }
    void scheduleReminders(
      recurring.flatMap((r) =>
        r.promptDays.map((day) => ({ day, title: r.merchant, body: formatRecurringPrompt(r) })),
      ),
    );
  }, [ready, recurring, notificationsEnabled]);

  return null;
}
