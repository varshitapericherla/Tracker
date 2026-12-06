import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const ACTION_W = 84;
/** Row position when open: Edit shows on the right (row moved left), Delete on the left (row moved right). */
const EDIT_X = -ACTION_W;
const DELETE_X = ACTION_W;

/** Only one row open at a time. */
let closeOpenRow: (() => void) | null = null;

/** Short swipe left → Edit. Short swipe right → Delete. One button each side, then tap it. */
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
  const [pos, setPos] = useState(0);
  const useNative = Platform.OS !== 'web';

  const animateTo = (to: number) => {
    Animated.spring(x, { toValue: to, useNativeDriver: useNative, bounciness: 0, speed: 22 }).start();
    setPos(to);
  };
  const close = () => animateTo(0);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        if (closeOpenRow && closeOpenRow !== closeRef.current) closeOpenRow();
        x.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        x.setValue(Math.max(EDIT_X - 16, Math.min(DELETE_X + 16, posRef.current + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const end = posRef.current + g.dx;
        // A third of a button (or a quick flick) is enough to open a side.
        let to = 0;
        if (end < -ACTION_W / 3 || (g.vx < -0.4 && posRef.current <= 0)) to = EDIT_X;
        else if (end > ACTION_W / 3 || (g.vx > 0.4 && posRef.current >= 0)) to = DELETE_X;
        if (posRef.current !== 0 && Math.sign(to) !== Math.sign(posRef.current)) to = 0; // swiping back closes
        animateRef.current(to);
        if (to !== 0) closeOpenRow = closeRef.current;
      },
      onPanResponderTerminate: () => animateRef.current(posRef.current),
    }),
  ).current;

  // PanResponder is created once, so it reads the latest values through refs.
  const posRef = useRef(pos);
  const closeRef = useRef(close);
  const animateRef = useRef(animateTo);
  posRef.current = pos;
  closeRef.current = close;
  animateRef.current = animateTo;

  useEffect(() => {
    if (disabled && pos !== 0) close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  if (disabled) return <>{children}</>;

  const hidden = (open: boolean) => ({
    'aria-hidden': !open,
    accessibilityElementsHidden: !open,
    importantForAccessibility: open ? ('auto' as const) : ('no-hide-descendants' as const),
  });

  return (
    <View style={styles.wrap}>
      {/* Delete sits on the left, under the row; seen when the row moves right. */}
      <Animated.View
        style={[styles.side, styles.left, { opacity: x.interpolate({ inputRange: [0, 8], outputRange: [0, 1], extrapolate: 'clamp' }) }]}
        {...hidden(pos > 0)}
      >
        <Pressable
          onPress={() => {
            close();
            onDelete();
          }}
          accessibilityRole="button"
          style={[styles.action, { backgroundColor: theme.danger }]}
        >
          <Text style={[styles.actionText, { color: '#fff' }]}>Delete</Text>
        </Pressable>
      </Animated.View>
      {/* Edit sits on the right; seen when the row moves left. */}
      <Animated.View
        style={[styles.side, styles.right, { opacity: x.interpolate({ inputRange: [-8, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
        {...hidden(pos < 0)}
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
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: theme.bg }} {...pan.panHandlers}>
        {children}
        {pos !== 0 ? <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close actions" /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', overflow: 'hidden', borderRadius: 14 },
  side: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row' },
  left: { left: 0 },
  right: { right: 0 },
  action: { width: ACTION_W, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: fonts.bold, fontSize: 13 },
});
