"use client";
/** The league's founding season and how many seasons it has run, for the Founder award's art (one star a season). */
import { createContext, useContext, type ReactNode } from "react";

export type FounderInfo = { since: number; seasons: number; /** The league's name, lettered on champion banners. */ league?: string };

const FounderContext = createContext<FounderInfo | null>(null);

export function FounderProvider({ value, children }: { value: FounderInfo; children: ReactNode }) {
  return <FounderContext.Provider value={value}>{children}</FounderContext.Provider>;
}

export const useFounder = () => useContext(FounderContext);
