import { useCallback, useEffect, useState } from 'react';
import {
  deleteSetCascade,
  getAllImages,
  getAllSets,
  saveSet,
  saveSetWithImage,
} from '../db/indexedDb';
import type { MemorizationSet, StoredImage } from '../types/anatomy';

interface UseMemorizationSetsResult {
  sets: MemorizationSet[];
  imagesMap: Map<string, StoredImage>;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createSet: (set: MemorizationSet, image: StoredImage) => Promise<void>;
  updateSet: (set: MemorizationSet) => Promise<void>;
  removeSet: (setId: string) => Promise<void>;
}

export function useMemorizationSets(): UseMemorizationSetsResult {
  const [sets, setSets] = useState<MemorizationSet[]>([]);
  const [imagesMap, setImagesMap] = useState<Map<string, StoredImage>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [loadedSets, loadedImages] = await Promise.all([getAllSets(), getAllImages()]);
      const map = new Map<string, StoredImage>();
      for (const img of loadedImages) {
        map.set(img.id, img);
      }
      setSets(loadedSets);
      setImagesMap(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dari penyimpanan lokal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createSet = useCallback(
    async (set: MemorizationSet, image: StoredImage) => {
      await saveSetWithImage(set, image);
      await refresh();
    },
    [refresh],
  );

  const updateSet = useCallback(
    async (set: MemorizationSet) => {
      await saveSet(set);
      await refresh();
    },
    [refresh],
  );

  const removeSet = useCallback(
    async (setId: string) => {
      await deleteSetCascade(setId);
      await refresh();
    },
    [refresh],
  );

  return {
    sets,
    imagesMap,
    loading,
    error,
    refresh,
    createSet,
    updateSet,
    removeSet,
  };
}
