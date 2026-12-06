import { View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

/** The money bot's face: a rounded head with an antenna, drawn in the accent colour. */
export function BotAvatar({ size = 40, onAccent }: { size?: number; onAccent?: boolean }) {
  const { theme } = useTheme();
  const head = onAccent ? theme.onAccent : theme.accent;
  const face = onAccent ? theme.accent : theme.onAccent;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Line x1="20" y1="4" x2="20" y2="10" stroke={head} strokeWidth={2.5} strokeLinecap="round" />
      <Circle cx="20" cy="4" r="3" fill={head} />
      <Rect x="5" y="10" width="30" height="25" rx="10" fill={head} />
      <Circle cx="14.5" cy="21" r="3" fill={face} />
      <Circle cx="25.5" cy="21" r="3" fill={face} />
      <Rect x="14" y="27" width="12" height="2.6" rx="1.3" fill={face} />
    </Svg>
    </View>
  );
}
