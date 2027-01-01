import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEFAULT_RELEASES_REPO = 'ThaiTu-cmd/WorkGo';
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const DISMISSED_KEY = 'workgo:dismissed-android-update-v1';
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8_000;

export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export type GitHubReleaseAsset = {
  name?: string;
  browser_download_url?: string;
};

export type GitHubRelease = {
  tag_name?: string;
  html_url?: string;
  body?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
};

export type AndroidAppUpdate = {
  versionName: string;
  versionCode: number;
  currentVersionName: string;
  currentVersionCode: number;
  releaseUrl: string;
  downloadUrl: string;
};

type DismissedRecord = {
  versionCode: number;
  dismissedAt: number;
};

export function resolveReleasesRepo(raw?: string | null): string {
  const value = raw?.trim();
  if (value && REPO_PATTERN.test(value)) return value;
  return DEFAULT_RELEASES_REPO;
}

export function getInstalledAndroidVersion(): { versionName: string; versionCode: number } {
  const cfg = Constants.expoConfig;
  const versionName = typeof cfg?.version === 'string' && cfg.version.trim() ? cfg.version.trim() : '1.0.0';
  const rawCode = cfg?.android?.versionCode;
  const parsed = typeof rawCode === 'number' ? rawCode : Number.parseInt(String(rawCode ?? ''), 10);
  const versionCode = Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
  return { versionName, versionCode };
}

export function isAllowedGitHubReleaseUrl(url: string | undefined, repo: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.origin === 'https://github.com' && parsed.pathname.startsWith(`/${repo}/releases/`);
  } catch {
    return false;
  }
}

export function parseReleaseVersionCode(release: GitHubRelease, apkName?: string): number | null {
  const tag = release.tag_name ?? '';
  const fromTag = tag.match(/-b(\d+)$/);
  if (fromTag) return Number.parseInt(fromTag[1], 10);

  if (apkName) {
    const fromAsset = apkName.match(/-b(\d+)\.apk$/i);
    if (fromAsset) return Number.parseInt(fromAsset[1], 10);
  }

  const fromBody = (release.body ?? '').match(/versionCode\s*[:=]\s*`?(\d+)`?/i);
  if (fromBody) return Number.parseInt(fromBody[1], 10);

  return null;
}

export function parseReleaseVersionName(tagName: string): string {
  return tagName.replace(/^android-v/, '').replace(/-b\d+$/, '') || tagName;
}

export function pickLatestAndroidUpdate(
  releases: unknown,
  current: { versionName: string; versionCode: number },
  repo: string,
): AndroidAppUpdate | null {
  if (!Array.isArray(releases)) return null;

  let best: AndroidAppUpdate | null = null;
  for (const item of releases as GitHubRelease[]) {
    if (!item || item.draft || item.prerelease) continue;
    const tag = typeof item.tag_name === 'string' ? item.tag_name : '';
    if (!tag.startsWith('android-v')) continue;

    const assets = Array.isArray(item.assets) ? item.assets : [];
    const apkAsset = assets.find(
      (asset) =>
        typeof asset?.name === 'string' &&
        asset.name.toLowerCase().endsWith('.apk') &&
        isAllowedGitHubReleaseUrl(asset.browser_download_url, repo),
    );
    if (!apkAsset || !isAllowedGitHubReleaseUrl(apkAsset.browser_download_url, repo)) continue;

    const versionCode = parseReleaseVersionCode(item, apkAsset.name);
    if (!versionCode || versionCode <= current.versionCode) continue;

    const releaseUrl = isAllowedGitHubReleaseUrl(item.html_url, repo) ? item.html_url : apkAsset.browser_download_url;
    if (!best || versionCode > best.versionCode) {
      best = {
        versionName: parseReleaseVersionName(tag),
        versionCode,
        currentVersionName: current.versionName,
        currentVersionCode: current.versionCode,
        releaseUrl,
        downloadUrl: apkAsset.browser_download_url,
      };
    }
  }
  return best;
}

export async function isUpdateDismissed(versionCode: number, now = Date.now()): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(DISMISSED_KEY);
    if (!raw) return false;
    const record = JSON.parse(raw) as Partial<DismissedRecord>;
    if (typeof record.versionCode !== 'number' || typeof record.dismissedAt !== 'number') return false;
    if (record.versionCode < versionCode) return false;
    return now - record.dismissedAt < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export async function dismissUpdate(versionCode: number, now = Date.now()): Promise<void> {
  try {
    const record: DismissedRecord = { versionCode, dismissedAt: now };
    await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(record));
  } catch {
    // Non-blocking preference write.
  }
}

type FetchOptions = {
  platform?: string;
  isDev?: boolean;
  repo?: string;
  current?: { versionName: string; versionCode: number };
  fetchImpl?: typeof fetch;
};

export async function fetchAvailableAndroidUpdate(options: FetchOptions = {}): Promise<AndroidAppUpdate | null> {
  const platform = options.platform ?? Platform.OS;
  const isDev = options.isDev ?? __DEV__;
  if (platform !== 'android' || isDev) return null;

  const repo = resolveReleasesRepo(options.repo ?? process.env.EXPO_PUBLIC_ANDROID_RELEASES_REPO);
  const current = options.current ?? getInstalledAndroidVersion();
  const fetchFn = options.fetchImpl ?? fetch;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchFn(`https://api.github.com/repos/${repo}/releases?per_page=10`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return pickLatestAndroidUpdate(data, current, repo);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
