import { Directory } from 'expo-file-system';
import { fetch } from 'expo/fetch';

import { saveSignedFile } from '../signedFile';

jest.mock('expo-file-system', () => ({ Directory: { pickDirectoryAsync: jest.fn() } }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const signature = 'a'.repeat(64);
const signed = `/api/v1/trust/evidence/f1/content?expires=123&signature=${signature}`;

beforeEach(() => jest.clearAllMocks());

test('rejects signed URLs outside the expected file path without fetching', async () => {
  await expect(saveSignedFile({
    path: `/api/v1/trust/evidence/other/content?expires=123&signature=${signature}`,
    expectedPath: '/trust/evidence/f1/content', fileName: 'a.pdf', token: 'token', isCurrent: () => true,
  })).rejects.toThrow('Invalid signed file URL');
  expect(fetch).not.toHaveBeenCalled();
});

test('rejects a signed URL hosted outside the configured gateway', async () => {
  await expect(saveSignedFile({ path: `https://evil.example/api/v1/trust/evidence/f1/content?expires=123&signature=${signature}`,
    expectedPath: '/trust/evidence/f1/content', fileName: 'a.pdf', token: 'token', isCurrent: () => true,
  })).rejects.toThrow('Invalid signed file URL');
  expect(fetch).not.toHaveBeenCalled();
});

test('downloads through gateway with current bearer token and safe filename', async () => {
  const pipeTo = jest.fn().mockResolvedValue(undefined);
  const output = { writableStream: jest.fn().mockReturnValue({}), delete: jest.fn() };
  (Directory.pickDirectoryAsync as jest.Mock).mockResolvedValue({ createFile: jest.fn().mockReturnValue(output) });
  (fetch as jest.Mock).mockResolvedValue({ ok: true, body: { pipeTo } });
  await expect(saveSignedFile({
    path: signed, expectedPath: '/trust/evidence/f1/content', fileName: '../proof.pdf',
    mimeType: 'application/pdf', token: 'token', isCurrent: () => true,
  })).resolves.toBe('.._proof.pdf');
  expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/trust\/evidence\/f1\/content\?expires=123&signature=/),
    expect.objectContaining({ headers: { Authorization: 'Bearer token' }, redirect: 'error' }));
  expect(pipeTo).toHaveBeenCalledTimes(1);
});
