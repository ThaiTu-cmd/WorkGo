import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { resolveMediaUrl } from '@/lib/env';

import { fonts, makeStyles } from './theme';

export function Avatar({ name, size = 40, uri }: { name: string; size?: number; uri?: string | null }) {
  const styles = useStyles();
  const letter = (String(name || '?').trim()[0] || '?').toUpperCase();
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image
          source={{ uri: resolveMediaUrl(uri) }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
        />
      ) : (
        <Text style={[styles.letter, { fontSize: Math.round(size * 0.44) }]}>{letter}</Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  circle: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { color: colors.white, fontFamily: fonts.bold},
}));
