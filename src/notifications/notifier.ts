// Notification adapter — the thin layer that *delivers* an Alert (T6) or a reminder
// that a recurring expense is due (T12).
//
// The core decides whether one is due; this only puts it on screen. Kira is
// local-first and on-device, so these are local notifications, not push messages from a server — the user's spending
// never leaves the phone to trigger one.
//
// Everything here is permission-gated and best-effort: a denied prompt, or a
// host that can't post notifications at all, must never stop an expense from
// being saved or the in-app toast from appearing.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { fromLocalDay, type LocalDay } from '../core';

/** Android needs a channel before anything can be posted to it. */
const CHANNEL_ID = 'budget-alerts';
const REMINDER_CHANNEL_ID = 'recurring-reminders';

/** Marks the scheduled notifications that are reminders, so only those are replaced. */
const REMINDER_ID_PREFIX = 'recurring-reminder-';

/** The local hour a reminder arrives. */
const REMINDER_HOUR = 9;

export interface NotificationMessage {
  readonly title: string;
  readonly body: string;
}

// Foreground alerts are the common case here — the user has just saved an
// expense inside the app — so the banner is shown rather than swallowed.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Remembered for the session so a user who has already answered isn't asked
 * again on every crossing. The OS keeps the durable answer; this only avoids
 * re-entering the prompt flow within one run.
 */
let permission: boolean | null = null;

async function ensureChannel(id: string, name: string): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(id, {
    name,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** Whether Kira may post notifications *right now*, without ever prompting. */
export async function readNotificationPermission(): Promise<boolean> {
  try {
    const { granted } = await Notifications.getPermissionsAsync();
    // The user may have changed it in the device settings since it was remembered.
    if (permission !== null) {
      permission = granted;
    }
    return granted;
  } catch {
    return false;
  }
}

/**
 * Whether Kira may post notifications, asking once if the user hasn't decided.
 *
 * Asked lazily, at the first crossing rather than at app start: the prompt then
 * arrives attached to a warning the user can see the point of, instead of as an
 * unexplained interruption during onboarding.
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (permission !== null) {
    return permission;
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted
      ? true
      : current.canAskAgain
        ? (await Notifications.requestPermissionsAsync()).granted
        : false;
    permission = granted;
    return granted;
  } catch {
    // No notification support on this host (a bare Expo Go build, say). Nothing
    // is broken — the toast still tells the user where they stand.
    permission = false;
    return false;
  }
}

/** Post one notification now, or do nothing if Kira isn't allowed to. */
export async function notify(message: NotificationMessage): Promise<void> {
  if (!(await ensureNotificationPermission())) {
    return;
  }
  try {
    await ensureChannel(CHANNEL_ID, 'Budget alerts');
    await Notifications.scheduleNotificationAsync({
      content: { title: message.title, body: message.body },
      // A null trigger delivers immediately; the Alert is about spend that has
      // already happened, so there is nothing to wait for.
      trigger: null,
    });
  } catch {
    // Delivery is best-effort: a failed post must not fail the save behind it.
  }
}

export interface Reminder extends NotificationMessage {
  /** The day to deliver it. */
  readonly day: LocalDay;
}

/** The replacement in progress; the next one waits, or their steps would interleave. */
let reminding: Promise<void> = Promise.resolve();

/**
 * Replace every scheduled reminder with these. Never asks for permission: a list
 * changing in the background is no moment for a prompt.
 */
export function scheduleReminders(reminders: readonly Reminder[]): Promise<void> {
  reminding = reminding.then(() => replaceReminders(reminders));
  return reminding;
}

async function replaceReminders(reminders: readonly Reminder[]): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const { identifier } of scheduled) {
      if (identifier.startsWith(REMINDER_ID_PREFIX)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
    if (reminders.length === 0 || !(await readNotificationPermission())) {
      return;
    }
    await ensureChannel(REMINDER_CHANNEL_ID, 'Recurring expenses');
    for (const [index, { day, title, body }] of reminders.entries()) {
      const date = fromLocalDay(day);
      date.setHours(REMINDER_HOUR);
      await Notifications.scheduleNotificationAsync({
        identifier: `${REMINDER_ID_PREFIX}${index}`,
        content: { title, body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: REMINDER_CHANNEL_ID,
        },
      });
    }
  } catch {
    // Best-effort like `notify`: the prompt still waits on Home.
  }
}
