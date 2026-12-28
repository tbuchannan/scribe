"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DraftSaver } from "./draft-saver";
import { useUnsaved } from "./use-unsaved";
import { useAutosaveScope } from "./autosave-scope";

export function useAutosave<T>(
  initial: T,
  revision: number,
  value: T,
  persist: (value: T, revision: number) => Promise<{ revision: number }>,
) {
  const [saver] = useState(() => new DraftSaver(initial, revision, persist));
  const scope = useAutosaveScope();
  const savers = scope?.savers;
  useEffect(() => {
    savers?.add(saver);
    return () => {
      savers?.delete(saver);
    };
  }, [savers, saver]);
  useEffect(() => {
    saver.setPersist(persist);
  }, [saver, persist]);
  const state = useSyncExternalStore(
    saver.subscribe,
    saver.snapshot,
    saver.snapshot,
  );
  useEffect(() => {
    saver.activate();
    return () => saver.dispose();
  }, [saver]);
  useEffect(() => {
    saver.edit(value);
  }, [saver, value]);
  useUnsaved(state.dirty || state.status === "saving");
  return {
    ...state,
    save: saver.saveNow,
    retry: saver.retry,
    flush: saver.flush,
    current: saver.snapshot,
    reset: (value: T, revision: number) => saver.reset(value, revision),
    advanceRevision: (revision: number) => saver.advanceRevision(revision),
  };
}
