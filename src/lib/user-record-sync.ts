"use client";

import { useEffect, useRef, useState } from "react";

interface SyncMeta {
  updatedAt: string;
}

export interface UserRecordResponse<T> {
  data: T | null;
  updatedAt: string | null;
}

function getMetaKey(storageKey: string) {
  return `${storageKey}-sync-meta`;
}

export function readSyncMeta(storageKey: string): SyncMeta | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(getMetaKey(storageKey));
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    if (typeof parsed.updatedAt !== "string") return null;
    return { updatedAt: parsed.updatedAt };
  } catch {
    return null;
  }
}

export function writeSyncMeta(storageKey: string, updatedAt: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    getMetaKey(storageKey),
    JSON.stringify({ updatedAt } satisfies SyncMeta),
  );
}

export async function fetchUserRecord<T>(
  apiPath: string,
): Promise<UserRecordResponse<T> | null> {
  try {
    const response = await fetch(apiPath);
    if (response.status === 204) return null;

    if (!response.ok) return null;

    const payload = (await response.json()) as Partial<UserRecordResponse<T>>;
    return {
      data: (payload.data ?? null) as T | null,
      updatedAt:
        typeof payload.updatedAt === "string" ? payload.updatedAt : null,
    };
  } catch {
    return null;
  }
}

export async function saveUserRecord<T>(
  apiPath: string,
  data: T,
): Promise<string | null> {
  try {
    const response = await fetch(apiPath, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    });

    if (response.status === 204) return null;
    if (!response.ok) return null;

    const payload = (await response.json()) as { updatedAt?: string };
    return typeof payload.updatedAt === "string" ? payload.updatedAt : null;
  } catch {
    return null;
  }
}

export function resolveSyncedStore<T>({
  local,
  remote,
  meta,
  isEmpty,
}: {
  local: T;
  remote: UserRecordResponse<T> | null;
  meta: SyncMeta | null;
  isEmpty: (store: T) => boolean;
}): { store: T; shouldUpload: boolean } {
  if (!remote) {
    return { store: local, shouldUpload: !isEmpty(local) };
  }

  const remoteStore = remote.data;
  const remoteUpdatedAt = remote.updatedAt;
  const localUpdatedAt = meta?.updatedAt ?? null;

  if (!remoteStore || isEmpty(remoteStore)) {
    return { store: local, shouldUpload: !isEmpty(local) };
  }

  if (isEmpty(local)) {
    return { store: remoteStore, shouldUpload: false };
  }

  if (!remoteUpdatedAt) {
    return { store: local, shouldUpload: true };
  }

  if (!localUpdatedAt) {
    return { store: remoteStore, shouldUpload: false };
  }

  const remoteTime = Date.parse(remoteUpdatedAt);
  const localTime = Date.parse(localUpdatedAt);

  if (Number.isFinite(remoteTime) && Number.isFinite(localTime)) {
    if (remoteTime >= localTime) {
      return { store: remoteStore, shouldUpload: false };
    }
  }

  return { store: local, shouldUpload: true };
}

interface UseUserRecordSyncOptions<T> {
  storageKey: string;
  apiPath: string;
  defaultStore: T;
  parse: (raw: string | null) => T;
  isEmpty: (store: T) => boolean;
  debounceMs?: number;
}

export function useUserRecordSync<T>({
  storageKey,
  apiPath,
  defaultStore,
  parse,
  isEmpty,
  debounceMs = 800,
}: UseUserRecordSyncOptions<T>) {
  const [store, setStore] = useState<T>(defaultStore);
  const [hasLoaded, setHasLoaded] = useState(false);
  const skipNextPersist = useRef(false);

  useEffect(() => {
    const localStore = parse(window.localStorage.getItem(storageKey));
    const meta = readSyncMeta(storageKey);

    setStore(localStore);
    setHasLoaded(true);

    let alive = true;

    void (async () => {
      const remote = await fetchUserRecord<T>(apiPath);
      if (!alive) return;

      const remoteStore =
        remote?.data !== null && remote?.data !== undefined
          ? parse(JSON.stringify(remote.data))
          : null;
      const normalizedRemote: UserRecordResponse<T> | null =
        remoteStore === null || !remote
          ? null
          : {
              data: remoteStore,
              updatedAt: remote.updatedAt,
            };

      const { store: mergedStore, shouldUpload } = resolveSyncedStore({
        local: localStore,
        remote: normalizedRemote,
        meta,
        isEmpty,
      });

      if (JSON.stringify(mergedStore) !== JSON.stringify(localStore)) {
        skipNextPersist.current = true;
        setStore(mergedStore);
        window.localStorage.setItem(storageKey, JSON.stringify(mergedStore));
      }

      if (shouldUpload) {
        const updatedAt = await saveUserRecord(apiPath, mergedStore);
        if (updatedAt) writeSyncMeta(storageKey, updatedAt);
        return;
      }

      if (remote?.updatedAt) {
        writeSyncMeta(storageKey, remote.updatedAt);
      }
    })();

    return () => {
      alive = false;
    };
  }, [apiPath, isEmpty, parse, storageKey]);

  useEffect(() => {
    if (!hasLoaded) return;

    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }

    window.localStorage.setItem(storageKey, JSON.stringify(store));
    writeSyncMeta(storageKey, new Date().toISOString());

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void saveUserRecord(apiPath, store).then((updatedAt) => {
        if (updatedAt) writeSyncMeta(storageKey, updatedAt);
      });
    }, debounceMs);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [apiPath, debounceMs, hasLoaded, storageKey, store]);

  return { store, setStore, hasLoaded };
}
