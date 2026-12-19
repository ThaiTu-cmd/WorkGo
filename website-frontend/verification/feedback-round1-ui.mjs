import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

const ORDERS = 'src/marketplace/pages/OrderDashboard/OrderDashboardPage.jsx';
const ORDERS_CSS = 'src/marketplace/pages/OrderDashboard/OrderDashboardPage.module.css';
const EVIDENCE_CSS = 'src/marketplace/pages/OrderDashboard/components/WorkEvidence.module.css';
const SAVED = 'src/marketplace/pages/ServiceDetail/SavedServicesPage.jsx';
const CARD = 'src/marketplace/components/common/ServiceCard/ServiceCard.jsx';
const SERVICES = 'src/components/admin/AdminServices.tsx';
const HERO = 'src/marketplace/components/home/HeroBanner/HeroBanner.jsx';
const PROVIDERS = 'src/components/admin/AdminProvidersWorkspace.tsx';
const TABS = 'src/components/common/CatalogKindTabs.tsx';
const JOBS = 'src/components/pages/jobs/JobListPage.tsx';
const SHELL = 'src/components/shell/MarketplaceShell.tsx';
const HEADER = 'src/marketplace/components/common/Header/Header.jsx';
const ONBOARDING = 'src/components/pages/provider/ProviderOnboardingPage.tsx';
const PROFILE = 'src/components/pages/profile/ProfileSettingsPage.tsx';

const zIndexOf = (css, selector) => {
  const block = css.slice(css.indexOf(selector));
  return Number(block.match(/z-index:\s*(\d+)/)?.[1]);
};

test('order detail drawer stays inside the marketplace scope, above the header and below toasts', () => {
  const src = read(ORDERS);
  assert.doesNotMatch(src, /createPortal/, 'portal to body drops the .marketplaceScope tokens');
  assert.match(src, /<\/table>[\s\S]*<OrderDrawer/, 'drawer renders after the table, not inside <tbody>');
  assert.match(src, /useFocusTrap\(drawerRef, true\)/, 'drawer traps focus');
  assert.match(src, /document\.body\.style\.overflow = 'hidden'/, 'background scroll is locked');
  const drawerZ = zIndexOf(read(ORDERS_CSS), '.drawerBackdrop {');
  const dialogZ = zIndexOf(read(EVIDENCE_CSS), '.overlay,');
  assert.ok(drawerZ > 1100 && drawerZ < 3000, `drawer z-index ${drawerZ} must sit between AccountMenu (1100) and toasts (3000)`);
  assert.ok(dialogZ > drawerZ && dialogZ < 3000, `flow/evidence dialogs (${dialogZ}) must open above the drawer`);
});

test('saved services hydrate provider + cover and the heart reflects the saved state', () => {
  const src = read(SAVED);
  assert.match(src, /hydrateServiceCards/, 'saved rows get the same provider/media enrichment as the catalog');
  assert.match(src, /catalogApi\.saveService\(id, nextSaved\)/, 'heart toggles the real saved flag');
  assert.match(src, /saved=\{!unsavedIds\.has/, 'cards are rendered as saved');
  const card = read(CARD);
  assert.match(card, /onToggleSave/, 'ServiceCard accepts a save handler');
  assert.match(card, /aria-pressed=\{isFavorited\}/, 'heart exposes its pressed state');
});

test('moderation error is shown inside the modal', () => {
  const src = read(SERVICES);
  const dialog = src.slice(src.indexOf('<ConfirmDialog'));
  assert.match(dialog, /error && <Notice tone="error">/);
});

test('hero video fallback listens on the last <source>', () => {
  const src = read(HERO);
  assert.match(src, /<source src="\/hero-videos\/workgo-pink-purple-waves\.mp4"[^>]*onError=/);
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
  assert.doesNotMatch(jobs, /mode === "all" && <CatalogKindTabs/, 'tabs stay visible on every job mode');
  assert.match(jobs, /onNavigate\("catalog", \{ query:/);
  assert.match(read(SHELL), /query=\{jobListQuery\}/);
  assert.match(read(SHELL), /replaceState\(window\.history\.state, "", buildTargetUrl\("job-list", \{ query \}\)/);
});

test('mobile drawer hides provider-only links from non-providers', () => {
  const src = read(HEADER);
  assert.match(src, /isProvider \? \[\{ key: 'availability'/);
  assert.doesNotMatch(src, /t\('becomeProvider'\)/);
});

test('KYC upload slots are one component with distinct labels', () => {
  const src = read(ONBOARDING);
  assert.equal((src.match(/className=\{styles\.uploadDrop\}/g) ?? []).length, 1);
  assert.match(src, /aria-label=\{`\$\{uiCopy\('kycChooseImage'\)\}: \$\{title\}`\}/);
});

test('profile roles are de-duplicated and new i18n keys exist in both languages', () => {
  assert.match(read(PROFILE), /new Set\(/);
  const vi = JSON.parse(read('src/dictionaries/vi.json'));
  const en = JSON.parse(read('src/dictionaries/en.json'));
  for (const key of ['providerName', 'profileId', 'accountLoadFailed', 'kycStatusHint', 'openFile']) {
    assert.ok(vi.adminOperations[key], `vi.adminOperations.${key}`);
    assert.ok(en.adminOperations[key], `en.adminOperations.${key}`);
  }
});
