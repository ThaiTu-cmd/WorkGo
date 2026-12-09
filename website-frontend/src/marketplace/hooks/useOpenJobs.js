import { useEffect, useState } from 'react';
import { catalogApi } from '../api/catalogApi.js';
import { jobApi } from '../api/jobApi.js';
import { pageItems } from '../api/adapters.js';
import { buildCategoryLookup } from '../utils/categoryTree.js';

const PAGE_SIZE = 100;
const SHARE_MS = 30_000;
let shared = null; // { promise, at }

const toAmount = (v, fallback = 0) => {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Fetches every open job page-by-page (deduplicated by `jobId`) and enriches
 * each item with root/child category placement fields from `buildCategoryLookup`.
 */
export async function fetchOpenJobs() {
  const [rootsRes, firstJobsRes] = await Promise.all([
    catalogApi.getRootCategories(),
    jobApi.searchJobs({ page: 0, size: PAGE_SIZE, sort: 'createdAt,desc' }),
  ]);

  const roots = pageItems(rootsRes);
  const { byId: categoryById } = buildCategoryLookup(roots);

  const byId = new Map();
  for (let page = 0; ; page++) {
    const res = page === 0
      ? firstJobsRes
      : await jobApi.searchJobs({ page, size: PAGE_SIZE, sort: 'createdAt,desc' });
    pageItems(res).forEach((job) => {
      if (job?.jobId) byId.set(job.jobId, job);
    });
    const totalPages = res?.result?.totalPages;
    if (totalPages === undefined || page + 1 >= totalPages) break;
  }

  return [...byId.values()].map((job) => {
    const category = job.categoryId ? categoryById[job.categoryId] ?? null : null;
    const budgetMin = toAmount(job.budgetMin, 0);
    const budgetMax = toAmount(job.budgetMax, budgetMin);
    return {
      ...job,
      budgetMin,
      budgetMax,
      applicationCount: toAmount(job.applicationCount, 0),
      categoryId: job.categoryId ?? null,
      categorySlug: category?.slug ?? null,
      categoryName: category?.displayName ?? category?.name ?? '',
      rootCategoryId: category?.rootCategoryId ?? category?.parent ?? job.categoryId ?? null,
      rootCategorySlug: category?.rootCategorySlug ?? category?.slug ?? null,
    };
  });
}

function loadShared(force = false) {
  if (shared && Date.now() - shared.at < (force ? 1000 : SHARE_MS)) return shared.promise;
  const promise = fetchOpenJobs();
  shared = { promise, at: Date.now() };
  promise.catch(() => {
    if (shared?.promise === promise) shared = null;
  });
  return promise;
}

/**
 * Clears the shared open-jobs cache and notifies active `useOpenJobs` listeners
 * to refresh immediately.
 */
export function invalidateJobListCache() {
  shared = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('workgo-jobs-changed'));
  }
}

/**
 * Shared hook for open jobs across catalog search and job views.
 * status: 'loading' | 'ready' | 'needs-login' | 'error'
 */
export function useOpenJobs() {
  const [state, setState] = useState({ status: 'loading', jobs: [] });

  useEffect(() => {
    let cancelled = false;

    const load = async (force = false) => {
      setState((s) => ({ ...s, status: 'loading' }));
      try {
        const jobs = await loadShared(force);
        if (!cancelled) setState({ status: 'ready', jobs });
      } catch (err) {
        if (!cancelled) {
          setState({
            status: err?.status === 401 ? 'needs-login' : 'error',
            jobs: [],
          });
        }
      }
    };

    const onAuthChanged = () => load(true);
    const onJobsChanged = () => load(true);

    load();
    window.addEventListener('workgo-auth-changed', onAuthChanged);
    window.addEventListener('workgo-jobs-changed', onJobsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('workgo-auth-changed', onAuthChanged);
      window.removeEventListener('workgo-jobs-changed', onJobsChanged);
    };
  }, []);

  return state;
}

export default useOpenJobs;
