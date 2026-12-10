import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font, radius, space } from '@/constants/theme';
import { useTheme } from '@/context/ThemeContext';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function T({
  children,
  v = 'body',
  color,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  v?: keyof typeof font;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[font[v], { color: color ?? c.text }, style]}>
      {children}
    </Text>
  );
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  refreshControl,
  edges = ['top'],
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  refreshControl?: React.ReactElement<any>;
  edges?: ('top' | 'bottom')[];
}) {
  const { c } = useTheme();
  const inner = padded ? { paddingHorizontal: space.lg, paddingBottom: 110 } : undefined;
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, padded && { paddingHorizontal: space.lg }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const { c, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: c.border,
    ...(isDark
      ? {}
      : { shadowColor: '#1E1B4B', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }),
  };
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [base, style, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
        {children}
      </Pressable>
    );
  return <View style={[base, style]}>{children}</View>;
}

export function GradientCard({ children, style, colors }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; colors?: string[] }) {
  const { c } = useTheme();
  return (
    <LinearGradient
      colors={(colors ?? c.heroGradient) as [string, string, ...string[]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ borderRadius: radius.xl, padding: space.xl, overflow: 'hidden' }, style]}
    >
      {children}
    </LinearGradient>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const { c } = useTheme();
  const h = small ? 38 : 52;
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? c.danger : variant === 'ghost' ? c.primary : c.text;
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: h, paddingHorizontal: small ? 14 : 20 }}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>
    </View>
  );
  const press = () => {
    Haptics.selectionAsync().catch(() => {});
    onPress?.();
  };
  return (
    <Pressable
      onPress={press}
      disabled={disabled || loading}
      style={({ pressed }) => [{ borderRadius: radius.md, overflow: 'hidden', opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}
    >
      {variant === 'primary' ? (
        <LinearGradient colors={c.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          {content}
        </LinearGradient>
      ) : (
        <View
          style={{
            backgroundColor: variant === 'secondary' ? c.surface2 : variant === 'danger' ? c.dangerBg : 'transparent',
            borderRadius: radius.md,
            borderWidth: variant === 'secondary' ? 1 : 0,
            borderColor: c.border,
          }}
        >
          {content}
        </View>
      )}
    </Pressable>
  );
}

export function Input({ label, icon, style, ...props }: TextInputProps & { label?: string; icon?: IconName }) {
  const { c } = useTheme();
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ marginBottom: space.md }}>
      {label ? (
        <T v="small" color={c.muted} style={{ marginBottom: 6 }}>
          {label}
        </T>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: props.multiline ? 'flex-start' : 'center',
          backgroundColor: c.surface2,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: focus ? c.primary : c.border,
          paddingHorizontal: 14,
        }}
      >
        {icon ? <Ionicons name={icon} size={18} color={c.faint} style={{ marginRight: 8, marginTop: props.multiline ? 14 : 0 }} /> : null}
        <TextInput
          placeholderTextColor={c.faint}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={[{ flex: 1, color: c.text, fontSize: 15, minHeight: 50, paddingVertical: 12 }, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
          {...props}
        />
      </View>
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: radius.pill,
        backgroundColor: active ? c.primary : c.surface2,
        borderWidth: 1,
        borderColor: active ? c.primary : c.border,
        marginRight: 8,
      }}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? '#fff' : c.muted} /> : null}
      <Text style={{ color: active ? '#fff' : c.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'muted' }) {
  const { c } = useTheme();
  const map = {
    primary: [c.primaryBg, c.primary],
    success: [c.successBg, c.success],
    warning: [c.warningBg, c.warning],
    danger: [c.dangerBg, c.danger],
    muted: [c.surface2, c.muted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function IconBubble({ name, color, bg, size = 40 }: { name: IconName; color?: string; bg?: string; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: bg ?? c.primaryBg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={size * 0.5} color={color ?? c.primary} />
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.md }}>
      <T v="h3">{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <T v="small" color={c.primary}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Header({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: 12 }}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <T v="h2" numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T v="small" color={c.muted} numberOfLines={1}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, gap: 10 }}>
      <IconBubble name={icon} size={64} />
      <T v="h3" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? (
        <T v="small" color={c.muted} style={{ textAlign: 'center' }}>
          {body}
        </T>
      ) : null}
      {action}
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { c } = useTheme();
  return (
    <View
      style={{ backgroundColor: c.dangerBg, borderRadius: radius.md, padding: space.md, flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: space.sm }}
    >
      <Ionicons name="alert-circle" size={20} color={c.danger} />
      <T v="small" color={c.danger} style={{ flex: 1 }}>
        {message}
      </T>
      {onRetry ? (
        <Pressable onPress={onRetry} hitSlop={8}>
          <T v="small" color={c.danger} style={{ fontWeight: '800' }}>
            Retry
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Skeleton({ h = 20, w = '100%', style }: { h?: number; w?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [op] = React.useState(() => new Animated.Value(0.4));
  React.useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(op, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(op, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [op]);
  return <Animated.View style={[{ height: h, width: w, borderRadius: 10, backgroundColor: c.surface2, opacity: op }, style]} />;
}

export function SampleDataBanner() {
  const { c } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: c.warningBg, borderRadius: radius.md, padding: 10, gap: 8, marginTop: space.md }]}>
      <Ionicons name="flask" size={16} color={c.warning} />
      <T v="small" color={c.warning} style={{ flex: 1 }}>
        Demo mode: all figures are SAMPLE data, generated for exploration.
      </T>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
