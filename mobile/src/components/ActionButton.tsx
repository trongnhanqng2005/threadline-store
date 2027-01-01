import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radii, space } from '../theme/tokens';

export function ActionButton({ title, onPress, disabled = false, loading = false, secondary = false }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  secondary?: boolean;
}) {
  const unavailable = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary ? styles.secondary : styles.primary, pressed && !unavailable && styles.pressed, unavailable && styles.unavailable]}
    >
      {loading ? <ActivityIndicator color={secondary ? colors.ink : colors.card} /> : <Text style={[styles.label, secondary ? styles.secondaryLabel : styles.primaryLabel]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  primary: { backgroundColor: colors.ink },
  secondary: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.ink },
  label: { fontSize: 16, fontWeight: '600' },
  primaryLabel: { color: colors.card },
  secondaryLabel: { color: colors.ink },
  pressed: { opacity: 0.76 },
  unavailable: { opacity: 0.55 },
});
