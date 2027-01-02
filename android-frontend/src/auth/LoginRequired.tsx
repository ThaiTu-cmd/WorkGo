import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { Button, Card, font, fonts, makeStyles, Screen, spacing, useColors } from '@/ui';
import { useT } from '@/i18n';

// Inline state for a protected screen seen by a guest.
export function LoginRequired({ message, edges }: { message?: string; edges?: ('top' | 'bottom')[] }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  return (
    <Screen edges={edges}>
      <Card style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name="lock-closed-outline" size={24} color={colors.primaryDark} />
        </View>
        <Text style={styles.title}>{t('loginRequired.ban_chua_dang_nhap')}</Text>
        <Text style={styles.text}>{message ?? t('loginRequired.dang_nhap_de_tiep_tuc')}</Text>
        <Button title={t('loginRequired.dang_nhap')} variant="dark" onPress={() => router.push('/auth/login')} />
        <Button title={t('loginRequired.dang_ky')} variant="secondary" onPress={() => router.push('/auth/register')} />
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.xl, gap: spacing.md },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.bold, fontSize: font.title + 2, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: font.body, color: colors.textSecondary, lineHeight: 22 },
}));
