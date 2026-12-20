// App entry. On Android it first registers the home-screen widget handler and the
// reminder-button handler, then starts the app.
import { Platform } from 'react-native';

if (Platform.OS === 'android') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { registerWidgetTaskHandler } = require('react-native-android-widget');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { widgetTaskHandler } = require('./src/widgets/taskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);

  // "✓ Done" on a habit reminder while the app is closed: tick it in the background.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const TaskManager = require('expo-task-manager');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ACTION_TASK, handleReminderAction } = require('./src/lib/habitActions');
  TaskManager.defineTask(ACTION_TASK, async ({ data }: { data: unknown }) => {
    if (data && typeof data === 'object' && 'actionIdentifier' in data) await handleReminderAction(data);
  });
  Notifications.registerTaskAsync(ACTION_TASK).catch(() => {});
}

import 'expo-router/entry';
