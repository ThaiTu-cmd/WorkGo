import Ionicons from '@expo/vector-icons/Ionicons';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { communicationApi } from '@/api/communicationApi';
import { trustApi } from '@/api/trustApi';
import { pageItems } from '@/api/adapters';
import { qk } from '@/api/queryKeys';
import type { ContextType, ConversationDto, MessageDto, MessageSendReq, ParticipantDto } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { errorMessage } from '@/api/errors';
import { formatDateTime } from '@/lib/format';
import { saveSignedFile } from '@/lib/signedFile';
import { forgetPendingChatMessage, reservePendingChatMessage } from '@/lib/pendingChatMessage';
import { Button, ErrorState, font, fonts, makeStyles, radius, spacing, useColors, useKeyboardInset } from '@/ui';
import { LoginRequired } from '@/auth/LoginRequired';
import { useT } from '@/i18n';

import { useConversationEvents } from './CommunicationProvider';

const CHAT_FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/zip', 'video/mp4'];
class PendingMessageChoice extends Error {}
type SendMode = 'normal' | 'retry' | 'new';

function randomId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  // MessageSendReq requires UUID syntax. This key is for deduplication, not authentication.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const value = Math.floor(Math.random() * 16);
    return (ch === 'x' ? value : (value & 3) | 8).toString(16);
  });
}

export type ChatScreenProps = {
  conversationId?: string;
  participantId?: string;
  participantName?: string;
  contextType?: ContextType;
  contextId?: string;
};

export function ChatScreen(props: ChatScreenProps) {
  const { claims } = useAuth();
  if (!claims?.userId) return <LoginRequired />;
  return <ChatSession key={`${claims.userId}:${props.conversationId ?? props.participantId}:${props.contextId}`} {...props} />;
}

function ChatSession({
  conversationId: initialConversationId,
  participantId,
  participantName,
  contextType,
  contextId,
}: ChatScreenProps) {
  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const containerRef = React.useRef<View | null>(null);
  const keyboardInset = useKeyboardInset(containerRef);
  const queryClient = useQueryClient();
  const { claims, token } = useAuth();
  const currentUserId = claims?.userId;
  const tokenRef = React.useRef(token);
  const downloadController = React.useRef<AbortController | null>(null);
  React.useEffect(() => {
    tokenRef.current = token;
    return () => { tokenRef.current = null; downloadController.current?.abort(); };
  }, [token]);

  const [activeConvId, setActiveConvId] = React.useState<string | undefined>(initialConversationId);
  const watched = React.useMemo(() => activeConvId ? [activeConvId] : [], [activeConvId]);
  useConversationEvents(watched);
  const [inputText, setInputText] = React.useState<string>('');
  const [openError, setOpenError] = React.useState(false);
  const [openAttempt, setOpenAttempt] = React.useState(0);
  const [selectedFile, setSelectedFile] = React.useState<DocumentPickerAsset | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [downloading, setDownloading] = React.useState<string | null>(null);
  const [savedFile, setSavedFile] = React.useState<string | null>(null);
  const [reportingId, setReportingId] = React.useState<string | null>(null);
  const [reportReason, setReportReason] = React.useState('');
  const [reportBusy, setReportBusy] = React.useState(false);
  const [reportStatus, setReportStatus] = React.useState<string | null>(null);
  const [pendingChoice, setPendingChoice] = React.useState(false);
  const uploaded = React.useRef<{ uri: string; attachment: NonNullable<MessageSendReq['attachments']>[number] } | null>(null);
  const sending = React.useRef(false);
  const lastAttemptBody = React.useRef<string | null>(null);
  const readMessages = React.useRef(new Set<string>());

  // If conversationId wasn't passed directly, find or create it
  React.useEffect(() => {
    let cancelled = false;
    if (activeConvId || !participantId) return;

    const type = contextType && contextId ? contextType : 'GENERAL';
    const id = type === 'GENERAL' ? null : contextId!;
    (async () => {
      try {
        const listRes = await communicationApi.getConversations(0, 50);
        const conversations = pageItems<ConversationDto>(listRes);
        const found = conversations.find(
          (c: ConversationDto) =>
            c.contextType === type && (c.contextId ?? null) === id &&
            c.participants?.some((p: ParticipantDto) => p.userId === participantId)
        );
        if (cancelled) return;
        if (found) {
          setActiveConvId(found.id);
        } else {
          const created = await communicationApi.createConversation({
            participantId,
            contextType: type,
            contextId: id,
          });
          if (!cancelled && created?.result?.id) {
            setActiveConvId(created.result.id);
          }
        }
      } catch {
        if (!cancelled) setOpenError(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeConvId, participantId, contextType, contextId, openAttempt]);

  const messagesQuery = useInfiniteQuery({
    queryKey: [...qk.messages(activeConvId ?? 'pending'), currentUserId],
    enabled: !!activeConvId,
    refetchInterval: 4000,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => communicationApi.getMessages(activeConvId!, pageParam, 50),
    getNextPageParam: (last, pages) => {
      const total = last?.result?.totalPages;
      return total !== undefined ? (pages.length < total ? pages.length : undefined) : (pageItems(last).length === 50 ? pages.length : undefined);
    },
  });

  const sendMutation = useMutation({
    mutationFn: async ({ content, file, mode }: { content: string; file: DocumentPickerAsset | null; mode: SendMode }) => {
      if (!activeConvId || !currentUserId || !token || tokenRef.current !== token) throw new Error(t('chat.khong_the_gui_tin_nhan'));
      const body: Omit<MessageSendReq, 'clientMessageId'> = { content };
      if (file) {
        if (uploaded.current?.uri !== file.uri) {
          const body = new FormData();
          if (file.file) body.append('file', file.file, file.name);
          else body.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as unknown as Blob);
          const { result } = await communicationApi.uploadAttachment(activeConvId, body);
          if (!result?.id || !result.fileUrl || result.status !== 'READY' || result.size <= 0) throw new Error(t('chat.upload_failed'));
          uploaded.current = { uri: file.uri, attachment: { fileUrl: result.fileUrl, fileName: result.fileName, mimeType: result.mime, sizeBytes: result.size } };
        }
        body.attachments = [uploaded.current.attachment];
        body.messageType = 'FILE';
      }
      if (tokenRef.current !== token) throw new Error(t('chat.khong_the_gui_tin_nhan'));
      const bodyKey = JSON.stringify(body);
      const { request, reused } = await reservePendingChatMessage(currentUserId, activeConvId, body, randomId, mode === 'new');
      if (reused && mode === 'normal' && lastAttemptBody.current !== bodyKey) {
        setPendingChoice(true);
        throw new PendingMessageChoice();
      }
      if (tokenRef.current !== token) throw new Error(t('chat.khong_the_gui_tin_nhan'));
      lastAttemptBody.current = bodyKey;
      const response = await communicationApi.sendMessage(activeConvId, request);
      await forgetPendingChatMessage(currentUserId, activeConvId, request.clientMessageId).catch(() => undefined);
      return response;
    },
    onSuccess: () => {
      setPendingChoice(false);
      lastAttemptBody.current = null;
      setInputText('');
      setSelectedFile(null);
      uploaded.current = null;
      void queryClient.invalidateQueries({ queryKey: qk.messages(activeConvId!) });
    },
    onSettled: () => { sending.current = false; },
  });

  const handleSend = (mode: SendMode = 'normal') => {
    const text = inputText.trim();
    if ((!text && !selectedFile) || sendMutation.isPending || sending.current) return;
    sending.current = true;
    if (mode !== 'normal') setPendingChoice(false);
    sendMutation.mutate({ content: text, file: selectedFile, mode });
  };

  const chooseFile = async () => {
    setFileError(null);
    try {
      const result = await getDocumentAsync({ type: CHAT_FILE_TYPES, copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.size || asset.size > 20 * 1024 * 1024) { setFileError(t('chat.file_too_large')); return; }
      if (!asset.mimeType || !CHAT_FILE_TYPES.includes(asset.mimeType.toLowerCase())) {
        setFileError(t('chat.unsupported_file')); return;
      }
      setSelectedFile(asset);
      uploaded.current = null;
    } catch (error) { setFileError(errorMessage(error)); }
  };

  const downloadFile = (attachment: NonNullable<MessageDto['attachments']>[number]) => {
    if (!activeConvId || !token || downloading) return;
    const match = /\/attachments\/([0-9a-f-]{36})\/content(?:\?|$)/i.exec(attachment.fileUrl);
    if (!match) { setFileError(t('chat.download_failed')); return; }
    const id = match[1];
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloading(id);
    setFileError(null);
    setSavedFile(null);
    void (async () => {
      try {
        const { result } = await communicationApi.getAttachmentDownloadUrl(activeConvId, id);
        const saved = await saveSignedFile({
          path: result.url, expectedPath: `/communication/attachments/${id}/content`,
          fileName: attachment.fileName ?? t('chat.attachment'), mimeType: attachment.mimeType,
          token, signal: controller.signal, isCurrent: () => tokenRef.current === token,
        });
        setSavedFile(saved);
      } catch (error) {
        if ((error as { code?: string })?.code !== 'ERR_PICKER_CANCELLED') setFileError(errorMessage(error));
      } finally { downloadController.current = null; setDownloading(null); }
    })();
  };
  const submitMessageReport = async (messageId: string) => {
    const reason = reportReason.trim();
    if (reportBusy || reason.length < 20 || reason.length > 150) return;
    setReportBusy(true);
    setReportStatus(null);
    try {
      const response = await trustApi.submitReport({ targetType: 'MESSAGE', targetId: messageId, reason });
      if (!response?.result?.reportId) throw new Error(t('chat.report_error'));
      setReportingId(null);
      setReportReason('');
      setReportStatus(t('chat.report_success'));
    } catch (error) { setReportStatus(errorMessage(error)); }
    finally { setReportBusy(false); }
  };

  const messages = React.useMemo(() => {
    const byId = new Map<string, MessageDto>();
    for (const page of messagesQuery.data?.pages ?? []) for (const item of pageItems<MessageDto>(page)) byId.set(item.id, item);
    return [...byId.values()].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  }, [messagesQuery.data]);
  React.useEffect(() => {
    for (const message of messages) {
      if (message.senderId === currentUserId || message.readAt || readMessages.current.has(message.id)) continue;
      readMessages.current.add(message.id);
      void communicationApi.markMessageRead(message.id).then(() => {
        void queryClient.invalidateQueries({ queryKey: qk.conversations() });
      }).catch(() => { readMessages.current.delete(message.id); });
    }
  }, [messages, messagesQuery.dataUpdatedAt, currentUserId, queryClient]);

  return (
    <View
      ref={containerRef}
      collapsable={false}
      style={[styles.container, { paddingBottom: keyboardInset > 0 ? keyboardInset : insets.bottom }]}>
      {openError && <ErrorState message={t('chat.khong_the_gui_tin_nhan')} onRetry={() => { setOpenError(false); setOpenAttempt(v => v + 1); }} />}
      {messagesQuery.isError && <ErrorState message={t('states.khong_tai_duoc_du_lieu')} onRetry={() => void messagesQuery.refetch()} />}
      {sendMutation.isError && !(sendMutation.error instanceof PendingMessageChoice) && <Text accessibilityRole="alert" style={styles.errorBanner}>{t('chat.khong_the_gui_tin_nhan')}</Text>}
      {messagesQuery.hasNextPage && <Button title={t('chat.older')} disabled={messagesQuery.isFetchingNextPage} onPress={() => void messagesQuery.fetchNextPage()} />}
      {participantName ? (
        <View style={styles.headerBar}>
          <Text style={styles.headerTitle}>{participantName}</Text>
          {contextId ? <Text style={styles.headerSubtitle}>#{contextId.slice(0, 8)}</Text> : null}
        </View>
      ) : null}

      {messagesQuery.isPending && !messages.length ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : messages.length === 0 ? (
        <View style={styles.centerContainer}>
          <Ionicons name="chatbubbles-outline" size={48} color={colors.muted} />
          <Text style={styles.emptyText}>{t('chat.chua_co_tin_nhan')}</Text>
        </View>
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.messageList}
          renderItem={({ item }) => {
            const isMine = item.senderId === currentUserId;
            return (
              <View style={[styles.bubbleWrapper, isMine ? styles.myBubbleWrapper : styles.theirBubbleWrapper]}>
                <View style={[styles.bubble, isMine ? styles.myBubble : styles.theirBubble]}>
                  <Text style={[styles.bubbleText, isMine ? styles.myBubbleText : styles.theirBubbleText]}>
                    {item.content}
                  </Text>
                  {item.attachments?.map((attachment, index) => <Button key={`${item.id}:${index}`}
                    title={attachment.fileName ?? t('chat.attachment')} variant="secondary"
                    loading={!!downloading && attachment.fileUrl.includes(downloading)}
                    disabled={!!downloading} onPress={() => downloadFile(attachment)} />)}
                  <Text style={[styles.timeText, isMine ? styles.myTimeText : styles.theirTimeText]}>
                    {formatDateTime(item.sentAt)}
                  </Text>
                  {!isMine ? <Button title={t('chat.report_message')} variant="secondary"
                    onPress={() => { setReportingId(item.id); setReportReason(''); setReportStatus(null); }} /> : null}
                  {reportingId === item.id ? <View style={styles.reportForm}>
                    <TextInput style={styles.reportInput} value={reportReason} maxLength={150} multiline
                      placeholder={t('chat.report_reason')} onChangeText={setReportReason} />
                    <Button title={t('chat.report_submit')} loading={reportBusy} disabled={reportReason.trim().length < 20}
                      onPress={() => void submitMessageReport(item.id)} />
                    <Button title={t('chat.report_cancel')} variant="secondary" disabled={reportBusy}
                      onPress={() => setReportingId(null)} />
                  </View> : null}
                </View>
              </View>
            );
          }}
        />
      )}

      {fileError && <Text accessibilityRole="alert" style={styles.errorBanner}>{fileError}</Text>}
      {reportStatus && <Text accessibilityRole="alert" style={styles.statusBanner}>{reportStatus}</Text>}
      {savedFile && <Text style={styles.statusBanner}>{t('chat.saved', { p0: savedFile })}</Text>}
      {pendingChoice && <View style={styles.pendingBox}>
        <Text style={styles.statusBanner}>{t('chat.pending_may_have_sent')}</Text>
        <Button title={t('chat.retry_send')} onPress={() => handleSend('retry')} />
        <Button title={t('chat.send_as_new')} variant="secondary" onPress={() => handleSend('new')} />
      </View>}
      {selectedFile && <Pressable accessibilityRole="button" style={styles.fileChip} onPress={() => { setSelectedFile(null); uploaded.current = null; }}><Text style={styles.fileChipText}>{selectedFile.name} ×</Text></Pressable>}

      <View style={styles.inputBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.attach')} disabled={!activeConvId || sendMutation.isPending} onPress={() => void chooseFile()}>
          <Ionicons name="attach" size={24} color={colors.primary} />
        </Pressable>
        <TextInput
          style={styles.input}
          value={inputText}
          onChangeText={value => { setInputText(value); setPendingChoice(false); }}
          placeholder={t('chat.nhap_tin_nhan')}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={5000}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.gui')}
          disabled={!activeConvId || (!inputText.trim() && !selectedFile) || sendMutation.isPending || pendingChoice}
          onPress={() => handleSend()}
          style={({ pressed }) => [
            styles.sendButton,
            ((!inputText.trim() && !selectedFile) || sendMutation.isPending) && styles.sendButtonDisabled,
            pressed && styles.pressed,
          ]}>
          {sendMutation.isPending ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Ionicons name="send" size={18} color={colors.white} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  container: { flex: 1, backgroundColor: colors.bg },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  emptyText: { fontFamily: fonts.regular, fontSize: font.body, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  errorBanner: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.danger, backgroundColor: colors.dangerBg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2 },
  statusBanner: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.textSecondary, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  pendingBox: { gap: spacing.xs, padding: spacing.md, backgroundColor: colors.surfaceSubtle, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  fileChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, backgroundColor: colors.primaryLight, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  fileChipText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.primaryDark },
  headerBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  headerSubtitle: { fontFamily: fonts.medium, fontSize: font.small, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  messageList: { padding: spacing.md, gap: spacing.sm },
  bubbleWrapper: { flexDirection: 'row', marginVertical: 2 },
  myBubbleWrapper: { justifyContent: 'flex-end' },
  theirBubbleWrapper: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 1,
    borderRadius: radius.lg,
  },
  myBubble: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  theirBubble: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  myBubbleText: { color: colors.primaryInk },
  theirBubbleText: { color: colors.text },
  reportForm: { gap: spacing.xs, marginTop: spacing.sm },
  reportInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.sm,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  timeText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, marginTop: 4, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  myTimeText: { color: colors.primaryInk, opacity: 0.85 },
  theirTimeText: { color: colors.muted },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  sendButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  sendButtonDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
}));
