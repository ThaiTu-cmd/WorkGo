import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { pageItems } from '@/api/adapters';
import { orderApi } from '@/api/orderApi';
import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import type { EscrowDto, OrderDto, PayoutDto, WalletDto, WalletEntryDto, WalletEntryType } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { useT, useT as useUiCopy } from '@/i18n';
import { formatDateTime, formatVnd } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  font,
  fonts,
  makeStyles,
  Screen,
  SkeletonList,
  spacing,
  useColors,
} from '@/ui';

type FilterType = 'ALL' | WalletEntryType;

const FILTERS: { key: FilterType; label: import('@/i18n').MessageKey }[] = [
  { key: 'ALL', label: 'walletEntryTypes.ALL' },
  { key: 'TOPUP', label: 'walletEntryTypes.TOPUP' },
  { key: 'FEE_DEBT', label: 'walletEntryTypes.FEE_DEBT' },
  { key: 'PAYOUT', label: 'walletEntryTypes.PAYOUT' },
];

export function WalletScreen() {
  const uiCopy = useUiCopy();
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const signedIn = useRequireAuth();
  const queryClient = useQueryClient();

  const [filter, setFilter] = React.useState<FilterType>('ALL');
  const [payoutDetail, setPayoutDetail] = React.useState<PayoutDto | null>(null);

  const escrowQuery = useQuery({
    queryKey: ['wallet-escrows'],
    enabled: signedIn,
    queryFn: async () => {
      const orders = await Promise.allSettled(['CLIENT', 'PROVIDER'].map((role) => orderApi.getMyOrders(role as 'CLIENT' | 'PROVIDER', 0, 20)));
      const orderRoles = new Map<string, 'CLIENT' | 'PROVIDER'>();
      orders.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          pageItems<OrderDto>(result.value).forEach((order) => orderRoles.set(order.orderId, index === 0 ? 'CLIENT' : 'PROVIDER'));
        }
      });
      const ids = [...orderRoles.keys()];
      const rows = await Promise.allSettled(ids.map((id) => paymentApi.getEscrow(id)));
      return rows.flatMap((result, index) =>
        result.status === 'fulfilled' && result.value?.result
          ? [{ escrow: result.value.result as EscrowDto, role: orderRoles.get(ids[index])! }]
          : []
      );
    },
  });

  const walletQuery = useQuery({
    queryKey: qk.wallet(),
    enabled: signedIn,
    queryFn: async () => {
      const res = await paymentApi.getWallet();
      return (res?.result ?? res) as WalletDto;
    },
  });

  const ledgerQuery = useQuery({
    queryKey: qk.walletLedger(),
    enabled: signedIn,
    queryFn: async () => {
      const [topUps, payouts, fees] = await Promise.all([paymentApi.getTopUps(), paymentApi.getPayouts(), paymentApi.getFees()]);
      const entries: (WalletEntryDto & { topUpId?: string })[] = [
        ...topUps.result.map((item) => ({
          id: 'topup-' + item.topUpId,
          type: 'TOPUP' as const,
          amount: item.amount,
          referenceId: item.topUpCode,
          status: item.status,
          createdAt: item.createdAt ?? undefined,
          topUpId: item.topUpId,
        })),
        ...payouts.result.map((item) => ({
          id: 'payout-' + item.payoutId,
          type: 'PAYOUT' as const,
          amount: item.amount,
          referenceId: item.payoutCode,
          status: item.status,
          createdAt: item.createdAt,
        })),
        ...fees.result.map((item) => ({
          id: 'fee-' + item.feeAssessmentId,
          type: 'FEE_DEBT' as const,
          amount: item.amount,
          referenceId: item.orderId,
          status: item.status,
          createdAt: item.createdAt,
        })),
      ];
      return entries.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    },
  });

  const onRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.wallet() }),
      queryClient.invalidateQueries({ queryKey: qk.walletLedger() }),
      queryClient.invalidateQueries({ queryKey: ['wallet-escrows'] }),
    ]);
  };

  if (!signedIn) {
    return <LoginRequired message={uiCopy('ui.ca3d9aec8c9')} />;
  }

  const available = walletQuery.data?.balance;
  const debt = walletQuery.data?.outstandingFee ?? 0;
  const entries = (ledgerQuery.data ?? []).filter((item) => filter === 'ALL' || item.type === filter);

  const getTypeLabel = (type?: WalletEntryType): string => {
    switch (type) {
      case 'TOPUP':
        return uiCopy('ui.cf503fcdc1c');
      case 'HOLD':
        return uiCopy('ui.ca1d2e10571');
      case 'RELEASE':
        return uiCopy('ui.cc16f2c9e1e');
      case 'REFUND':
        return uiCopy('ui.c50b2d35dc0');
      case 'FEE_DEBT':
        return t('wallet.fee');
      case 'PAYOUT':
        return uiCopy('ui.cd4db94756b');
      default:
        return uiCopy('ui.c3057115272');
    }
  };

  return (
    <Screen edges={['bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={walletQuery.isRefetching || ledgerQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }>
        <View style={styles.header}>
          <Text style={styles.title}>{uiCopy('ui.c0c0079ccf5')}</Text>
          <Text style={styles.sub}>{t('wallet.history_scope')}</Text>
        </View>

        {debt > 0 ? (
          <Card style={styles.debtCard}>
            <View style={styles.debtRow}>
              <Ionicons name="alert-circle" size={22} color={colors.danger} />
              <View style={styles.debtContent}>
                <Text style={styles.debtTitle}>
                  {uiCopy('ui.c2ffd0bf92f')} {formatVnd(debt)}
                </Text>
                <Text style={styles.debtDesc}>{uiCopy('ui.cd29d102aae')}</Text>
              </View>
            </View>
            <Button
              title={uiCopy('ui.c71c1e6245f', { p0: formatVnd(debt) })}
              variant="danger"
              onPress={() => router.push(`/payment/topup?amount=${debt}`)}
            />
          </Card>
        ) : null}

        <View style={styles.balanceGrid}>
          <Card style={[styles.balanceCard, styles.balanceCardPrimary]}>
            <Text style={styles.balanceLabelPrimary}>{uiCopy('ui.cd85b3b945a')}</Text>
            <Text style={[styles.balanceValue, { color: colors.brand900 }]}>
              {available === undefined ? '—' : formatVnd(available)}
            </Text>
            <Text style={styles.balanceHintPrimary}>{uiCopy('ui.c57f33b4dbb')}</Text>
          </Card>

          <Card style={[styles.balanceCard, debt > 0 ? styles.balanceCardDanger : null]}>
            <Text style={styles.balanceLabel}>{uiCopy('ui.ce7687469bd')}</Text>
            <Text style={[styles.balanceValue, debt > 0 ? { color: colors.danger } : null]}>
              {walletQuery.data ? formatVnd(debt) : '—'}
            </Text>
            <Text style={styles.balanceHint}>
              {walletQuery.data ? (debt > 0 ? uiCopy('ui.c95684b8ee9') : uiCopy('ui.c74e1c3c838')) : null}
            </Text>
          </Card>
        </View>

        <View style={styles.actionsRow}>
          <Button title={uiCopy('ui.c2b52fb5d5d')} style={styles.actionBtn} onPress={() => router.push('/payment/topup')} />
          <Button
            title={uiCopy('ui.c7783feb65d')}
            variant="secondary"
            style={styles.actionBtn}
            onPress={() => router.push('/payment/payout-settings')}
          />
        </View>

        <View style={styles.ledgerHeader}>
          <Text style={styles.sectionTitle}>{uiCopy('ui.c5ad2a36682')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
            {FILTERS.map((f) => (
              <Chip
                key={f.key}
                label={f.key === 'FEE_DEBT' ? t('wallet.fee') : t(f.label)}
                selected={filter === f.key}
                onPress={() => setFilter(f.key)}
              />
            ))}
          </ScrollView>
        </View>

        {ledgerQuery.isLoading ? (
          <SkeletonList count={4} />
        ) : ledgerQuery.isError ? (
          <ErrorState message={uiCopy('ui.c05cc9e0e68')} onRetry={() => void ledgerQuery.refetch()} />
        ) : entries.length === 0 ? (
          <Card>
            <EmptyState icon="wallet-outline" title={uiCopy('ui.c2cc4ebea38')} hint={uiCopy('ui.cce84d76b51')} />
          </Card>
        ) : (
          <View style={styles.entryList}>
            {entries.map((item) => {
              const entryType = (item.entryType ?? item.type ?? 'ADJUSTMENT') as WalletEntryType;
              const amt = Number(item.amount ?? 0);

              return (
                <Card key={item.id} style={styles.entryCard}>
                  <View style={styles.entryHeader}>
                    <View style={styles.entryTitleCol}>
                      <Text style={styles.entryLabel}>{getTypeLabel(entryType)}</Text>
                      {item.referenceId ? (
                        <Text style={styles.entryRef}>
                          {uiCopy('ui.c17cee6e37a')} {item.referenceId}
                        </Text>
                      ) : null}
                    </View>
                    <Badge
                      label={item.status ?? getTypeLabel(entryType)}
                      tone={
                        item.status === 'SUCCEEDED' || item.status === 'PAID'
                          ? 'success'
                          : item.status === 'OUTSTANDING' || item.status === 'FAILED'
                          ? 'danger'
                          : 'neutral'
                      }
                      dot
                    />
                  </View>

                  <View style={styles.entryFooter}>
                    <Text style={styles.entryAmount}>{formatVnd(amt)}</Text>
                    <Text style={styles.entryDate}>
                      {item.createdAt || item.at ? formatDateTime(item.createdAt ?? item.at ?? '') : ''}
                    </Text>
                  </View>
                  {item.topUpId && (item.status === 'INITIATED' || item.status === 'PENDING' || item.status === 'UNKNOWN') ? (
                    <Button
                      title={t('wallet.resume_top_up')}
                      variant="secondary"
                      onPress={() => router.push({ pathname: '/payment/topup', params: { topUpId: item.topUpId } })}
                    />
                  ) : null}
                  {item.id.startsWith('payout-') ? (
                    <Button
                      title={t('wallet.payout_receipt')}
                      variant="secondary"
                      onPress={() => void paymentApi.getPayout(item.id.slice(7)).then((response) => setPayoutDetail(response.result))}
                    />
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}

        <Card style={styles.escrowSection}>
          <Text style={styles.sectionTitle}>{t('wallet.escrow_orders')}</Text>
          {escrowQuery.isPending ? <SkeletonList count={2} /> : null}
          {escrowQuery.isError ? (
            <ErrorState message={t('states.khong_tai_duoc_du_lieu')} onRetry={() => void escrowQuery.refetch()} />
          ) : null}
          {escrowQuery.data?.map(({ escrow: row, role }) => (
            <Button
              key={row.orderId}
              title={`${row.orderId.slice(0, 8)} · ${row.status} · ${formatVnd(Number(row.heldAmount ?? 0))}`}
              variant="secondary"
              onPress={() => router.push({ pathname: '/orders/[id]', params: { id: row.orderId, role } })}
            />
          ))}
          {!escrowQuery.isPending && !escrowQuery.data?.length ? (
            <Text style={styles.sub}>{t('wallet.escrow_empty')}</Text>
          ) : null}
        </Card>

        {payoutDetail ? (
          <Card>
            <Text style={styles.sectionTitle}>{t('wallet.payout_receipt')}</Text>
            <Text style={styles.entryLabel}>
              {payoutDetail.payoutCode} · {payoutDetail.status} · {formatVnd(payoutDetail.amount)}
            </Text>
            <Text style={styles.sub}>
              {payoutDetail.bankCode} · {payoutDetail.accountName} · {payoutDetail.accountNumber}
            </Text>
            <Button title={t('wallet.close')} variant="secondary" onPress={() => setPayoutDetail(null)} />
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scrollContent: { paddingBottom: spacing.xl, gap: spacing.md },
  header: { gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: font.hero, letterSpacing: -0.4, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: font.small + 1, color: colors.muted },
  debtCard: { backgroundColor: colors.dangerBg, borderColor: colors.danger, gap: spacing.sm },
  debtRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  debtContent: { flex: 1, gap: 2 },
  debtTitle: { fontFamily: fonts.bold, fontSize: font.body, color: colors.dangerHover },
  debtDesc: { fontFamily: fonts.regular, fontSize: font.small + 1, color: colors.dangerHover, lineHeight: 18 },
  balanceGrid: { gap: spacing.sm },
  balanceCard: { padding: spacing.lg, gap: 4 },
  balanceCardPrimary: { backgroundColor: colors.primaryLight, borderColor: colors.brand400 },
  balanceCardDanger: { backgroundColor: colors.dangerBg, borderColor: colors.danger },
  balanceLabelPrimary: { fontFamily: fonts.semibold, fontSize: font.small + 1, color: colors.brand800 },
  balanceHintPrimary: { fontFamily: fonts.regular, fontSize: font.small, color: colors.brand700 },
  balanceLabel: { fontFamily: fonts.semibold, fontSize: font.small + 1, color: colors.muted },
  balanceValue: { fontFamily: fonts.bold, fontSize: font.hero + 2, color: colors.text, fontVariant: ['tabular-nums'] },
  balanceHint: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
  actionsRow: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: { flex: 1 },
  ledgerHeader: { gap: spacing.sm, marginTop: spacing.xs },
  sectionTitle: { fontFamily: fonts.bold, fontSize: font.title, color: colors.text },
  filtersScroll: { gap: spacing.sm, paddingVertical: spacing.xs },
  entryList: { gap: spacing.sm },
  entryCard: { padding: spacing.md, gap: spacing.xs },
  entryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  entryTitleCol: { flex: 1, gap: 2 },
  entryLabel: { fontFamily: fonts.semibold, fontSize: font.body, color: colors.text },
  entryRef: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
  entryFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xs },
  entryAmount: { fontFamily: fonts.bold, fontSize: font.body, color: colors.text, fontVariant: ['tabular-nums'] },
  entryDate: { fontFamily: fonts.regular, fontSize: font.small, color: colors.muted },
  escrowSection: { gap: spacing.sm },
}));
