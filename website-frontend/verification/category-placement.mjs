import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  flattenCategoryTree,
  buildCategoryLookup,
  resolveCategoryNode,
  matchesCategorySlug,
  matchesCategoryId,
  buildCategoryFilterOptions,
} from '../src/marketplace/utils/categoryTree.js';
import { flattenCategories, listPublishedServices } from '../src/marketplace/api/catalogListing.js';
import { toServiceCard, toMyServiceRow, toServiceDetail } from '../src/marketplace/api/adapters.js';
import { catalogApi } from '../src/marketplace/api/catalogApi.js';
import { jobApi } from '../src/marketplace/api/jobApi.js';
import { invalidateServiceListCache } from '../src/marketplace/hooks/useServiceList.js';
import { fetchOpenJobs, invalidateJobListCache } from '../src/marketplace/hooks/useOpenJobs.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const ROOTS = [
  {
    categoryId: 'root-design',
    slug: 'thiet-ke-do-hoa',
    name: 'Thiết kế đồ họa',
    children: [
      { categoryId: 'child-logo', slug: 'thiet-ke-logo', name: 'Thiết kế Logo' },
      { categoryId: 'child-ui', slug: 'thiet-ke-ui-ux', name: 'Thiết kế UI/UX' },
    ],
  },
  {
    categoryId: 'root-it',
    slug: 'lap-trinh-it',
    name: 'Lập trình & IT',
    children: [],
  },
];

test('catalog filters show every root and child, with counts matching parent and child selections', () => {
  const services = [
    { categorySlug: 'thiet-ke-logo', rootCategorySlug: 'thiet-ke-do-hoa' },
    { categorySlug: 'thiet-ke-ui-ux', rootCategorySlug: 'thiet-ke-do-hoa' },
    { categorySlug: 'thiet-ke-do-hoa', rootCategorySlug: 'thiet-ke-do-hoa' },
  ];
  const options = buildCategoryFilterOptions(ROOTS, services);
  assert.deepEqual(options.map(c => [c.slug, c.serviceCount]), [
    ['thiet-ke-do-hoa', 3],
    ['thiet-ke-logo', 1],
    ['thiet-ke-ui-ux', 1],
    ['lap-trinh-it', 0],
  ]);
  assert.equal(options[1].displayName, 'Thiết kế đồ họa › Thiết kế Logo');
  for (const category of options) {
    assert.equal(services.filter(s => matchesCategorySlug(s, category.slug)).length, category.serviceCount);
  }
  assert.ok(buildCategoryFilterOptions(ROOTS).every(c => c.serviceCount === undefined));
  assert.ok(buildCategoryFilterOptions(ROOTS, []).every(c => c.serviceCount === 0));
  assert.deepEqual(buildCategoryFilterOptions([], services), []);
});

test('buildCategoryLookup resolves root and child category placement accurately', () => {
  const { list, byId, bySlug } = buildCategoryLookup(ROOTS);
  assert.equal(list.length, 4);

  const designRoot = byId['root-design'];
  assert.equal(designRoot.parent, null);
  assert.equal(designRoot.rootCategoryId, 'root-design');
  assert.equal(designRoot.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(designRoot.displayName, 'Thiết kế đồ họa');

  const logo = byId['child-logo'];
  assert.equal(logo.parent, 'root-design');
  assert.equal(logo.rootCategoryId, 'root-design');
  assert.equal(logo.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(logo.displayName, 'Thiết kế đồ họa › Thiết kế Logo');
  assert.equal(bySlug['thiet-ke-logo'].categoryId, 'child-logo');

  const itemInChild = {
    categoryId: 'child-logo',
    categorySlug: logo.slug,
    rootCategoryId: logo.rootCategoryId,
    rootCategorySlug: logo.rootCategorySlug,
  };

  assert.equal(matchesCategorySlug(itemInChild, 'ALL'), true);
  assert.equal(matchesCategorySlug(itemInChild, ''), true);
  assert.equal(matchesCategorySlug(itemInChild, 'thiet-ke-do-hoa'), true, 'Parent root category must match child service');
  assert.equal(matchesCategorySlug(itemInChild, 'thiet-ke-logo'), true, 'Child category slug must match child service');
  assert.equal(matchesCategorySlug(itemInChild, 'lap-trinh-it'), false);
  assert.equal(matchesCategorySlug(null, 'thiet-ke-do-hoa'), false);

  assert.equal(matchesCategoryId(itemInChild, 'ALL'), true);
  assert.equal(matchesCategoryId(itemInChild, 'root-design'), true);
  assert.equal(matchesCategoryId(itemInChild, 'child-logo'), true);
  assert.equal(matchesCategoryId(itemInChild, 'root-it'), false);
  assert.equal(matchesCategoryId(null, 'root-design'), false);

  assert.deepEqual(flattenCategoryTree(null), []);
  assert.deepEqual(flattenCategoryTree([]), []);
  assert.equal(flattenCategories, flattenCategoryTree, 'catalogListing.flattenCategories must re-export flattenCategoryTree');

  const fallbackChild = resolveCategoryNode(byId, 'orphan-child', {
    categoryId: 'orphan-child',
    slug: 'brand-guide',
    name: 'Brand Guide',
    parent: 'root-design',
  });
  assert.equal(fallbackChild.rootCategoryId, 'root-design');
  assert.equal(fallbackChild.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(fallbackChild.displayName, 'Thiết kế đồ họa › Brand Guide');
});

test('listPublishedServices enriches flattened categories with parent/root placement metadata', async () => {
  const fakeApi = {
    getRootCategories: async () => ({ result: { data: ROOTS } }),
    listServices: async () => ({
      result: {
        totalPages: 1,
        data: [
          { serviceId: 'svc-1', categoryId: 'child-logo', executionType: 'DIGITAL' },
          { serviceId: 'svc-2', categoryId: 'root-it', executionType: 'ONSITE' },
        ],
      },
    }),
  };
  const { services, categories } = await listPublishedServices({ api: fakeApi });
  assert.equal(services.length, 2);
  const child = categories.find((c) => c.categoryId === 'child-logo');
  assert.equal(child.rootCategoryId, 'root-design');
  assert.equal(child.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(child.displayName, 'Thiết kế đồ họa › Thiết kế Logo');
});

test('adapters preserve rootCategoryId, rootCategorySlug, and categoryName for root, child, and missing categories', () => {
  const { byId } = buildCategoryLookup(ROOTS);
  const childCat = byId['child-logo'];
  const rootCat = byId['root-it'];

  const cardChild = toServiceCard(
    { serviceId: 'svc-1', providerId: 'prov-1', categoryId: 'child-logo', title: 'Logo Pro', slug: 'logo-pro', executionType: 'DIGITAL', basePrice: 500000 },
    { category: childCat },
  );
  assert.equal(cardChild.categorySlug, 'thiet-ke-logo');
  assert.equal(cardChild.rootCategoryId, 'root-design');
  assert.equal(cardChild.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(cardChild.categoryName, 'Thiết kế đồ họa › Thiết kế Logo');
  assert.equal(matchesCategorySlug(cardChild, 'thiet-ke-do-hoa'), true);

  const rowChild = toMyServiceRow(
    { serviceId: 'svc-1', categoryId: 'child-logo', title: 'Logo Pro', slug: 'logo-pro', executionType: 'DIGITAL', status: 'PUBLISHED', basePrice: 500000 },
    [],
    childCat,
  );
  assert.equal(rowChild.categorySlug, 'thiet-ke-logo');
  assert.equal(rowChild.rootCategoryId, 'root-design');
  assert.equal(rowChild.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(rowChild.categoryName, 'Thiết kế đồ họa › Thiết kế Logo');
  assert.equal(matchesCategorySlug(rowChild, 'thiet-ke-do-hoa'), true);

  const rowRoot = toMyServiceRow(
    { serviceId: 'svc-2', categoryId: 'root-it', title: 'Web App', slug: 'web-app', executionType: 'DIGITAL', status: 'PUBLISHED', basePrice: 1000000 },
    [],
    rootCat,
  );
  assert.equal(rowRoot.categorySlug, 'lap-trinh-it');
  assert.equal(rowRoot.rootCategoryId, 'root-it');
  assert.equal(rowRoot.rootCategorySlug, 'lap-trinh-it');
  assert.equal(rowRoot.categoryName, 'Lập trình & IT');

  const detailMissing = toServiceDetail({
    service: { serviceId: 'svc-3', providerId: 'prov-1', categoryId: null, title: 'No Cat', slug: 'no-cat', executionType: 'DIGITAL', status: 'PUBLISHED', basePrice: 100000 },
    category: null,
  });
  assert.equal(detailMissing.categorySlug, null);
  assert.equal(detailMissing.rootCategoryId, null);
  assert.equal(detailMissing.rootCategorySlug, null);
});

test('fetchOpenJobs paginates, deduplicates by jobId, and enriches category placement', async (t) => {
  t.mock.method(catalogApi, 'getRootCategories', async () => ({ result: { data: ROOTS } }));
  const searchCalls = [];
  t.mock.method(jobApi, 'searchJobs', async (params) => {
    searchCalls.push(params);
    if (params.page === 0) {
      return {
        result: {
          totalPages: 2,
          data: [
            { jobId: 'job-1', categoryId: 'child-logo', title: 'Logo', budgetMin: 200000, budgetMax: 500000, executionType: 'DIGITAL' },
            { jobId: 'job-2', categoryId: 'root-it', title: 'API', budgetMin: 1000000, executionType: 'DIGITAL' },
          ],
        },
      };
    }
    return {
      result: {
        totalPages: 2,
        data: [
          // Duplicate job-2 across page boundary + job with missing category
          { jobId: 'job-2', categoryId: 'root-it', title: 'API', budgetMin: 1000000, executionType: 'DIGITAL' },
          { jobId: 'job-3', categoryId: 'unknown-cat', title: 'Other', budgetMin: 300000, executionType: 'ONSITE' },
        ],
      },
    };
  });

  const jobs = await fetchOpenJobs();
  assert.equal(searchCalls.length, 2);
  assert.equal(searchCalls[0].size, 100);
  assert.equal(jobs.length, 3);

  const j1 = jobs.find((j) => j.jobId === 'job-1');
  assert.equal(j1.categorySlug, 'thiet-ke-logo');
  assert.equal(j1.categoryName, 'Thiết kế đồ họa › Thiết kế Logo');
  assert.equal(j1.rootCategoryId, 'root-design');
  assert.equal(j1.rootCategorySlug, 'thiet-ke-do-hoa');
  assert.equal(matchesCategorySlug(j1, 'thiet-ke-do-hoa'), true);

  const j3 = jobs.find((j) => j.jobId === 'job-3');
  assert.equal(j3.categorySlug, null);
  assert.equal(j3.categoryName, '');
  assert.equal(j3.rootCategoryId, 'unknown-cat');
  assert.equal(j3.rootCategorySlug, null);
});

test('invalidateServiceListCache and invalidateJobListCache dispatch instant invalidation events', () => {
  const originalWindow = globalThis.window;
  const events = [];
  globalThis.window = {
    dispatchEvent: (evt) => events.push(evt.type),
  };
  try {
    invalidateServiceListCache();
    invalidateJobListCache();
    assert.deepEqual(events, ['workgo-catalog-changed', 'workgo-jobs-changed']);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test('ServicesToolbar no longer hardcodes stale lap-trinh-cong-nghe or sua-chua-dien-nuoc slugs', () => {
  const toolbar = readFileSync(
    join(root, 'src/marketplace/pages/MyServices/components/ServicesToolbar/ServicesToolbar.jsx'),
    'utf8',
  );
  assert.doesNotMatch(toolbar, /lap-trinh-cong-nghe/);
  assert.doesNotMatch(toolbar, /sua-chua-dien-nuoc/);
  assert.match(toolbar, /useCatalogCategories/);
  assert.match(toolbar, /flattenCategoryTree/);
});

test('MyServicesPage, ServiceFormPage, ServiceDetailPage, and useMyServices wire category tree and cache invalidation', () => {
  const myServicesPage = readFileSync(
    join(root, 'src/marketplace/pages/MyServices/MyServicesPage.jsx'),
    'utf8',
  );
  const serviceFormPage = readFileSync(
    join(root, 'src/marketplace/pages/ServiceForm/ServiceFormPage.jsx'),
    'utf8',
  );
  const serviceDetailPage = readFileSync(
    join(root, 'src/marketplace/pages/ServiceDetail/ServiceDetailPage.jsx'),
    'utf8',
  );
  const useMyServicesSrc = readFileSync(
    join(root, 'src/marketplace/hooks/useMyServices.js'),
    'utf8',
  );

  assert.match(myServicesPage, /matchesCategorySlug/);
  assert.match(myServicesPage, /invalidateServiceListCache/);
  assert.match(serviceFormPage, /invalidateServiceListCache/);
  assert.match(serviceFormPage, /flattenCategoryTree|flattenCategories/);
  assert.match(serviceDetailPage, /service\.categorySlug \|\| service\.rootCategorySlug/);
  assert.match(useMyServicesSrc, /buildCategoryLookup/);
});
