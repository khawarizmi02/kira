// Acting on a recurring prompt. Logging takes one tap; anything that needs a choice
// goes through the form.

import { useRouter } from 'expo-router';
import { confirmRecurring, type RecurringExpense } from '../core';
import { useExpenses } from '../store/expenseContext';
import { useSaveToast } from './useSaveToast';

export function useConfirmRecurring() {
  const router = useRouter();
  const { log } = useExpenses();
  const showSaved = useSaveToast();

  /** Open the form on this prompt, to change it before logging. */
  const edit = ({ id }: RecurringExpense) =>
    router.push({ pathname: '/confirm-recurring/[id]', params: { id } });

  /** Log it as predicted — unless its category was archived, which only the user can settle. */
  const confirm = (recurring: RecurringExpense) => {
    if (recurring.categoryId === undefined) {
      edit(recurring);
    } else {
      showSaved(log(confirmRecurring(recurring)));
    }
  };

  return { confirm, edit };
}
