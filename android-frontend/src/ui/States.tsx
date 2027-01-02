import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { Button } from './Button';
import { font, fonts, makeStyles, radius, spacing, useColors } from './theme';
import { useT } from '@/i18n';

export function Skeleton({ height = 72, borderRadius = radius.lg }: { height?: number; borderRadius?: number }) {
  const t = useT();
  const styles = useStyles();
  return <View accessibilityLabel={t('states.dang_tai')} style={[styles.skeleton, { height, borderRadius }]} />;
}

export function SkeletonList({ count = 4, height = 72 }: { count?: number; height?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} />
      ))}
    </View>
  );
}

export function EmptyState({
  title,
  hint,
  icon = 'search-outline',
  action,
}: {
  title: string;
  hint?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  action?: React.ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.center}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={24} color={colors.muted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.center}>
      <View style={styles.iconCircleError}>
        <Ionicons name="alert-circle-outline" size={24} color={colors.danger} />
      </View>
      <Text style={styles.title}>{t('states.khong_tai_duoc_du_lieu')}</Text>
      <Text style={styles.hint}>{message}</Text>
      {onRetry ? <Button title={t('states.thu_lai')} variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  skeleton: { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderSubtle },
  list: { gap: spacing.md },
  center: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm + 2 },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  iconCircleError: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: { fontFamily: fonts.bold, fontSize: font.title, color: colors.text, textAlign: 'center' },
  hint: { fontFamily: fonts.regular, fontSize: font.small + 2, color: colors.muted, textAlign: 'center', lineHeight: 20 },
}));
