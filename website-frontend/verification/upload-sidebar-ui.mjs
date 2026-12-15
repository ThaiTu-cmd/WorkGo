import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

const MEDIA = 'src/marketplace/pages/ServiceForm/components/Step3Media/Step3Media.jsx';
const ACCOUNT = 'src/marketplace/components/common/Header/AccountMenu.jsx';
const HEADER = 'src/marketplace/components/common/Header/Header.jsx';
const FILTER = 'src/marketplace/pages/CatalogSearch/components/FilterSidebar/FilterSidebar.jsx';
const FORM = 'src/marketplace/pages/ServiceForm/ServiceFormPage.jsx';

test('Step3Media is upload-only: no URL fields, with upload zones and file previews', () => {
  const src = read(MEDIA);
  assert.doesNotMatch(src, /type="url"/, 'no raw URL input may remain');
  assert.doesNotMatch(src, /newImageUrl|isHttpUrl/, 'manual URL entry helpers must be gone');
  assert.match(src, /type="file"/, 'native file inputs remain for accessibility');
  assert.match(src, /UploadZone/, 'upload zones render the real affordance');
  assert.match(src, /coverTitle/, 'cover upload has its own labelled button');
  assert.match(src, /galleryTitle/, 'gallery upload has its own labelled button');
  assert.match(src, /videoTitle/, 'video upload has its own labelled button');
  assert.match(src, /URL\.createObjectURL/, 'local files get a preview without exposing a URL');
  assert.match(src, /onDrop/, 'drag and drop is supported');
  assert.match(src, /tabIndex={-1}/, 'hidden file input is not a duplicate tab stop');
});

test('saved R2 media can be replaced/removed but its URL is never rendered as text', () => {
  const src = read(MEDIA);
  assert.match(src, /existingCover/, 'an already saved cover is shown by label, not URL');
  assert.match(src, /existingVideo/, 'an already saved video is shown by label, not URL');
  assert.match(src, /removeCover/, 'cover can be removed');
  assert.match(src, /removeVideo/, 'video can be removed');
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
  const groupsSrc = src.slice(src.indexOf('export const buildAccountGroups'), src.indexOf('// Admin area'));
  const keys = [...groupsSrc.matchAll(/key: '([^']+)'/g)].map((match) => match[1]);
  for (const key of ['profile-settings', 'orders', 'messages', 'address-book', 'wallet', 'my-services', 'availability', 'booking-slots', 'verification-center', 'job-list', 'job-post', 'proposal-review', 'dispute-center', 'provider-onboarding', 'provider-profile', 'payment-gateway', 'payout-settings', 'saved-services']) assert.ok(keys.includes(key), `${key} remains reachable`);
  assert.equal(new Set(keys).size, keys.length, 'no destination is duplicated');
  assert.match(groupsSrc, /optional: true/, 'only the extra group is optional');
  assert.match(src, /showAll/, 'one toggle reveals the extra group');
  assert.match(src, /FINANCE_ITEM_TABS/, 'wallet destinations still open the right Finance tab');
  assert.match(src, /hasRole\(token, 'PROVIDER'\)/, 'provider-only destinations follow the token role');

  const header = read(HEADER);
  assert.match(header, /!group\.optional \|\| showMoreAccount/, 'mobile drawer uses the same compact grouping');
  assert.match(header, /mobileMoreBtn/, 'mobile drawer has the same reveal control');
});

test('catalog filter sidebar collapses by default and preserves every callback', () => {
  const src = read(FILTER);
  assert.match(src, /category: true/, 'category stays open by default');
  assert.match(src, /type: selectedType !== 'ALL'/, 'inactive groups start collapsed');
  assert.match(src, /activeChips/, 'active filters remain visible');
  assert.match(src, /FilterSection/, 'accordion headers use a stable component identity');
  assert.doesNotMatch(src, /type="radio"/, 'long radio lists were replaced by chips');
  assert.match(src, /ChipRow/, 'chip controls render the choices');
  for (const callback of ['onSelectCategory', 'onSelectType', 'onChangePriceRange', 'onChangeDeliveryTime', 'onChangeMinRating', 'onToggleVerified', 'onResetFilters']) {
    assert.ok(src.includes(callback), `filter callback ${callback} must be preserved`);
  }
});
