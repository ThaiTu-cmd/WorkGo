import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { resolveMediaUrl } from '@/lib/env';

import { makeStyles } from './theme';

export function Avatar({ name, size = 40, uri }: { name: string; size?: number; uri?: string | null }) {
  const styles = useStyles();
  const letter = (String(name || '?').trim()[0] || '?').toUpperCase();
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? <Image source={{ uri: resolveMediaUrl(uri) }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        : <Text style={[styles.letter, { fontSize: size * 0.45 }]}>{letter}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  circle: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  letter: { color: colors.white, fontWeight: '700' },
}));
