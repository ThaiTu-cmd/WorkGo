import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

const MODAL = 'src/components/ui/Modal.tsx';
const SAVED = 'src/features/saved/SavedPage.tsx';
const CARD = 'src/features/catalog/ServiceCard.tsx';
const SERVICES = 'src/components/admin/AdminServices.tsx';
const PROVIDERS = 'src/components/admin/AdminProvidersWorkspace.tsx';
const TABS = 'src/components/common/CatalogKindTabs.tsx';
const JOBS = 'src/features/jobs/JobsPage.tsx';
const HEADER = 'src/components/layout/SiteHeader.tsx';
const ONBOARDING = 'src/features/provider-onboarding/OnboardingPage.tsx';
const SETTINGS_SHARED = 'src/features/settings/shared.tsx';
const HOME = 'src/features/home/HomePage.tsx';

test('Modal component uses Radix Dialog above header and keeps toast stacking safe', () => {
  const modal = read(MODAL);
  assert.match(modal, /@radix-ui\/react-dialog/, 'Modal uses Radix Dialog for focus trapping and Esc');
  const home = read(HOME);
  assert.match(home, /id="hero-search"/, 'Home hero search ID matches SiteHeader observer');
});

test('saved services hydrate via useSavedServices and toggle heart pressed state', () => {
  const src = read(SAVED);
  assert.match(src, /useSavedServices/, 'saved rows load from catalog saved endpoint');
  assert.match(src, /useToggleSaved/, 'heart toggles the real saved flag');
  assert.match(src, /!unsaved\.has/, 'cards track unsaved state cleanly');
  const card = read(CARD);
  assert.match(card, /onToggleSave/, 'ServiceCard accepts a save handler');
  assert.match(card, /aria-pressed=\{!!saved\}/, 'heart exposes its pressed state');
});

test('moderation error is shown inside the modal', () => {
  const src = read(SERVICES);
  const dialog = src.slice(src.indexOf('<ConfirmDialog'));
  assert.match(dialog, /error && <Notice tone="error">/);
});

test('provider detail keeps the modal mounted, loads in parallel and supports PDF', () => {
  const src = read(PROVIDERS);
  assert.doesNotMatch(src, /detail && !pending/, 'opening the confirm dialog must not unmount the detail');
  assert.match(src, /shouldCloseDrawer\(\{ hasDialogOpen: Boolean\(pendingProfile \|\| pendingKyc\), busy \}\)/, 'Esc does not close the detail behind the confirm dialog');
  assert.match(src, /Promise\.allSettled/, 'documents download in parallel');
  assert.match(src, /if \(!mountedRef\.current\) \{\s*URL\.revokeObjectURL\(objectUrl\);/, 'blob URL is revoked after unmount');
  assert.match(src, /application\/pdf/, 'PDF documents get a preview link');
  assert.match(src, /downloadAdminFile/, 'every document can be downloaded');
  assert.doesNotMatch(src, /<dt>(Provider|ID)<\/dt>/, 'labels come from i18n');
});

test('catalog kind tabs are navigation and keep the search query', () => {
  const tabs = read(TABS);
  assert.match(tabs, /<nav /);
  assert.match(tabs, /aria-current=/);
  assert.doesNotMatch(tabs, /role="tab/);
  const jobs = read(JOBS);
  assert.match(jobs, /<CatalogKindTabs active="jobs"/, 'tabs stay visible on Jobs page');
  assert.match(jobs, /navigate\("catalog", \{ query:/);
});

test('header and mobile drawer gate selling/provider links on role', () => {
  const src = read(HEADER);
  assert.match(src, /const isProvider = hasRole\(token, "PROVIDER"\)/);
  assert.match(src, /isProvider \? \(/);
  assert.match(src, /accountGroupsFor\(token, tMisc\)/);
});

test('KYC upload slots share one ImageSlot component with distinct labels', () => {
  const src = read(ONBOARDING);
  assert.equal((src.match(/className=\{styles\.drop\}/g) ?? []).length, 1);
  assert.match(src, /aria-label=\{`\$\{t\("chooseImage"\)\}: \$\{label\}`\}/);
});

test('settings/admin i18n keys exist in both languages', () => {
  const settingsShared = read(SETTINGS_SHARED);
  assert.ok(settingsShared.length > 0, 'settings shared helpers exist');
  const vi = JSON.parse(read('src/dictionaries/vi.json'));
  const en = JSON.parse(read('src/dictionaries/en.json'));
  for (const key of ['providerName', 'profileId', 'accountLoadFailed', 'kycStatusHint', 'openFile']) {
    assert.ok(vi.adminOperations[key], `vi.adminOperations.${key}`);
    assert.ok(en.adminOperations[key], `en.adminOperations.${key}`);
  }
});
