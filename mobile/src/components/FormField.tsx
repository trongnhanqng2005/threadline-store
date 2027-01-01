import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radii, space } from '../theme/tokens';

export function FormField({ label, value, onChangeText, error, keyboardType, secureTextEntry, autoCapitalize = 'none', hint, editable = true }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  hint?: string;
  editable?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        editable={editable}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        placeholderTextColor={colors.muted}
        selectionColor={colors.ink}
        style={[styles.input, error ? styles.invalid : undefined, !editable ? styles.readonly : undefined]}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radii.sm, backgroundColor: colors.card, color: colors.ink, paddingHorizontal: space.md, fontSize: 16 },
  invalid: { borderColor: colors.danger },
  readonly: { color: colors.muted, backgroundColor: colors.paper },
  error: { color: colors.danger, fontSize: 13 },
});
