/** Every award rule, keyed by the award id in hardware-design/awards-spec.json. */
import type { Rule } from "./types";
import { SEASON_RULES } from "./season";
import { WEEKLY_RULES } from "./weekly";
import { CAREER_RULES } from "./career";

export const RULES: Record<string, Rule> = { ...SEASON_RULES, ...WEEKLY_RULES, ...CAREER_RULES };
export * from "./types";
