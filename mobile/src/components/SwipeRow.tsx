import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const ACTION_W = 76;
const OPEN_X = -ACTION_W * 2;

/** Only one row open at a time. */
let closeOpenRow: (() => void) | null = null;

/** Swipe left to reveal Edit and Delete. Delete asks once more ("Sure?") before running. */
export function SwipeRow({
  children,
  onEdit,
  onDelete,
  disabled,
}: {
  children: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const x = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const useNative = Platform.OS !== 'web';

  const animateTo = (to: number) => {
    Animated.spring(x, { toValue: to, useNativeDriver: useNative, bounciness: 0, speed: 20 }).start();
    setOpen(to !== 0);
    if (to === 0) setSure(false);
  };
  const close = () => animateTo(0);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        if (closeOpenRow && closeOpenRow !== closeRef.current) closeOpenRow();
        x.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        const base = openRef.current ? OPEN_X : 0;
        x.setValue(Math.max(OPEN_X - 20, Math.min(0, base + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const base = openRef.current ? OPEN_X : 0;
        const end = base + g.dx;
        if (end < OPEN_X / 2 || g.vx < -0.5) {
          animateRef.current(OPEN_X);
          closeOpenRow = closeRef.current;
        } else {
          animateRef.current(0);
        }
      },
      onPanResponderTerminate: () => animateRef.current(openRef.current ? OPEN_X : 0),
    }),
  ).current;

  // PanResponder is created once, so it reads the latest values through refs.
  const openRef = useRef(open);
  const closeRef = useRef(close);
  const animateRef = useRef(animateTo);
  openRef.current = open;
  closeRef.current = close;
  animateRef.current = animateTo;

  useEffect(() => {
    if (disabled && open) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  if (disabled) return <>{children}</>;

  return (
    <View style={styles.wrap}>
      {/* Hidden from screen readers until revealed; tapping the row edits anyway. */}
      <Animated.View
        style={[styles.actions, { opacity: x.interpolate({ inputRange: [-8, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
        aria-hidden={!open}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      >
        <Pressable
          onPress={() => {
            close();
            onEdit();
          }}
          accessibilityRole="button"
          style={[styles.action, { backgroundColor: theme.card2 }]}
        >
          <Text style={[styles.actionText, { color: theme.text }]}>Edit</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (!sure) return setSure(true);
            close();
            onDelete();
          }}
          accessibilityRole="button"
          style={[styles.action, { backgroundColor: theme.danger }]}
        >
          <Text style={[styles.actionText, { color: '#fff' }]}>{sure ? 'Sure?' : 'Delete'}</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: theme.bg }} {...pan.panHandlers}>
        {children}
        {open ? <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close actions" /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', overflow: 'hidden', borderRadius: 14 },
  actions: { position: 'absolute', right: 0, top: 0, bottom: 0, flexDirection: 'row' },
  action: { width: ACTION_W, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: fonts.bold, fontSize: 13 },
});
