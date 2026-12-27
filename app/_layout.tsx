// Root layout: theme + navigation stack (tab shell + QuickAdd modal).

import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { ThemeProvider, useTheme } from '../src/design/theme';
import { StoreProvider } from '../src/store/storeContext';
import { CategoryProvider } from '../src/store/categoryContext';
import { ExpenseProvider } from '../src/store/expenseContext';
import { RuleProvider } from '../src/store/ruleContext';
import { RecurringProvider } from '../src/store/recurringContext';
import { StreakProvider } from '../src/store/streakContext';
import { BadgeProvider } from '../src/store/badgeContext';
import { BudgetProvider } from '../src/store/budgetContext';
import { AlertProvider } from '../src/notifications/alertContext';
import { RecurringReminders } from '../src/notifications/RecurringReminders';
import { SettingsProvider, useSettings } from '../src/store/settingsContext';
import { ToastProvider } from '../src/ui/Toast';

/**
 * Keep a user on onboarding until they have picked a payday — every Cycle-scoped
 * view would be built on a guess — and after signing out. An onboarded one is left
 * alone there, since they may be replaying it; the screen has its own ways out.
 *
 * Redirecting from an effect rather than rendering a `<Redirect>` because the
 * answer only exists after the encrypted store has been read.
 */
function useOnboardingGate() {
  const { ready, onboarded } = useSettings();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (!onboarded && segments[0] !== 'onboarding') {
      router.replace('/onboarding');
    }
  }, [ready, onboarded, segments, router]);
}

function RootStack() {
  const { scheme } = useTheme();
  const { ready } = useSettings();
  useOnboardingGate();

  // Hold the first frame until the store has answered: rendering the tabs and
  // then bouncing to onboarding would flash a dashboard with no Cycle behind it.
  if (!ready) {
    return null;
  }

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen
          name="quick-add"
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen
          name="refund"
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen
          name="no-spend"
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen
          name="declare-recurring"
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen
          name="confirm-recurring/[id]"
          options={{ presentation: 'modal' }}
        />
        {/* A plain screen, not a modal: on iOS a modal would cover the toast that
            each receipt in a batch is saved with. */}
        <Stack.Screen name="scan" />
        {/* Category detail is an overlay over whichever screen opened it, so a
            user checking a budget doesn't lose their place. */}
        <Stack.Screen
          name="category/[id]"
          options={{ presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <StoreProvider>
            <SettingsProvider>
              <CategoryProvider>
                {/* Rules resolve to categories, so they nest inside them. */}
                <RuleProvider>
                  <ExpenseProvider>
                    {/* The Streak and recurring expenses derive from logged
                        expenses, so they nest inside them. */}
                    <StreakProvider>
                      <RecurringProvider>
                        {/* Budgets derive from settings, categories and
                            expenses, so they nest inside them all. */}
                        <BudgetProvider>
                          {/* Badges and Alerts follow the budgets, so they nest
                              inside them. The toast host wraps the stack so any
                              screen can raise one, and it draws over whatever is on
                              top. */}
                          <BadgeProvider>
                            <AlertProvider>
                              <RecurringReminders />
                              <ToastProvider>
                                <RootStack />
                              </ToastProvider>
                            </AlertProvider>
                          </BadgeProvider>
                        </BudgetProvider>
                      </RecurringProvider>
                    </StreakProvider>
                  </ExpenseProvider>
                </RuleProvider>
              </CategoryProvider>
            </SettingsProvider>
          </StoreProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
