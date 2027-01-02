import Ionicons from '@expo/vector-icons/Ionicons';
import * as React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { ExecutionType } from '@/api/types';
import { Button, Chip, font, fonts, makeStyles, radius, spacing, TextField, useColors, useKeyboardInset } from '@/ui';
import { useT } from '@/i18n';

import type { ServiceFilters } from './filterServices';

type Props = {
  visible: boolean;
  value: ServiceFilters;
  onApply: (next: ServiceFilters) => void;
  onClose: () => void;
};

const toNumberOrUndefined = (text: string) => {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : undefined;
};

export function FilterSheet({ visible, value, onApply, onClose }: Props) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const backdropRef = React.useRef<View | null>(null);
  const keyboardInset = useKeyboardInset(backdropRef);
  const [type, setType] = React.useState<ExecutionType | undefined>(value.executionType);
  const [min, setMin] = React.useState(value.minPrice?.toString() ?? '');
  const [max, setMax] = React.useState(value.maxPrice?.toString() ?? '');
  const [rating, setRating] = React.useState(value.minRating);
  const [days, setDays] = React.useState(value.maxDeliveryDays?.toString() ?? '');
  const [verified, setVerified] = React.useState(value.verifiedOnly ?? false);
  const [sort, setSort] = React.useState<ServiceFilters['sort']>(value.sort ?? 'POPULAR');

  const invalid =
    Boolean(min && max && Number(min) > Number(max)) ||
    Boolean(days && (Number(days) < 1 || Number(days) > 365));

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View ref={backdropRef} collapsable={false} style={[styles.backdrop, keyboardInset > 0 && { paddingBottom: keyboardInset }]}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>{t('filterSheet.bo_loc')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.body}>
            <View style={styles.group}>
              <Text style={styles.label}>{t('filterSheet.hinh_thuc')}</Text>
              <View style={styles.row}>
                <Chip label={t('filterSheet.tat_ca')} selected={!type} onPress={() => setType(undefined)} />
                <Chip label="Online" selected={type === 'DIGITAL'} onPress={() => setType('DIGITAL')} />
                <Chip label={t('filterSheet.tai_nha')} selected={type === 'ONSITE'} onPress={() => setType('ONSITE')} />
              </View>
            </View>

            <View style={styles.group}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <TextField label={t('filterSheet.gia_tu')} keyboardType="number-pad" value={min} onChangeText={setMin} placeholder="0" />
                </View>
                <View style={styles.flex}>
                  <TextField label={t('filterSheet.gia_den')} keyboardType="number-pad" value={max} onChangeText={setMax} placeholder="₫" />
                </View>
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.label}>{t('catalogExtras.minRating')}</Text>
              <View style={styles.row}>
                {[undefined, 4, 4.5, 4.9].map((r) => (
                  <Chip
                    key={r ?? 'all'}
                    label={r ? `${r} ★` : t('filterSheet.tat_ca')}
                    selected={rating === r}
                    onPress={() => setRating(r)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.group}>
              <TextField
                label={t('catalogExtras.maxDeliveryDays')}
                keyboardType="number-pad"
                value={days}
                onChangeText={setDays}
                placeholder="1 - 365"
              />
            </View>

            <View style={styles.group}>
              <Chip
                label={t('catalogExtras.verifiedOnly')}
                selected={verified}
                onPress={() => setVerified((v) => !v)}
              />
            </View>

            <View style={styles.group}>
              <Text style={styles.label}>{t('catalogExtras.sort')}</Text>
              <View style={styles.row}>
                {(['POPULAR', 'RATING_DESC', 'PRICE_ASC', 'PRICE_DESC', 'NEWEST'] as const).map((s) => (
                  <Chip
                    key={s}
                    label={t(`catalogExtras.${s}`)}
                    selected={sort === s}
                    onPress={() => setSort(s)}
                  />
                ))}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Button
              title={t('filterSheet.xoa_bo_loc')}
              variant="secondary"
              style={styles.flex}
              onPress={() => onApply({ query: value.query, categoryId: value.categoryId })}
            />
            <Button
              title={t('filterSheet.ap_dung')}
              style={styles.flex}
              disabled={invalid}
              onPress={() =>
                onApply({
                  ...value,
                  executionType: type,
                  minPrice: toNumberOrUndefined(min),
                  maxPrice: toNumberOrUndefined(max),
                  minRating: rating,
                  maxDeliveryDays: toNumberOrUndefined(days),
                  verifiedOnly: verified,
                  sort,
                })
              }
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '86%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.modal,
    borderTopRightRadius: radius.modal,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: { fontFamily: fonts.bold, fontSize: font.title, color: colors.text },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { padding: spacing.xl, gap: spacing.lg },
  group: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, fontSize: font.small + 1, color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.card,
  },
}));
