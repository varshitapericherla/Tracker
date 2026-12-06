import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAiStatus } from '@/api/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { BotAvatar } from './BotAvatar';

/** Say hello once per app session, not on every screen visit. */
let greeted = false;

/** Floating money bot above the nav bar. Opens the chat. Hidden when AI is off on the server. */
export function AiBotButton() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: ai } = useAiStatus();
  const [hint, setHint] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== 'web';

  useEffect(() => {
    if (!ai?.enabled || greeted) return;
    greeted = true;
    setHint(true);
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: native }),
      Animated.delay(3500),
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: native }),
    ]).start(() => setHint(false));
  }, [ai?.enabled, fade, native]);

  if (!ai?.enabled) return null;
  const bottom = Math.max(insets.bottom, 12) + 84;

  return (
    <>
      {hint ? (
        <Animated.View pointerEvents="none" style={[styles.hint, { bottom: bottom + 10, backgroundColor: theme.text, opacity: fade }]}>
          <Text style={[styles.hintText, { color: theme.bg }]}>Ask me about your money</Text>
        </Animated.View>
      ) : null}
      <Pressable
        onPress={() => router.push('/ask')}
        accessibilityRole="button"
        accessibilityLabel="Ask the money bot"
        style={({ pressed }) => [
          styles.button,
          { bottom, backgroundColor: theme.card, borderColor: theme.accent, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}
      >
        <BotAvatar size={34} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 18,
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  hint: { position: 'absolute', right: 84, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  hintText: { fontFamily: fonts.bold, fontSize: 12 },
});
