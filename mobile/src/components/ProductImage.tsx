import { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { resolveMediaUrl } from '../lib/api-config';
import { colors } from '../theme/tokens';

export function ProductImage({ path, name, style }: { path?: string | null; name: string; style: StyleProp<ViewStyle> }) {
  const [failedPath, setFailedPath] = useState<string | null>();
  let uri: string | undefined;
  if (path && failedPath !== path) {
    try { uri = resolveMediaUrl(path); } catch { /* Show the image fallback. */ }
  }
  return (
    <View style={[styles.frame, style]} accessible accessibilityRole="image" accessibilityLabel={uri ? `Ảnh ${name}` : `Chưa có ảnh ${name}`}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedPath(path)} /> : (
        <Text style={styles.placeholder}>Threadline</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', justifyContent: 'center', alignItems: 'center', backgroundColor: colors.card },
  placeholder: { color: colors.muted, fontFamily: 'ThreadlineLora', fontSize: 13 },
});
