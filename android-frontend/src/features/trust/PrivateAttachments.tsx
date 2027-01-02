import { useMutation, useQuery } from '@tanstack/react-query';
import { getDocumentAsync } from 'expo-document-picker';
import * as React from 'react';
import { Text } from 'react-native';

import { http } from '@/api/client';
import { attachmentRoutes, type AttachmentKind, type PrivateFile } from '@/api/privateAttachments';
import { useAuth } from '@/auth/AuthProvider';
import { useT } from '@/i18n';
import { saveSignedFile } from '@/lib/signedFile';
import { Button, Card, ErrorState, font, fonts, makeStyles, SkeletonList } from '@/ui';

export function PrivateAttachments(props: { kind: AttachmentKind; id: string; canUpload?: boolean }) {
  const { claims } = useAuth();
  const t = useT();
  const styles = useStyles();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(props.id)
    ? <AttachmentSession key={`${claims?.userId}:${props.kind}:${props.id}`} {...props} />
    : <Text accessibilityRole="alert" style={styles.error}>{t('privateFiles.failed')}</Text>;
}

function AttachmentSession({ kind, id, canUpload = true }: { kind: AttachmentKind; id: string; canUpload?: boolean }) {
  const t = useT();
  const styles = useStyles();
  const { token, claims } = useAuth();
  const routes = attachmentRoutes(kind, id);
  const active = React.useRef(true);
  React.useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const list = useQuery({
    queryKey: ['privateFiles', claims?.userId, kind, id],
    enabled: Boolean(token),
    queryFn: async () => {
      const r = await http.get<{ result: PrivateFile[] }>(routes.list);
      if (!Array.isArray(r.result) || r.result.some((f) => f[routes.owner] !== id)) throw new Error(t('privateFiles.failed'));
      return r.result;
    },
  });

  const upload = useMutation({
    mutationFn: async () => {
      const picked = await getDocumentAsync({ type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], copyToCacheDirectory: true });
      if (picked.canceled || !active.current) return;
      const file = picked.assets[0];
      if (file.size && file.size > 10 * 1024 * 1024) throw new Error(t('privateFiles.limits'));
      const form = new FormData();
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as unknown as Blob);
      const r = await http.post<{ result: PrivateFile }>(routes.upload, form);
      if (!r.result?.[routes.field] || r.result[routes.owner] !== id) throw new Error(t('privateFiles.failed'));
    },
    onSuccess: () => { if (active.current) void list.refetch(); },
  });

  const download = useMutation({
    mutationFn: async (file: PrivateFile) => {
      const fileId = String(file[routes.field]);
      const r = await http.get<{ result: { url: string } }>(routes.download(fileId));
      if (!token) throw new Error(t('privateFiles.failed'));
      return saveSignedFile({
        path: r.result.url.startsWith('/orders/files/') ? '/api/v1/order' + r.result.url : r.result.url,
        expectedPath: routes.content(fileId),
        fileName: file.originalName ?? 'attachment',
        mimeType: file.mimeType,
        token,
        isCurrent: () => active.current,
      });
    },
  });

  return (
    <Card>
      <Text style={styles.title}>{t(`privateFiles.${kind}`)}</Text>
      <Text style={styles.muted}>{t('privateFiles.limits')}</Text>
      {list.isPending ? <SkeletonList count={1} /> : null}
      {list.isError ? <ErrorState message={t('privateFiles.failed')} onRetry={() => void list.refetch()} /> : null}
      {list.data?.map((file) => (
        <Button
          key={String(file[routes.field])}
          title={file.originalName ?? t('privateFiles.download')}
          variant="secondary"
          size="sm"
          disabled={upload.isPending || download.isPending}
          onPress={() => download.mutate(file)}
        />
      ))}
      {upload.isError || download.isError ? <Text accessibilityRole="alert" style={styles.error}>{t('privateFiles.failed')}</Text> : null}
      {canUpload ? (
        <Button
          title={t('privateFiles.select')}
          size="sm"
          loading={upload.isPending}
          disabled={!list.data || list.data.length >= 10 || download.isPending}
          onPress={() => upload.mutate()}
        />
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
