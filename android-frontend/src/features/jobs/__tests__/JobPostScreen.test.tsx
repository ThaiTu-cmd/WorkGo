import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDocumentAsync } from 'expo-document-picker';

import { jobApi, type JobDetailDto } from '@/api/jobApi';

import { JobPostScreen } from '../JobPostScreen';

jest.mock('@/api/jobApi', () => ({
  jobApi: {
    createJob: jest.fn(),
    createDraft: jest.fn(),
    getCreationReceipt: jest.fn(),
    uploadAttachment: jest.fn(),
    publishJob: jest.fn(),
  },
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ status: 'signedIn', claims: { userId: 'client-1' } }) }));

jest.mock('@/api/catalogApi', () => ({
  catalogApi: {
    getRootCategories: jest.fn().mockResolvedValue({
      result: {
        data: [
          { categoryId: 'cat-1', name: 'Thiết kế' },
          { categoryId: 'cat-2', name: 'Sửa chữa' },
        ],
      },
    }),
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const mockJobDetail: JobDetailDto = {
  jobId: 'job-new',
  clientId: 'client-1',
  categoryId: 'cat-1',
  title: 'Thiết kế bao bì đóng gói nông sản chất lượng cao',
  description: 'Cần thiết kế nhãn dán, túi giấy và hộp carton cho 3 dòng sản phẩm.',
  budgetMin: 3000000,
  budgetMax: 5000000,
  currency: 'VND',
  executionType: 'DIGITAL',
  status: 'OPEN',
  createdAt: '2026-11-01T00:00:00Z',
};

describe('JobPostScreen', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    (jobApi.getCreationReceipt as jest.Mock).mockRejectedValue({ status: 404 });
  });

  test('displays checklist and creates job when valid', async () => {
    (jobApi.createJob as jest.Mock).mockResolvedValue({
      result: mockJobDetail,
    });
    (jobApi.createDraft as jest.Mock).mockResolvedValue({ result: { ...mockJobDetail, status: 'PAUSED' } });
    const onSuccess = jest.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await render(
      <QueryClientProvider client={client}>
        <JobPostScreen onSuccess={onSuccess} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Đăng Việc Làm Mới')).toBeTruthy();
      expect(screen.getByText('Tiêu chuẩn đăng việc')).toBeTruthy();
    });

    await fireEvent.changeText(
      screen.getByPlaceholderText('Ví dụ: Thiết kế bộ logo nhận diện thương hiệu'),
      'Thiết kế bao bì đóng gói nông sản chất lượng cao'
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText('Mô tả cụ thể yêu cầu công việc, phạm vi bàn giao...'),
      'Cần thiết kế nhãn dán, túi giấy và hộp carton cho 3 dòng sản phẩm.'
    );
    await fireEvent.changeText(screen.getByPlaceholderText('2500000'), '3000000');

    await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Đăng Tin Việc Làm' });
      expect(btn.props.accessibilityState.disabled).toBe(false);
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(jobApi.createDraft).toHaveBeenCalledWith(expect.objectContaining({ title: mockJobDetail.title }), expect.any(String));
      expect(jobApi.createJob).not.toHaveBeenCalled();
      expect(onSuccess).toHaveBeenCalledWith('job-new');
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Đăng Tin Việc Làm' }));

    await waitFor(() => {
      expect(jobApi.createJob).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Thiết kế bao bì đóng gói nông sản chất lượng cao',
          budgetMin: 3000000,
        }), expect.any(String)
      );
      expect(onSuccess).toHaveBeenCalledWith('job-new');
    });
  });

  test('saving a draft waits for file upload and keeps it paused', async () => {
    (jobApi.createDraft as jest.Mock).mockResolvedValue({ result: { ...mockJobDetail, status: 'PAUSED' } });
    (jobApi.uploadAttachment as jest.Mock).mockResolvedValue({ result: { id: 'file-1', status: 'READY' } });
    (getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///brief.pdf', name: 'brief.pdf', size: 100, mimeType: 'application/pdf' }] });
    const onSuccess = jest.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(<QueryClientProvider client={client}><JobPostScreen onSuccess={onSuccess} /></QueryClientProvider>);
    await fireEvent.changeText(screen.getByPlaceholderText('Ví dụ: Thiết kế bộ logo nhận diện thương hiệu'), mockJobDetail.title);
    await fireEvent.changeText(screen.getByPlaceholderText('Mô tả cụ thể yêu cầu công việc, phạm vi bàn giao...'), mockJobDetail.description);
    await fireEvent.changeText(screen.getByPlaceholderText('2500000'), '3000000');
    await fireEvent.press(screen.getByRole('button', { name: 'Chọn tệp đính kèm' }));
    await waitFor(() => expect(screen.getByText('brief.pdf')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('job-new'));
    expect(jobApi.uploadAttachment).toHaveBeenCalledWith('job-new', expect.any(FormData), expect.any(AbortSignal));
    expect(jobApi.publishJob).not.toHaveBeenCalled();
    client.clear();
  });

});
