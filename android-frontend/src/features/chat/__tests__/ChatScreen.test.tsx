import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { getDocumentAsync } from 'expo-document-picker';
import * as SecureStore from 'expo-secure-store';

import { communicationApi } from '@/api/communicationApi';
import { ChatScreen } from '../ChatScreen';

jest.mock('@/api/communicationApi', () => ({
  communicationApi: {
    getConversations: jest.fn(),
    createConversation: jest.fn(),
    getMessages: jest.fn(),
    sendMessage: jest.fn(),
    markMessageRead: jest.fn(),
    uploadAttachment: jest.fn(),
    getAttachmentDownloadUrl: jest.fn(),
  },
}));

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({
    claims: { userId: 'u1', userName: 'testuser' },
    token: 'test-token',
  }),
}));

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  jest.clearAllMocks();
  (SecureStore as unknown as { __reset: () => void }).__reset();
  Object.values(communicationApi).forEach(fn => (fn as jest.Mock).mockReset());
  (communicationApi.markMessageRead as jest.Mock).mockResolvedValue({ result: {} });
});

test('retry after leaving and reopening chat keeps the original clientMessageId', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.sendMessage as jest.Mock).mockRejectedValueOnce(new Error('Lost ACK')).mockResolvedValueOnce({ result: { id: 'm1' } });
  const first = await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.changeText(screen.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  await screen.findByText('Không thể gửi tin nhắn');
  await first.unmount();
  const second = await renderWithClient(<ChatScreen conversationId="c1" />);
  await second.findByText('Chưa có tin nhắn nào. Hãy gửi lời chào!');
  await fireEvent.changeText(second.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  await waitFor(() => expect(second.getByPlaceholderText('Nhập tin nhắn...').props.value).toBe('hello'));
  const retryButton = second.getByRole('button', { name: 'Gửi' });
  expect(retryButton.props.accessibilityState?.disabled).toBe(false);
  await fireEvent.press(retryButton);
  expect(await second.findByText('Tin nhắn trước có thể đã được gửi.')).toBeTruthy();
  expect(communicationApi.sendMessage).toHaveBeenCalledTimes(1);
  await fireEvent.press(second.getByRole('button', { name: 'Thử gửi lại' }));
  await waitFor(() => expect(communicationApi.sendMessage).toHaveBeenCalledTimes(2));
  const calls = (communicationApi.sendMessage as jest.Mock).mock.calls;
  expect(calls[1][1].clientMessageId).toBe(calls[0][1].clientMessageId);
});

test('after an ambiguous send, identical text can be sent as a new message', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.sendMessage as jest.Mock).mockRejectedValueOnce(new Error('Lost ACK')).mockResolvedValueOnce({ result: { id: 'm2' } });
  const first = await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.changeText(first.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  await fireEvent.press(first.getByRole('button', { name: 'Gửi' }));
  await first.findByText('Không thể gửi tin nhắn');
  await first.unmount();
  const second = await renderWithClient(<ChatScreen conversationId="c1" />);
  await second.findByText('Chưa có tin nhắn nào. Hãy gửi lời chào!');
  await fireEvent.changeText(second.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  await waitFor(() => expect(second.getByPlaceholderText('Nhập tin nhắn...').props.value).toBe('hello'));
  await fireEvent.press(second.getByRole('button', { name: 'Gửi' }));
  await second.findByText('Tin nhắn trước có thể đã được gửi.');
  await fireEvent.press(second.getByRole('button', { name: 'Gửi như tin mới' }));
  await waitFor(() => expect(communicationApi.sendMessage).toHaveBeenCalledTimes(2));
  const calls = (communicationApi.sendMessage as jest.Mock).mock.calls;
  expect(calls[1][1].clientMessageId).not.toBe(calls[0][1].clientMessageId);
});

test('marks incoming unread messages read but does not mark the current user messages', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [
    { id: 'incoming', senderId: 'u2', content: 'Hello', sentAt: '2026-11-17T09:00:00Z', readAt: null },
    { id: 'mine', senderId: 'u1', content: 'Mine', sentAt: '2026-11-17T09:01:00Z', readAt: null },
  ] } });
  await renderWithClient(<ChatScreen conversationId="c1" />);
  await waitFor(() => expect(communicationApi.markMessageRead).toHaveBeenCalledWith('incoming'));
  expect(communicationApi.markMessageRead).toHaveBeenCalledTimes(1);
});

test('retry after a lost send response keeps the original clientMessageId', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.sendMessage as jest.Mock).mockRejectedValueOnce(new Error('Network failed')).mockResolvedValueOnce({ result: { id: 'm1' } });
  await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.changeText(screen.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  expect(await screen.findByText('Không thể gửi tin nhắn')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  await waitFor(() => expect(communicationApi.sendMessage).toHaveBeenCalledTimes(2));
  const calls = (communicationApi.sendMessage as jest.Mock).mock.calls;
  expect(calls[0][1].clientMessageId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  expect(calls[1][1].clientMessageId).toBe(calls[0][1].clientMessageId);
  await waitFor(() => expect(screen.getByPlaceholderText('Nhập tin nhắn...').props.value).toBe(''));
});

test('attachment send retry reuses the upload receipt and message id', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [{ uri: 'file://a.pdf', name: 'a.pdf', size: 120, mimeType: 'application/pdf' }] });
  (communicationApi.uploadAttachment as jest.Mock).mockResolvedValue({ result: { id: 'f1', fileUrl: 'http://localhost:8086/communication/attachments/f1/content', fileName: 'a.pdf', mime: 'application/pdf', size: 120, status: 'READY' } });
  (communicationApi.sendMessage as jest.Mock).mockRejectedValueOnce(new Error('Lost ACK')).mockResolvedValueOnce({ result: { id: 'm1' } });
  await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Đính kèm tệp' }));
  await screen.findByText('a.pdf ×');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  await screen.findByText('Không thể gửi tin nhắn');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  await waitFor(() => expect(communicationApi.sendMessage).toHaveBeenCalledTimes(2));
  expect(communicationApi.uploadAttachment).toHaveBeenCalledTimes(1);
  const calls = (communicationApi.sendMessage as jest.Mock).mock.calls;
  expect(calls[0][1]).toEqual(calls[1][1]);
  expect(calls[0][1].attachments[0].fileName).toBe('a.pdf');
});

test('rejects a file format the chat backend does not accept before upload', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file://notes.txt', name: 'notes.txt', size: 12, mimeType: 'text/plain' }],
  });
  await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Đính kèm tệp' }));
  expect(await screen.findByText('Định dạng tệp không được hỗ trợ.')).toBeTruthy();
  expect(screen.queryByText('notes.txt ×')).toBeNull();
  expect(communicationApi.uploadAttachment).not.toHaveBeenCalled();
});

test('new contact opens a verified conversation for the supplied order', async () => {
  (communicationApi.getConversations as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.createConversation as jest.Mock).mockResolvedValue({ result: { id: 'general-1' } });
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.sendMessage as jest.Mock).mockResolvedValue({ result: { id: 'sent' } });
  await renderWithClient(<ChatScreen participantId="u2" contextType="ORDER" contextId="o1" />);
  await waitFor(() => expect(communicationApi.getMessages).toHaveBeenCalled());
  expect(communicationApi.createConversation).toHaveBeenCalledWith({ participantId: 'u2', contextType: 'ORDER', contextId: 'o1' });
});

test('a general contact has no context id', async () => {
  (communicationApi.getConversations as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.createConversation as jest.Mock).mockResolvedValue({ result: { id: 'general-1' } });
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  await renderWithClient(<ChatScreen participantId="u2" />);
  await waitFor(() => expect(communicationApi.createConversation).toHaveBeenCalledWith({ participantId: 'u2', contextType: 'GENERAL', contextId: null }));
});

test('a failed read acknowledgment retries when an identical poll completes', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [{ id: 'm1', senderId: 'u2', content: 'unread', sentAt: '2026-11-17T09:00:00Z', readAt: null }] } });
  (communicationApi.markMessageRead as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ result: {} });
  await render(<QueryClientProvider client={client}><ChatScreen conversationId="c1" /></QueryClientProvider>);
  await waitFor(() => expect(communicationApi.markMessageRead).toHaveBeenCalledTimes(1));
  await act(async () => { await client.invalidateQueries({ queryKey: ['messages', 'c1'] }); });
  await waitFor(() => expect(communicationApi.markMessageRead).toHaveBeenCalledTimes(2));
});

test('renders empty message state when no messages', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValueOnce({
    result: { data: [] },
  });

  await renderWithClient(<ChatScreen conversationId="c1" participantName="Thợ Điện Nước" />);

  expect(await screen.findByText('Thợ Điện Nước')).toBeTruthy();
  expect(await screen.findByText('Chưa có tin nhắn nào. Hãy gửi lời chào!')).toBeTruthy();
});

test('renders message list and sends message', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValueOnce({
    result: {
      data: [
        {
          id: 'm1',
          conversationId: 'c1',
          senderId: 'u2',
          content: 'Chào bạn, tôi sẽ đến lúc 9h',
          sentAt: '2026-11-17T09:00:00Z',
        },
      ],
    },
  });
  (communicationApi.sendMessage as jest.Mock).mockResolvedValueOnce({
    result: { id: 'm2' },
  });

  await renderWithClient(<ChatScreen conversationId="c1" participantName="Thợ Điện Nước" />);

  expect(await screen.findByText('Chào bạn, tôi sẽ đến lúc 9h')).toBeTruthy();

  const input = screen.getByPlaceholderText('Nhập tin nhắn...');
  await fireEvent.changeText(input, 'Vâng, cảm ơn bạn!');

  const sendBtn = screen.getByRole('button', { name: 'Gửi' });
  await fireEvent.press(sendBtn);

  await waitFor(() => {
    expect(communicationApi.sendMessage).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({
        content: 'Vâng, cảm ơn bạn!',
      })
    );
  });
});

test('rapid double tap submits one message', async () => {
  (communicationApi.getMessages as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (communicationApi.sendMessage as jest.Mock).mockResolvedValue({ result: { id: 'm1' } });
  await renderWithClient(<ChatScreen conversationId="c1" />);
  await fireEvent.changeText(screen.getByPlaceholderText('Nhập tin nhắn...'), 'hello');
  const button = screen.getByRole('button', { name: 'Gửi' });
  fireEvent.press(button);
  fireEvent.press(button);
  await waitFor(() => expect(communicationApi.sendMessage).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByPlaceholderText('Nhập tin nhắn...').props.value).toBe(''));
});
