/** Every award rule, keyed by the award id in hardware-design/awards-spec.json. */
import type { Rule } from "./types";
import { SEASON_RULES } from "./season";
import { WEEKLY_RULES } from "./weekly";
import { CAREER_RULES } from "./career";
import { HONOUR_RULES } from "./honours";

export const RULES: Record<string, Rule> = { ...SEASON_RULES, ...WEEKLY_RULES, ...CAREER_RULES, ...HONOUR_RULES };
export * from "./types";
