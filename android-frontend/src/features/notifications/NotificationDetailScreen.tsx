import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { http } from '@/api/client';
import type { ApiResponse } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import { PrivateAttachments } from '@/features/trust/PrivateAttachments';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/vi';
import { Button, Card, ErrorState, font, fonts, makeStyles, Screen, SkeletonList } from '@/ui';

const endpoints: Record<string, [string, string]> = {
  PROPOSAL: ['/job/proposals/', 'proposalId'],
  REPORT: ['/trust/reports/', 'reportId'],
  PAYOUT: ['/payment/wallet/payouts/', 'payoutId'],
  SANCTION: ['/identity/sanctions/', 'id'],
};
const titles: Record<string, MessageKey> = {
  PROPOSAL: 'notificationDetail.PROPOSAL',
  REPORT: 'notificationDetail.REPORT',
  PAYOUT: 'notificationDetail.PAYOUT',
  SANCTION: 'notificationDetail.SANCTION',
};

export function NotificationDetailScreen({ type, id }: { type: string; id: string }) {
  const { claims } = useAuth();
  return claims?.userId ? <Detail key={`${claims.userId}:${type}:${id}`} type={type} id={id} /> : <LoginRequired />;
}

function Detail({ type, id }: { type: string; id: string }) {
  const t = useT();
  const styles = useStyles();
  const router = useRouter();
  const config = endpoints[type];
  const query = useQuery({
    queryKey: ['notification-reference', type, id],
    enabled: !!config && !!id,
    retry: false,
    queryFn: async () => {
      const result = (await http.get<ApiResponse<Record<string, unknown>>>(config[0] + encodeURIComponent(id))).result;
      if (result?.[config[1]] !== id) throw new Error(t('notificationDetail.unavailable'));
      return result;
    },
  });

  if (!config) {
    return (
      <Screen>
        <Text style={styles.muted}>{t('notificationDetail.unavailable')}</Text>
      </Screen>
    );
  }
  const data = query.data;
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Text style={styles.title}>{t(titles[type])}</Text>
      {query.isPending ? (
        <SkeletonList count={2} />
      ) : query.isError ? (
        <ErrorState message={t('notificationDetail.unavailable')} onRetry={() => void query.refetch()} />
      ) : data ? (
        <Card>
          <Text style={styles.meta}>{t('notificationDetail.reference')}: {id}</Text>
          {type === 'REPORT' ? <PrivateAttachments kind="report" id={id} canUpload={['PENDING', 'REVIEWING'].includes(String(data.status))} /> : null}
          {type === 'SANCTION' ? <PrivateAttachments kind="sanction" id={id} /> : null}
          <Text style={styles.body}>{t('notificationDetail.status')}: {String(data.status ?? (data.revokedAt ? t('notificationDetail.revoked') : t('notificationDetail.active')))}</Text>
          {(['reason', 'description', 'message', 'resolutionNote', 'scope'] as const).map((key) =>
            typeof data[key] === 'string' ? <Text key={key} style={styles.body}>{t(`notificationDetail.${key}`)}: {String(data[key])}</Text> : null
          )}
          {data.amount != null || data.price != null ? (
            <Text style={styles.amount}>{t('notificationDetail.amount')}: {Number(data.amount ?? data.price).toLocaleString('vi-VN')} VND</Text>
          ) : null}
          {typeof data.jobId === 'string' ? (
            <Button title={t('notificationDetail.openJob')} onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: String(data.jobId) } })} />
          ) : null}
        </Card>
      ) : null}
      <Button title={t('notificationDetail.back')} variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.text },
  meta: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  amount: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.primaryDark, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
}));
