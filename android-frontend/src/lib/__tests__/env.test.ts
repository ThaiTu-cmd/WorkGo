import { resolveApiBaseUrl, resolveMediaUrl } from '../env';

test('uses the emulator gateway without a build-time override', () => {
  expect(resolveApiBaseUrl({})).toBe('http://10.0.2.2:8888/api/v1');
});

test('resolves gateway media and catalog media for React Native images', () => {
  const origin = new URL(resolveApiBaseUrl({ EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL })).origin;
  expect(resolveMediaUrl('/api/v1/identity/profile-media/abc/content'))
    .toBe(`${origin}/api/v1/identity/profile-media/abc/content`);
  expect(resolveMediaUrl('/medias/abc/content')).toContain('/api/v1/catalog/medias/abc/content');
  expect(resolveMediaUrl('https://media.example.com/avatar.webp')).toBe('https://media.example.com/avatar.webp');
});
