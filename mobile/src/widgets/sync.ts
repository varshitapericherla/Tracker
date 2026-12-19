// Inside the app: save the latest numbers for the widgets and redraw them (Android only).
import { Platform } from 'react-native';
import type { Habit, Insights } from '@/api/types';
import { clearSnapshot, habitsPart, monthPart, saveSnapshot } from './data';

async function redraw(names: string[]) {
  if (Platform.OS !== 'android') return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requestWidgetUpdate } = require('react-native-android-widget');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderFor } = require('./taskHandler');
  const { loadSnapshot } = await import('./data');
  const snap = await loadSnapshot();
  for (const widgetName of names) {
    await requestWidgetUpdate({ widgetName, renderWidget: () => renderFor(widgetName, snap) }).catch(() => {});
  }
}

export async function updateMonthWidget(i: Insights) {
  if (Platform.OS !== 'android') return;
  await saveSnapshot({ month: monthPart(i) });
  await redraw(['SpentMonth']);
}

export async function updateHabitsWidget(list: Habit[]) {
  if (Platform.OS !== 'android') return;
  await saveSnapshot({ habits: habitsPart(list) });
  await redraw(['TodayHabits']);
}

/** Sign out: widgets stop showing this account's numbers. */
export async function clearWidgets() {
  if (Platform.OS !== 'android') return;
  await clearSnapshot();
  await redraw(['SpentMonth', 'TodayHabits']);
}
