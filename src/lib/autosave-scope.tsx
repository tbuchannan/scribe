"use client";
import { createContext, useContext, useState } from "react";

type Flushable = { flush: () => Promise<boolean> };
type Scope = {
  savers: Set<Flushable>;
  locked: boolean;
  setLocked: (value: boolean) => void;
};
const AutosaveContext = createContext<Scope | null>(null);
export function AutosaveScope({ children }: { children: React.ReactNode }) {
  const [savers] = useState(() => new Set<Flushable>());
  const [locked, setLocked] = useState(false);
  return (
    <AutosaveContext.Provider value={{ savers, locked, setLocked }}>
      {children}
    </AutosaveContext.Provider>
  );
}
export function useAutosaveScope() {
  return useContext(AutosaveContext);
}
