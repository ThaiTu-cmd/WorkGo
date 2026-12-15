import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { paymentApi } from '@/api/paymentApi';
import { orderApi } from '@/api/orderApi';
import { pageItems } from '@/api/adapters';
import { qk } from '@/api/queryKeys';
import type { EscrowDto, OrderDto, PayoutDto, WalletDto, WalletEntryDto, WalletEntryType } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { formatDateTime, formatVnd } from '@/lib/format';
import { useT , useT as useUiCopy } from '@/i18n';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  font,
  makeStyles,
  Screen,
  SkeletonList,
  spacing,
  useColors,
} from '@/ui';

type FilterType = 'ALL' | WalletEntryType;

const FILTERS: { key: FilterType; label: import("@/i18n").MessageKey }[] = [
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
    queryKey: ['wallet-escrows'], enabled: signedIn,
    queryFn: async () => {
      const orders = await Promise.allSettled(['CLIENT', 'PROVIDER'].map(role => orderApi.getMyOrders(role as 'CLIENT' | 'PROVIDER', 0, 20)));
      const orderRoles = new Map<string, 'CLIENT' | 'PROVIDER'>();
      orders.forEach((result, index) => {
        if (result.status === 'fulfilled') pageItems<OrderDto>(result.value).forEach(order => orderRoles.set(order.orderId, index === 0 ? 'CLIENT' : 'PROVIDER'));
      });
      const ids = [...orderRoles.keys()];
      const rows = await Promise.allSettled(ids.map(id => paymentApi.getEscrow(id)));
      return rows.flatMap((result, index) => result.status === 'fulfilled' && result.value?.result ? [{ escrow: result.value.result as EscrowDto, role: orderRoles.get(ids[index])! }] : []);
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
        ...topUps.result.map((item) => ({ id: 'topup-' + item.topUpId, type: 'TOPUP' as const, amount: item.amount,
          referenceId: item.topUpCode, status: item.status, createdAt: item.createdAt ?? undefined, topUpId: item.topUpId })),
        ...payouts.result.map((item) => ({ id: 'payout-' + item.payoutId, type: 'PAYOUT' as const, amount: item.amount,
          referenceId: item.payoutCode, status: item.status, createdAt: item.createdAt })),
        ...fees.result.map((item) => ({ id: 'fee-' + item.feeAssessmentId, type: 'FEE_DEBT' as const, amount: item.amount,
          referenceId: item.orderId, status: item.status, createdAt: item.createdAt })),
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
    return (
      <Screen>
        <LoginRequired message={uiCopy('ui.ca3d9aec8c9')} />
      </Screen>
    );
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
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={walletQuery.isRefetching || ledgerQuery.isRefetching}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>{uiCopy('ui.c0c0079ccf5')}</Text>
          <Text style={styles.sub}>{t('wallet.history_scope')}</Text>
        </View>

        {/* Debt warning banner if debt > 0 */}
        {debt > 0 ? (
          <Card style={styles.debtCard}>
            <View style={styles.debtRow}>
              <Ionicons name="alert-circle" size={24} color={colors.danger} />
              <View style={styles.debtContent}>
                <Text style={styles.debtTitle}>{uiCopy('ui.c2ffd0bf92f')}{" "}{formatVnd(debt)}</Text>
                <Text style={styles.debtDesc}>
                  {uiCopy('ui.cd29d102aae')}</Text>
              </View>
            </View>
            <Button
              title={uiCopy('ui.c71c1e6245f', { p0: (formatVnd(debt)) })}
              variant="danger"
              onPress={() => router.push(`/payment/topup?amount=${debt}`)}
            />
          </Card>
        ) : null}

        {/* Balance cards */}
        <View style={styles.balanceGrid}>
          <Card style={[styles.balanceCard, styles.balanceCardPrimary]}>
            <Text style={styles.balanceLabel}>{uiCopy('ui.cd85b3b945a')}</Text>
            <Text style={[styles.balanceValue, { color: colors.primary }]}>{available === undefined ? '—' : formatVnd(available)}</Text>
            <Text style={styles.balanceHint}>{uiCopy('ui.c57f33b4dbb')}</Text>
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

        {/* Action buttons */}
        <View style={styles.actionsRow}>
          <Button
            title={uiCopy('ui.c2b52fb5d5d')}
            style={styles.actionBtn}
            onPress={() => router.push('/payment/topup')}
          />
          <Button
            title={uiCopy('ui.c7783feb65d')}
            variant="secondary"
            style={styles.actionBtn}
            onPress={() => router.push('/payment/payout-settings')}
          />
        </View>

        {/* Transaction Ledger Section */}
        <View style={styles.ledgerHeader}>
          <Text style={styles.sectionTitle}>{uiCopy('ui.c5ad2a36682')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
            {FILTERS.map((f) => (
              <Chip
                key={f.key}
                label={f.key === 'FEE_DEBT' ? t('wallet.fee') : f.label}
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
            <EmptyState
              title={uiCopy('ui.c2cc4ebea38')}
              hint={uiCopy('ui.cce84d76b51')}
            />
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
                        <Text style={styles.entryRef}>{uiCopy('ui.c17cee6e37a')}{" "}{item.referenceId}</Text>
                      ) : null}
                    </View>
                    <Badge label={item.status ?? getTypeLabel(entryType)} tone={item.status === 'SUCCEEDED' || item.status === 'PAID' ? 'success' : item.status === 'OUTSTANDING' || item.status === 'FAILED' ? 'danger' : 'neutral'} />
                  </View>

                  <View style={styles.entryFooter}>
                    <Text
                      style={[
                        styles.entryAmount,
                      ]}
                    >
                      {formatVnd(amt)}
                    </Text>
                    <Text style={styles.entryDate}>
                      {item.createdAt || item.at ? formatDateTime(item.createdAt ?? item.at ?? '') : ''}
                    </Text>
                  </View>
                  {item.topUpId && (item.status === 'INITIATED' || item.status === 'PENDING' || item.status === 'UNKNOWN') ? (
                    <Button title={t('wallet.resume_top_up')} variant="secondary" onPress={() => router.push({ pathname: '/payment/topup', params: { topUpId: item.topUpId } })} />
                  ) : null}
                  {item.id.startsWith('payout-') && <Button title={t('wallet.payout_receipt')} variant="secondary" onPress={() => void paymentApi.getPayout(item.id.slice(7)).then(response => setPayoutDetail(response.result))} />}
                </Card>
              );
            })}
          </View>
        )}
        <Card>
          <Text style={styles.title}>{t('wallet.escrow_orders')}</Text>
          {escrowQuery.isPending && <SkeletonList count={2} />}
          {escrowQuery.isError && <ErrorState message={t('states.khong_tai_duoc_du_lieu')} onRetry={() => void escrowQuery.refetch()} />}
          {escrowQuery.data?.map(({ escrow: row, role }) => <View key={row.orderId} style={{ paddingVertical: 8 }}>
            <Button title={`${row.orderId} · ${row.status} · ${formatVnd(Number(row.heldAmount ?? 0))}`} variant="secondary" onPress={() => router.push({ pathname: '/orders/[id]', params: { id: row.orderId, role } })} />
          </View>)}
          {!escrowQuery.isPending && !escrowQuery.data?.length && <Text>{t('wallet.escrow_empty')}</Text>}
        </Card>
        {payoutDetail && <Card><Text style={styles.title}>{t('wallet.payout_receipt')}</Text>
          <Text>{payoutDetail.payoutCode} · {payoutDetail.status} · {formatVnd(payoutDetail.amount)}</Text>
          <Text>{payoutDetail.bankCode} · {payoutDetail.accountName} · {payoutDetail.accountNumber}</Text>
          <Button title={t('wallet.close')} onPress={() => setPayoutDetail(null)} />
        </Card>}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scrollContent: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontSize: font.hero,
    fontWeight: '700',
    color: colors.text,
  },
  sub: {
    fontSize: font.small,
    color: colors.muted,
  },
  debtCard: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderWidth: 1,
    gap: spacing.sm,
  },
  debtRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  debtContent: {
    flex: 1,
    gap: 2,
  },
  debtTitle: {
    fontSize: font.body,
    fontWeight: '700',
    color: colors.danger,
  },
  debtDesc: {
    fontSize: font.small,
    color: colors.danger,
    lineHeight: 18,
  },
  balanceGrid: {
    gap: spacing.sm,
  },
  balanceCard: {
    padding: spacing.md,
    gap: 4,
  },
  balanceCardPrimary: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  balanceCardDanger: {
    borderLeftWidth: 4,
    borderLeftColor: colors.danger,
  },
  balanceLabel: {
    fontSize: font.small,
    color: colors.muted,
    fontWeight: '600',
  },
  balanceValue: {
    fontSize: font.hero,
    fontWeight: '700',
    color: colors.text,
  },
  balanceHint: {
    fontSize: font.small,
    color: colors.muted,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  ledgerHeader: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    fontSize: font.title,
    fontWeight: '700',
    color: colors.text,
  },
  filtersScroll: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  entryList: {
    gap: spacing.sm,
  },
  entryCard: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  entryTitleCol: {
    flex: 1,
    gap: 2,
  },
  entryLabel: {
    fontSize: font.body,
    fontWeight: '600',
    color: colors.text,
  },
  entryRef: {
    fontSize: font.small,
    color: colors.muted,
  },
  entryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  entryAmount: {
    fontSize: font.body,
    fontWeight: '700',
    color: colors.text,
  },
  entryDate: {
    fontSize: font.small,
    color: colors.muted,
  },
}));
