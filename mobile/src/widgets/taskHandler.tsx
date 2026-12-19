// Runs on the phone in the background when Android asks a widget to draw or refresh
// (added, every 30 minutes, resized). The app may be closed, so it reads the saved snapshot
// and tries a fresh one from the server.
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import * as SecureStore from 'expo-secure-store';
import { fetchSnapshot, loadSnapshot, type WidgetSnapshot } from './data';
import { HabitsWidget, QuickAddWidget, SpentWidget, WIDGET_NAMES } from './Widgets';

export function renderFor(name: string, snap: WidgetSnapshot | null) {
  if (name === WIDGET_NAMES.spent) return <SpentWidget snap={snap} />;
  if (name === WIDGET_NAMES.habits) return <HabitsWidget snap={snap} />;
  return <QuickAddWidget />;
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const name = props.widgetInfo.widgetName;
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      let snap = await loadSnapshot();
      props.renderWidget(renderFor(name, snap)); // show something at once
      if (name === WIDGET_NAMES.add) return;
      const token = await SecureStore.getItemAsync('tracker.token').catch(() => null);
      if (!token) return;
      const fresh = await fetchSnapshot(token);
      if (fresh) {
        snap = fresh;
        props.renderWidget(renderFor(name, snap));
      }
      return;
    }
    default:
      return;
  }
}
