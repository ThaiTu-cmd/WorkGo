"use client";

import { useEffect, useMemo, useState } from "react";
import { adminApi } from "../../marketplace/api/adminApi.js";
import { getSessionGeneration } from "../../marketplace/api/axiosClient.js";

export type AdminActorSummary = {
  userId: string;
  providerProfileId?: string | null;
  displayName?: string | null;
  userName?: string | null;
  userStatus?: string | null;
  roles?: string[];
  businessName?: string | null;
  providerType?: string | null;
  verificationStatus?: string | null;
  isFinanciallyRestricted?: boolean | null;
};

type LookupFn = (ids: string[]) => Promise<{ result?: AdminActorSummary[] }>;
type LoadOptions = {
  lookup?: LookupFn;
  getGeneration?: () => string;
};

type PendingQueue = {
  generation: string;
  lookup: LookupFn;
  getGeneration: () => string;
  ids: Set<string>;
  promise: Promise<void>;
  resolve: () => void;
  scheduled: boolean;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BATCH_SIZE = 50;

const defaultLookup: LookupFn = (batch) => adminApi.lookupActors(batch);

let cachedGeneration: string | null = null;
const actorCache = new Map<string, AdminActorSummary>();
const missingCache = new Set<string>();
const inflight = new Map<string, Promise<void>>();
const pendingQueues = new Map<LookupFn, PendingQueue>();

function ensureGeneration(generation: string) {
  if (cachedGeneration !== generation) {
    actorCache.clear();
    missingCache.clear();
    inflight.clear();
    pendingQueues.clear();
    cachedGeneration = generation;
  }
}

export function resetActorDirectoryCache() {
  actorCache.clear();
  missingCache.clear();
  inflight.clear();
  pendingQueues.clear();
  cachedGeneration = null;
}

export function chunkActorIds(
  ids: Array<string | null | undefined>,
  maxBatchSize = MAX_BATCH_SIZE,
): string[][] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!UUID_RE.test(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(key);
  }
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += maxBatchSize) {
    chunks.push(unique.slice(i, i + maxBatchSize));
  }
  return chunks;
}

export function formatActorLabel(actor: AdminActorSummary | null | undefined, id?: string | null): string {
  if (actor?.displayName && actor.displayName.trim()) {
    const name = actor.displayName.trim();
    const user = actor.userName?.trim();
    return user && user !== name ? `${name} (@${user})` : name;
  }
  if (actor?.businessName && actor.businessName.trim()) {
    return actor.businessName.trim();
  }
  if (actor?.userName && actor.userName.trim()) {
    return `@${actor.userName.trim()}`;
  }
  return id ? `${id.slice(0, 8)}…` : "—";
}

function readSnapshot(keys: string[]): Record<string, AdminActorSummary> {
  const snapshot: Record<string, AdminActorSummary> = {};
  for (const key of keys) {
    const hit = actorCache.get(key);
    if (hit) snapshot[key] = hit;
  }
  return snapshot;
}

function flushQueue(queue: PendingQueue) {
  if (pendingQueues.get(queue.lookup) === queue) {
    pendingQueues.delete(queue.lookup);
  }

  const currentGen = queue.getGeneration();
  if (cachedGeneration !== queue.generation || currentGen !== queue.generation) {
    ensureGeneration(currentGen);
    queue.resolve();
    return;
  }

  const waitFor = new Set<Promise<void>>();
  const toFetch: string[] = [];

  for (const id of queue.ids) {
    if (actorCache.has(id) || missingCache.has(id)) continue;
    const active = inflight.get(id);
    if (active) {
      waitFor.add(active);
    } else {
      toFetch.push(id);
    }
  }

  for (const batch of chunkActorIds(toFetch, MAX_BATCH_SIZE)) {
    const flight: { promise?: Promise<void> } = {};
    const promise = (async () => {
      try {
        const res = await queue.lookup(batch);
        if (queue.getGeneration() !== queue.generation || cachedGeneration !== queue.generation) return;
        const found = Array.isArray(res?.result) ? res.result : [];
        const matched = new Set<string>();
        for (const summary of found) {
          if (summary?.userId) {
            const uKey = summary.userId.toLowerCase();
            actorCache.set(uKey, summary);
            matched.add(uKey);
          }
          if (summary?.providerProfileId) {
            const pKey = summary.providerProfileId.toLowerCase();
            actorCache.set(pKey, summary);
            matched.add(pKey);
          }
        }
        for (const requestedId of batch) {
          if (!matched.has(requestedId)) missingCache.add(requestedId);
        }
      } catch {
        // Leave failed IDs uncached so a later retry can succeed.
      } finally {
        if (cachedGeneration === queue.generation) {
          for (const requestedId of batch) {
            if (inflight.get(requestedId) === flight.promise) inflight.delete(requestedId);
          }
        }
      }
    })();

    flight.promise = promise;
    for (const requestedId of batch) {
      inflight.set(requestedId, promise);
    }
    waitFor.add(promise);
  }

  if (waitFor.size === 0) {
    queue.resolve();
    return;
  }

  Promise.all(waitFor).finally(() => queue.resolve());
}

export async function loadActors(
  ids: Array<string | null | undefined>,
  options: LoadOptions = {},
): Promise<Record<string, AdminActorSummary>> {
  const lookup = options.lookup ?? defaultLookup;
  const getGeneration = options.getGeneration ?? getSessionGeneration;
  const generation = getGeneration();
  ensureGeneration(generation);

  const normalized = chunkActorIds(ids, MAX_BATCH_SIZE).flat();
  if (normalized.length === 0) return {};

  const waitFor = new Set<Promise<void>>();
  const toQueue: string[] = [];

  for (const id of normalized) {
    if (actorCache.has(id) || missingCache.has(id)) continue;
    const active = inflight.get(id);
    if (active) {
      waitFor.add(active);
    } else {
      toQueue.push(id);
    }
  }

  if (toQueue.length > 0) {
    let queue = pendingQueues.get(lookup);
    if (!queue || queue.generation !== generation) {
      let resolveQueue!: () => void;
      const promise = new Promise<void>((resolve) => {
        resolveQueue = resolve;
      });
      queue = {
        generation,
        lookup,
        getGeneration,
        ids: new Set<string>(),
        promise,
        resolve: resolveQueue,
        scheduled: false,
      };
      pendingQueues.set(lookup, queue);
    }
    for (const id of toQueue) {
      queue.ids.add(id);
    }
    waitFor.add(queue.promise);
    if (!queue.scheduled) {
      queue.scheduled = true;
      const queued = queue;
      queueMicrotask(() => flushQueue(queued));
    }
  }

  if (waitFor.size > 0) {
    await Promise.all(waitFor);
  }

  const latestGeneration = getGeneration();
  if (latestGeneration !== generation) {
    ensureGeneration(latestGeneration);
    return {};
  }

  return readSnapshot(normalized);
}

export function useActorDirectory(ids: Array<string | null | undefined>): Record<string, AdminActorSummary> {
  const key = useMemo(() => {
    const unique = chunkActorIds(ids, MAX_BATCH_SIZE).flat().sort();
    return unique.join(",");
  }, [ids]);

  const generation = getSessionGeneration();
  const [state, setState] = useState<{ generation: string; actors: Record<string, AdminActorSummary> }>(() => {
    ensureGeneration(generation);
    return { generation, actors: key ? readSnapshot(key.split(",")) : {} };
  });

  useEffect(() => {
    let alive = true;
    const activeGen = getSessionGeneration();
    ensureGeneration(activeGen);
    if (!key) return;
    const normalized = key.split(",");

    loadActors(normalized)
      .then((resolved) => {
        if (!alive || getSessionGeneration() !== activeGen) return;
        setState({ generation: activeGen, actors: resolved });
      })
      .catch(() => {
        // Fail silently; UI falls back to short UUID.
      });

    return () => {
      alive = false;
    };
  }, [key, generation]);

  return useMemo(() => {
    if (!key || state.generation !== generation) return {};
    const requested = key.split(",");
    const mapped: Record<string, AdminActorSummary> = {};
    for (const id of requested) {
      const summary = state.actors[id] ?? actorCache.get(id);
      if (summary) mapped[id] = summary;
    }
    // Also expose entries matching any caller-provided casing.
    for (const raw of ids) {
      if (typeof raw !== "string") continue;
      const summary = mapped[raw.trim().toLowerCase()];
      if (summary) mapped[raw] = summary;
    }
    return mapped;
  }, [key, generation, state, ids]);
}
