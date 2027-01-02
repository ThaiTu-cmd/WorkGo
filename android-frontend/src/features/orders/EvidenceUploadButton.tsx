import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as React from 'react';
import { Modal, Text, View } from 'react-native';

import { errorMessage, evidenceErrorMessage } from '@/api/errors';
import { EVIDENCE_PHASES, evidenceApi } from '@/api/evidenceApi';
import { qk } from '@/api/queryKeys';
import type { EvidencePhase } from '@/api/types';
import { pickImage, type PickedImage } from '@/lib/image';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Button, Chip, font, fonts, makeStyles, radius, spacing } from '@/ui';

import { buildEvidenceBody, getLocationOrNull } from './evidence';
import { useT } from '@/i18n';

export function EvidenceUploadButton({ orderId }: { orderId: string }) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button title={t('evidenceUploadSheet.them_bang_chung')} onPress={() => setOpen(true)} />
      {open ? <EvidenceUploadSheet orderId={orderId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function EvidenceUploadSheet({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const t = useT();
  const styles = useStyles();
  const queryClient = useQueryClient();
  const once = useSingleFlight();
  const [phase, setPhase] = React.useState<EvidencePhase>('BEFORE');
  const [image, setImage] = React.useState<PickedImage | null>(null);
  const uploaded = React.useRef<{ uri: string; id: string } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const upload = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!image) throw new Error(t('evidenceUploadSheet.vui_long_chup_hoac_chon'));
      const location = await getLocationOrNull();
      if (uploaded.current?.uri !== image.uri) {
        const { result } = await evidenceApi.uploadImage(orderId, image.uri);
        uploaded.current = { uri: image.uri, id: result.storedFileId };
      }
      return evidenceApi.createEvidence(orderId, buildEvidenceBody(phase, uploaded.current.id, image.capturedAt, location));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.evidence(orderId) });
      onClose();
    },
    onError: (err) => setError(evidenceErrorMessage(err)),
  });

  const choose = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      const picked = await pickImage(source);
      if (picked) setImage(picked);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{t('evidenceUploadSheet.gui_bang_chung_cong_viec')}</Text>
          <Text style={styles.label}>{t('evidenceUploadSheet.giai_doan')}</Text>
          <View style={styles.row}>
            {EVIDENCE_PHASES.map((p) => (
              <Chip key={p.value} label={p.label} selected={phase === p.value} onPress={() => setPhase(p.value)} />
            ))}
          </View>
          {image ? <Image source={{ uri: image.uri }} style={styles.preview} contentFit="cover" /> : null}
          <View style={styles.row}>
            <Button title={t('evidenceUploadSheet.chup_anh')} variant="secondary" style={styles.flex} onPress={() => void choose('camera')} />
            <Button title={t('evidenceUploadSheet.chon_anh')} variant="secondary" style={styles.flex} onPress={() => void choose('library')} />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title={t('evidenceUploadSheet.gui')}
            loading={upload.isPending}
            disabled={!image}
            onPress={() => void once(() => upload.mutateAsync().catch(() => undefined))}
          />
          <Button title={t('evidenceUploadSheet.dong')} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.modal, borderTopRightRadius: radius.modal, padding: spacing.xl, gap: spacing.md },
  title: { fontFamily: fonts.bold, fontSize: font.title, lineHeight: 26, color: colors.text },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
  preview: { width: '100%', height: 200, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
}));
