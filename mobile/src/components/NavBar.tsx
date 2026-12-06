import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { usePathname } from 'expo-router';
import { TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, type IconName } from './Icon';

// Order matters: Home sits in the middle.
export const TABS = [
  { name: 'history', href: '/history', icon: 'history', label: 'History' },
  { name: 'insights', href: '/insights', icon: 'insights', label: 'Insights' },
  { name: 'index', href: '/', icon: 'home', label: 'Home' },
  { name: 'invest', href: '/invest', icon: 'invest', label: 'Invest' },
  { name: 'me', href: '/me', icon: 'me', label: 'Me' },
] as const;

const PILL_W = 56;
const BAR_PAD = 8;

function activeIndex(pathname: string): number {
  const i = TABS.findIndex((t) => t.href !== '/' && pathname.startsWith(t.href));
  return i === -1 ? 2 : i;
}

type NavButtonProps = TabTriggerSlotProps & { icon: IconName; label: string };

function NavButton({ isFocused, icon, label, ref, ...props }: NavButtonProps) {
  const { theme } = useTheme();
  return (
    <Pressable
      {...props}
      // TabTrigger's slot ref is typed for a generic View; Pressable renders a View.
      ref={ref as unknown as Ref<ComponentRef<typeof Pressable>>}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={styles.button}
    >
      <Icon name={icon} color={isFocused ? theme.navActiveIcon : theme.navIcon} size={icon === 'home' ? 23 : 22} />
    </Pressable>
  );
}

/** Floating pill nav. The lime highlight slides to the active tab. */
export function NavBar() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const index = activeIndex(usePathname());
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;

  const slot = width > 0 ? (width - BAR_PAD * 2) / TABS.length : 0;
  const target = BAR_PAD + index * slot + (slot - PILL_W) / 2;

  useEffect(() => {
    if (!slot) return;
    Animated.timing(x, {
      toValue: target,
      duration: 320,
      easing: Easing.bezier(0.3, 1.35, 0.5, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [target, slot, x]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (!width) x.setValue(BAR_PAD + index * ((w - BAR_PAD * 2) / TABS.length) + ((w - BAR_PAD * 2) / TABS.length - PILL_W) / 2);
    setWidth(w);
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <View onLayout={onLayout} style={[styles.bar, { backgroundColor: theme.nav }]}>
        {slot > 0 && (
          <Animated.View
            style={[styles.pill, { backgroundColor: theme.navActive, transform: [{ translateX: x }] }]}
          />
        )}
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} asChild>
            <NavButton icon={t.icon} label={t.label} />
          </TabTrigger>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20 },
  bar: {
    height: 62,
    borderRadius: 31,
    paddingHorizontal: BAR_PAD,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  pill: { position: 'absolute', left: 0, top: 9, width: PILL_W, height: 44, borderRadius: 22 },
  button: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
});
