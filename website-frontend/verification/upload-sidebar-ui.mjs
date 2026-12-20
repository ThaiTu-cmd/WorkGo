import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

const MEDIA = 'src/features/service-form/GalleryStep.tsx';
const ACCOUNT = 'src/components/layout/AccountMenu.tsx';
const HEADER = 'src/components/layout/SiteHeader.tsx';
const CATALOG = 'src/features/catalog/CatalogPage.tsx';
const FORM = 'src/features/service-form/form.ts';

test('GalleryStep is upload-only: no URL fields, with file pickers and previews', () => {
  const src = read(MEDIA);
  assert.doesNotMatch(src, /type="url"/, 'no raw URL input may remain');
  assert.doesNotMatch(src, /newImageUrl|isHttpUrl/, 'manual URL entry helpers must be gone');
  assert.match(src, /type="file"/, 'native file inputs remain for accessibility');
  assert.match(src, /previewUrl/, 'local files get an object URL preview without exposing URL text');
  assert.match(src, /removeCover/, 'cover can be removed');
  assert.match(src, /removeImage/, 'gallery image can be removed');
});

test('saved R2 media can be replaced/removed through catalogApi.uploadMedia', () => {
  const src = read(MEDIA);
  assert.match(src, /replace/, 'saved cover/video can be replaced');
  assert.match(src, /catalogMediaUrl/, 'saved media uses catalogMediaUrl helper');
  const form = read(FORM);
  assert.match(form, /catalogApi\.uploadMedia/, 'uploads still go through the R2-backed catalog endpoint');
});

test('new i18n keys exist in both dictionaries and dictionaries stay valid JSON', () => {
  const vi = JSON.parse(read('src/dictionaries/vi.json'));
  const en = JSON.parse(read('src/dictionaries/en.json'));
  const uploadKeys = ['coverTitle', 'coverHint', 'galleryTitle', 'galleryHint', 'videoTitle', 'videoHint', 'dropLabel', 'selected', 'remove', 'existingCover', 'existingVideo'];
  const navKeys = ['accountGroupWork', 'accountGroupMore', 'accountShowMore', 'accountShowLess', 'filterActive', 'filterRemove', 'filterPriceFrom', 'filterPriceTo'];
  for (const key of [...uploadKeys, ...navKeys]) {
    assert.ok(vi.catalogUpload?.[key] ?? vi.misc?.[key], `vi dictionary must define ${key}`);
    assert.ok(en.catalogUpload?.[key] ?? en.misc?.[key], `en dictionary must define ${key}`);
  }
  for (const key of uploadKeys) {
    assert.ok(vi.catalogUpload[key], `vi.catalogUpload.${key}`);
    assert.ok(en.catalogUpload[key], `en.catalogUpload.${key}`);
  }
});

test('account menu keeps every destination but hides the less-used group behind one toggle', () => {
  const src = read(ACCOUNT);
  const groupsSrc = src.slice(src.indexOf('export const buildAccountGroups'), src.indexOf('export const buildAdminGroup'));
  const keys = [...groupsSrc.matchAll(/key: "([^"]+)"/g)].map((match) => match[1]);
  for (const key of ['profile-settings', 'orders', 'messages', 'address-book', 'wallet', 'my-services', 'availability', 'booking-slots', 'verification-center', 'job-list', 'job-post', 'proposal-review', 'dispute-center', 'provider-onboarding', 'provider-profile', 'payment-gateway', 'payout-settings', 'saved-services']) assert.ok(keys.includes(key), `${key} remains reachable`);
  assert.equal(new Set(keys).size, keys.length, 'no destination is duplicated');
  assert.match(groupsSrc, /optional: true/, 'only the extra group is optional');
  assert.match(src, /showAll/, 'one toggle reveals the extra group');
  assert.match(src, /FINANCE_ITEM_TABS/, 'wallet destinations still open the right Finance tab');
  assert.match(src, /hasRole\(token, "PROVIDER"\)/, 'provider-only destinations follow the token role');

  const header = read(HEADER);
  assert.match(header, /!group\.optional/, 'mobile drawer keeps the compact grouping');
});

test('catalog page uses URL-backed dropdown filters with active chips and reset', () => {
  const src = read(CATALOG);
  for (const key of ['category', 'type', 'min', 'max', 'days', 'rating', 'verified', 'sort']) {
    assert.ok(src.includes(`"${key}"`), `URL filter key ${key} must be preserved`);
  }
  assert.match(src, /FilterDropdown/, 'toolbar uses accessible FilterDropdown controls');
  assert.match(src, /chips\.push/, 'active filters render removable chips');
  assert.match(src, /clearAll/, 'reset action clears all filters');
});
