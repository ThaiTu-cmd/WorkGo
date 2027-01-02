import * as React from 'react';
import { AppState, Linking, Modal, Pressable, Text, View } from 'react-native';

import { useT } from '@/i18n';
import { Button, font, fonts, makeStyles, radius, spacing } from '@/ui';
import {
  type AndroidAppUpdate,
  dismissUpdate,
  fetchAvailableAndroidUpdate,
  isUpdateDismissed,
  UPDATE_CHECK_INTERVAL_MS,
} from './appUpdate';

export function AppUpdatePrompt() {
  const t = useT();
  const styles = useStyles();
  const [update, setUpdate] = React.useState<AndroidAppUpdate | null>(null);
  const [openError, setOpenError] = React.useState(false);
  const lastCheckedRef = React.useRef(0);
  const checkingRef = React.useRef(false);

  const checkForUpdate = React.useCallback(async () => {
    const now = Date.now();
    if (checkingRef.current || now - lastCheckedRef.current < UPDATE_CHECK_INTERVAL_MS) return;
    checkingRef.current = true;
    lastCheckedRef.current = now;
    try {
      const available = await fetchAvailableAndroidUpdate();
      if (!available) return;
      if (await isUpdateDismissed(available.versionCode)) return;
      setOpenError(false);
      setUpdate(available);
    } finally {
      checkingRef.current = false;
    }
  }, []);

  React.useEffect(() => {
    void checkForUpdate();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkForUpdate();
    });
    return () => sub.remove();
  }, [checkForUpdate]);

  const handleOpenUrl = React.useCallback(async (url: string) => {
    try {
      setOpenError(false);
      await Linking.openURL(url);
    } catch {
      setOpenError(true);
    }
  }, []);

  const handleLater = React.useCallback(() => {
    if (update) void dismissUpdate(update.versionCode);
    setUpdate(null);
    setOpenError(false);
  }, [update]);

  if (!update) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleLater}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{t('appUpdate.title')}</Text>
          <Text style={styles.body}>
            {t('appUpdate.message', {
              p0: `v${update.versionName} (#${update.versionCode})`,
              p1: `v${update.currentVersionName} (#${update.currentVersionCode})`,
            })}
          </Text>
          <Text style={styles.hint}>{t('appUpdate.hint')}</Text>
          {openError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {t('appUpdate.openFailed')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button title={t('appUpdate.updateNow')} onPress={() => void handleOpenUrl(update.downloadUrl)} />
            <Button title={t('appUpdate.later')} variant="secondary" onPress={handleLater} />
            <Pressable
              accessibilityRole="link"
              onPress={() => void handleOpenUrl(update.releaseUrl)}
              style={({ pressed }) => [styles.linkWrap, pressed && styles.pressed]}>
              <Text style={styles.link}>{t('appUpdate.viewRelease')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radius.modal,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: font.title,
    lineHeight: 26,
  },
  body: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  hint: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
  },
  error: {
    color: colors.danger,
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 18,
  },
  actions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  linkWrap: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  link: {
    color: colors.primaryDark,
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.7,
  },
}));
