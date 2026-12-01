import { Directory } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';

import { API_BASE_URL } from '@/lib/env';

export async function saveSignedFile({
  path, expectedPath, fileName, mimeType, token, signal, isCurrent,
}: {
  path: string;
  expectedPath: string;
  fileName: string;
  mimeType?: string;
  token: string;
  signal?: AbortSignal;
  isCurrent: () => boolean;
}): Promise<string | null> {
  const base = new URL(API_BASE_URL);
  const target = new URL(path, base);
  const normalized = target.pathname.startsWith(base.pathname + '/')
    ? target.pathname.slice(base.pathname.length) : target.pathname;
  if (target.origin !== base.origin || normalized !== expectedPath) throw new Error('Invalid signed file URL');
  const query = target.search.slice(1);
  if (!/^expires=\d+&signature=[0-9a-f]{64}$/i.test(query)) throw new Error('Invalid signed file URL');
  const name = fileName.replace(/[\\/]/g, '_').trim();
  const safeName = name && name !== '.' && name !== '..' ? name : 'attachment';
  const destination = Platform.OS === 'web' ? null : await Directory.pickDirectoryAsync();
  if (!isCurrent()) throw new Error('Session changed');
  const response = await fetch(API_BASE_URL + normalized + target.search, {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal,
  });
  if (!response.ok || !isCurrent()) throw new Error('Download failed');
  if (destination) {
    if (!response.body) throw new Error('Download failed');
    const output = destination.createFile(safeName, mimeType ?? null);
    try {
      await response.body.pipeTo(output.writableStream(), { signal });
      if (!isCurrent()) throw new Error('Session changed');
    } catch (error) {
      output.delete();
      throw error;
    }
  } else {
    if (!isCurrent()) throw new Error('Session changed');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = safeName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return safeName;
}
