import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { phaseOf } from '@/api/evidenceApi';
import { orderApi } from '@/api/orderApi';
import type { EvidenceDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { API_BASE_URL } from '@/lib/env';
import { formatDateTime } from '@/lib/format';
import { Lightbox } from '@/ui/Lightbox';
import { font, fonts, makeStyles, radius, Skeleton, spacing } from '@/ui';

import { useEvidence } from './hooks';
import { useT } from '@/i18n';

export function EvidenceGrid({ orderId, footer }: { orderId: string; footer?: React.ReactNode }) {
  const t = useT();
  const styles = useStyles();
  const evidence = useEvidence(orderId, true);
  const [open, setOpen] = React.useState<EvidenceDto | null>(null);
  const { token } = useAuth();
  const fileId = open?.storedFileId;
  const download = useQuery({
    queryKey: ['evidence-download', orderId, fileId],
    enabled: !!fileId && !!token,
    gcTime: 0,
    queryFn: async () => (await orderApi.getDownloadUrl(orderId, fileId!)).result.url,
  });
  const url = fileId && download.data?.startsWith('/orders/files/') ? `${API_BASE_URL}/order${download.data}` : null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.section}>{t('evidenceGrid.bang_chung_cong_viec')}</Text>
      {evidence.isPending ? (
        <Skeleton height={96} />
      ) : evidence.isError ? (
        <Text style={styles.muted}>{errorMessage(evidence.error)}</Text>
      ) : evidence.data.length === 0 ? (
        <Text style={styles.muted}>{t('evidenceGrid.chua_co_anh_bang_chung')}</Text>
      ) : (
        <View style={styles.grid}>
          {evidence.data.map((e) => (
            <Pressable
              key={e.workEvidenceId}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('evidenceGrid.bang_chung', { p0: phaseOf(e.phase).label })}
              onPress={() => setOpen(e)}
              style={styles.tile}>
              <EvidenceThumbnail orderId={orderId} item={e} token={token} />
              <Text style={styles.phase}>{phaseOf(e.phase).short}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {fileId && download.isFetching ? <Skeleton height={32} /> : null}
      {fileId && download.error ? <Text style={styles.muted} accessibilityLiveRegion="polite">{errorMessage(download.error)}</Text> : null}
      {footer}
      <Lightbox
        uri={fileId ? url : open?.fileUrl ?? null}
        headers={url && token ? { Authorization: `Bearer ${token}` } : undefined}
        caption={open ? `${phaseOf(open.phase).label} · ${formatDateTime(open.capturedAt ?? open.createdAt)}` : undefined}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}

function EvidenceThumbnail({ orderId, item, token }: { orderId: string; item: EvidenceDto; token: string | null }) {
  const styles = useStyles();
  const [visible, setVisible] = React.useState(false);
  const signed = useQuery({
    queryKey: ['evidence-thumb', orderId, item.storedFileId],
    enabled: visible && !!item.storedFileId && !!token,
    gcTime: 0,
    queryFn: async () => (await orderApi.getDownloadUrl(orderId, item.storedFileId!)).result.url,
  });
  const url = item.storedFileId
    ? signed.data?.startsWith('/orders/files/') ? `${API_BASE_URL}/order${signed.data}` : null
    : item.fileUrl;
  return <View onLayout={() => setVisible(true)} style={styles.img}>
    {url ? <Image source={{ uri: url, headers: item.storedFileId && token ? { Authorization: `Bearer ${token}` } : undefined }} style={styles.img} contentFit="cover" /> : null}
  </View>;
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: spacing.sm },
  section: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '31%', aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceSubtle },
  img: { width: '100%', height: '100%' },
  phase: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: 'rgba(17,24,20,0.72)',
    color: colors.white,
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 15,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
}));
