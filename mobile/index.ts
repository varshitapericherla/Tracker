// App entry. On Android it first registers the home-screen widget handler, then starts the app.
import { Platform } from 'react-native';

if (Platform.OS === 'android') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { registerWidgetTaskHandler } = require('react-native-android-widget');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { widgetTaskHandler } = require('./src/widgets/taskHandler');
  registerWidgetTaskHandler(widgetTaskHandler);
}

import 'expo-router/entry';
