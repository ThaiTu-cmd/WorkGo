import test from 'node:test';
import assert from 'node:assert/strict';
import { toPackages, toMyServiceRow } from '../src/marketplace/api/adapters.js';
import { toServiceBody, toPackageBody, planAddonChanges } from '../src/marketplace/pages/ServiceForm/serviceFormSync.js';
import { validatePackagePrices } from '../src/marketplace/pages/ServiceForm/formValidation.js';

test('legacy service keeps its original Basic price and hides other tiers', () => {
  const packages = toPackages([
    { packageId: 'premium', price: 300000, createdAt: '2024-03-03T00:00:00Z' },
    { packageId: 'basic', price: 100000, createdAt: '2024-03-01T00:00:00Z' },
    { packageId: 'standard', price: 200000, createdAt: '2024-03-02T00:00:00Z' },
  ]);
  assert.deepEqual(packages.map(pkg => pkg.id), ['basic']);
  assert.equal(toMyServiceRow({ serviceId: 'one', basePrice: 100000 }, packages).priceRange, '100.000 ₫');
});

test('service price and optional add-on prices stay separate', () => {
  const form = {
    title: 'Thiết kế giao diện', categoryId: 'design', executionType: 'DIGITAL',
    description: 'Thiết kế giao diện theo yêu cầu',
    packages: { basic: { title: 'Giá dịch vụ', price: 100000, days: 3, rev: '2' } },
  };
  assert.equal(validatePackagePrices(form.packages), null);
  assert.equal(toServiceBody(form).basePrice, 100000);
  assert.equal(toPackageBody(form.packages.basic, 'DIGITAL', 'basic').price, 100000);
  assert.deepEqual(planAddonChanges([], [{ name: 'Thêm trang', desc: 'Một trang', price: 50000 }]).create,
    [{ name: 'Thêm trang', description: 'Một trang', price: 50000, currency: 'VND' }]);
});
