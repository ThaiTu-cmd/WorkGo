import { useQuery } from '@tanstack/react-query';
import { Text } from 'react-native';

import { orderApi } from '@/api/orderApi';
import { useT as useUiCopy } from '@/i18n';
import { Card, font, fonts, makeStyles, spacing } from '@/ui';

export function RewardQuoteCard({ orderId, amendmentId, revision }: { orderId: string; amendmentId?: string; revision?: string | null }) {
  const uiCopy = useUiCopy();
  const styles = useStyles();

  const q = useQuery({
    queryKey: ['orderRewardQuote', orderId, amendmentId, revision],
    retry: false,
    queryFn: async () => (amendmentId ? await orderApi.getAmendmentRewardQuote(orderId, amendmentId) : await orderApi.getOrderRewardQuote(orderId)).result,
  });

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>{uiCopy('ui.c7ce5c0f3ef')}</Text>
      {q.data ? (
        <Text style={styles.body}>
          {q.data.points} {uiCopy('ui.cc9b9f4ba4a')} {q.data.remainingPairCap}{uiCopy('ui.c0c82c667fe')} {q.data.remainingProviderCap} {uiCopy('ui.c326356ed95')} {q.data.modelVersion}{uiCopy('ui.cfb2bfcbc4d')}
        </Text>
      ) : (
        <Text style={styles.muted}>{q.error?.message ?? uiCopy('ui.c7562993a7b')}</Text>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle, padding: spacing.md, gap: spacing.xs },
  title: { fontFamily: fonts.semibold, fontSize: font.small + 1, lineHeight: 19, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
}));
