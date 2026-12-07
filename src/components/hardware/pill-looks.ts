/** Looks for the player trophy-shelf pills. The whole site uses one, set on the admin Hardware page. */
export const PILL_LOOKS = [
  { key: "tag", label: "Metal tag", help: "The year or count is stamped on a metal tag at the right end. Eric's pick (Dec 5)." },
  { key: "medallion", label: "Medallion", help: "Dark pill with a struck coin on the left and a count chip." },
  { key: "laurel", label: "Laurel ring", help: "A thin metal ring runs round the pill; the count is a second, smaller coin." },
  { key: "plaque", label: "Plaque", help: "A squarer engraved plate with a square coin and the name in metal-tinted type." },
] as const;
export type PillLook = (typeof PILL_LOOKS)[number]["key"];
export const DEFAULT_PILL_LOOK: PillLook = "tag";
export const isPillLook = (v: unknown): v is PillLook => PILL_LOOKS.some((l) => l.key === v);
/** Medallion and Laurel ring put the year before the name ("2024 MVP"); the others after it. */
export const yearFirst = (look: PillLook) => look === "medallion" || look === "laurel";
