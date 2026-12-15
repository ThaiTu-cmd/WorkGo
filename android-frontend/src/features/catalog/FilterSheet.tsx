import * as React from 'react';
import { Modal, Text, View } from 'react-native';

import type { ExecutionType } from '@/api/types';
import { Button, Chip, font, makeStyles, radius, spacing, TextField } from '@/ui';

import type { ServiceFilters } from './filterServices';
import { useT } from '@/i18n';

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
  const [type, setType] = React.useState<ExecutionType | undefined>(value.executionType);
  const [min, setMin] = React.useState(value.minPrice?.toString() ?? '');
  const [max, setMax] = React.useState(value.maxPrice?.toString() ?? '');
  const [rating, setRating] = React.useState(value.minRating);
  const [days, setDays] = React.useState(value.maxDeliveryDays?.toString() ?? '');
  const [verified, setVerified] = React.useState(value.verifiedOnly ?? false);
  const [sort, setSort] = React.useState<ServiceFilters['sort']>(value.sort ?? 'POPULAR');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{t('filterSheet.bo_loc')}</Text>
          <Text style={styles.label}>{t('filterSheet.hinh_thuc')}</Text>
          <View style={styles.row}>
            <Chip label={t('filterSheet.tat_ca')} selected={!type} onPress={() => setType(undefined)} />
            <Chip label="Online" selected={type === 'DIGITAL'} onPress={() => setType('DIGITAL')} />
            <Chip label={t('filterSheet.tai_nha')} selected={type === 'ONSITE'} onPress={() => setType('ONSITE')} />
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={t('filterSheet.gia_tu')} keyboardType="number-pad" value={min} onChangeText={setMin} />
            </View>
            <View style={styles.flex}>
              <TextField label={t('filterSheet.gia_den')} keyboardType="number-pad" value={max} onChangeText={setMax} />
            </View>
          </View>
          <Button
            title={t('filterSheet.ap_dung')}
            disabled={Boolean(min && max && Number(min) > Number(max)) || Boolean(days && (Number(days) < 1 || Number(days) > 365))}
            onPress={() =>
              onApply({ ...value, executionType: type, minPrice: toNumberOrUndefined(min), maxPrice: toNumberOrUndefined(max), minRating: rating, maxDeliveryDays: toNumberOrUndefined(days), verifiedOnly: verified, sort })
            }
          />
          <Text style={styles.label}>{t('catalogExtras.minRating')}</Text>
          <View style={styles.row}>{[undefined, 4, 4.5, 4.9].map(r => <Chip key={r ?? 'all'} label={r ? `${r} ★` : t('filterSheet.tat_ca')} selected={rating === r} onPress={() => setRating(r)} />)}</View>
          <TextField label={t('catalogExtras.maxDeliveryDays')} keyboardType="number-pad" value={days} onChangeText={setDays} />
          <Chip label={t('catalogExtras.verifiedOnly')} selected={verified} onPress={() => setVerified(v => !v)} />
          <Text style={styles.label}>{t('catalogExtras.sort')}</Text>
          <View style={styles.row}>{(['POPULAR', 'RATING_DESC', 'PRICE_ASC', 'PRICE_DESC', 'NEWEST'] as const).map(s => <Chip key={s} label={t(`catalogExtras.${s}`)} selected={sort === s} onPress={() => setSort(s)} />)}</View>
          <Button
            title={t('filterSheet.xoa_bo_loc')}
            variant="secondary"
            onPress={() => onApply({ query: value.query, categoryId: value.categoryId })}
          />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: { fontSize: font.title, fontWeight: '700', color: colors.text },
  label: { fontSize: font.small, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
}));
