import { hasRole } from '../../marketplace/utils/jwt.js';

const ADMIN_ROLE_LIST = ['ADMIN', 'SUPER_ADMIN'];

const SHARED_VIEW_SECTIONS = new Set([
  '',
  'jobs',
  'services',
  'reviews',
  'reports',
  'disputes',
  'cases',
  'order-support',
  'reward-reviews',
  'monitoring',
  'escrow',
  'payouts',
  'reconciliation',
  'audit',
]);

const SUPER_ADMIN_VIEW_SECTIONS = new Set([
  'users',
  'providers',
  'verifications',
  'sanctions',
  'score-reviews',
  'categories',
  'fees',
  'support',
]);

const ADMIN_MUTATE_SECTIONS = new Set([
  'jobs',
  'services',
  'reviews',
  'reports',
  'disputes',
  'cases',
  'order-support',
  'reward-reviews',
  'payouts',
  'reconciliation',
]);

const SUPER_ADMIN_MUTATE_SECTIONS = new Set([
  'users',
  'providers',
  'verifications',
  'sanctions',
  'score-reviews',
  'categories',
  'fees',
  'support',
  'audit-export',
]);

function normalizeSection(path = '') {
  return String(path ?? '').replace(/^\/+/, '').split('/')[0];
}

export function getAdminRoles(token) {
  return ADMIN_ROLE_LIST.filter((role) => hasRole(token, role));
}

export function canAccessAdminPath(token, path = '') {
  const roles = getAdminRoles(token);
  if (roles.length === 0) return false;
  const section = normalizeSection(path);
  if (SHARED_VIEW_SECTIONS.has(section)) return true;
  if (SUPER_ADMIN_VIEW_SECTIONS.has(section)) return roles.includes('SUPER_ADMIN');
  return false;
}

export function canMutateAdminSection(token, section = '') {
  const roles = getAdminRoles(token);
  if (roles.length === 0) return false;
  const key = normalizeSection(section);
  if (ADMIN_MUTATE_SECTIONS.has(key)) return roles.includes('ADMIN');
  if (SUPER_ADMIN_MUTATE_SECTIONS.has(key)) return roles.includes('SUPER_ADMIN');
  return false;
}

export function isReadOnlyOversight(token, section = '') {
  return canAccessAdminPath(token, section) && !canMutateAdminSection(token, section);
}
