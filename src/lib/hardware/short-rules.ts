/**
 * One plain line per award for the back of a flipped card: short enough to read without scrolling. The full rule
 * stays on the award's own page (awards.description).
 */
import { publicDescription } from "./index";
import { relabelAward } from "./league-names";

export const SHORT_RULES: Record<string, string> = {
  "the-champs-cup": "Won the league final.",
  "runner-up": "Lost the league final.",
  "third-place": "Won the third-place game.",
  "regular-season-crown": "Best regular-season record.",
  "points-title": "Most points in the regular season.",
  "division-title": "Best record in your division.",
  "consolation-cup": "Won the consolation bracket.",
  "perfect-season": "Never lost a regular-season game.",
  "all-play-king": "Best record if you'd played everyone every week.",
  "the-horseshoe": "Won the most games more than your scores deserved.",
  "hard-luck-medal": "Won the fewest games your scores deserved.",
  "sharpest-manager": "Started the best possible lineup most often.",
  "draft-day-king": "Your draft picks scored the most for you.",
  "waiver-hawk": "Your waiver pickups scored the most for you.",
  "most-improved": "Biggest jump in wins from last season (3+).",
  lazarus: "Started 0-3 or worse and still made the playoffs.",
  "season-high": "Highest single-week score of the season.",
  "biggest-beatdown": "Biggest winning margin of the season.",
  "wire-to-wire": "Alone in first place every week of the season.",
  cinderella: "Won the title as the lowest playoff seed.",
  "iron-wall": "Fewest points allowed in the regular season.",
  "mr-consistent": "Smallest gap between your best and worst week.",
  "trade-baron": "Made the most trades in the season.",
  gameball: "Top score of the week.",
  "photo-finish": "Won by less than 1 point.",
  "big-number": "Scored a huge week, above the league's high line.",
  "giant-killer": "Beat the 1st-place team with a losing record.",
  "monster-game": "A starter of yours put up a monster week.",
  "perfect-lineup": "Started the best possible lineup.",
  shootout: "Won the week's highest-scoring game.",
  underdog: "Won when your lineup was projected to lose.",
  "ugly-win": "Won with one of the week's lowest scores.",
  "hot-streak": "Won five games in a row.",
  "career-wins": "Career regular-season wins.",
  "career-points": "Career regular-season points.",
  "playoff-regular": "Seasons you made the playoffs.",
  dynasty: "Three titles in any five seasons.",
  landlord: "Ten career wins over the same owner.",
  original: "Here since the league's first season, and still here.",
  "iron-man": "Ten or more seasons in a row.",
  "gameball-collector": "Career weeks with the top score.",
  "the-sacko": "Finished last.",
  "wooden-spoon": "Lowest score of the week.",
  heartbreaker: "Lost with the week's second-highest score.",
  "bench-blunder": "Lost a game your bench would have won.",
  "empty-seat": "Left a starting slot empty.",
  "top-seed-flop": "The #1 seed lost its first playoff game.",
  "the-collapse": "Started 5-0 and missed the playoffs.",
  "cold-streak": "Lost five games in a row.",
  "bad-beat": "Lost by less than 1 point.",
  "body-bag": "Lost the season's most lopsided game.",
  "paper-tiger": "Most points, but missed the playoffs.",
  "champ-hangover": "Won the title, then missed the next playoffs.",
  "back-to-back": "Won the title two seasons in a row.",
  "waiver-steal": "A pickup scored 25+ in their first start for you.",
  benchwarmer: "A bench player outscored your best starter.",
  "tinker-stinker": "Benched a player who would have won you the game.",
  "goose-egg": "Started a player who scored zero.",
  "champion-banner": "A banner for every league title.",
  "division-banner-east": "A banner for every East division title.",
  "division-banner-west": "A banner for every West division title.",
  "founder-banner": "A banner for every member here since day one.",
};

/** The card-back line for an award: the hand-written one, else the first plain sentence of its rule. */
export function shortRule(award: { id: string; description: string }): string {
  if (SHORT_RULES[award.id]) return relabelAward(SHORT_RULES[award.id]!);
  const first = publicDescription(award.description).split(/(?<=[.!?])\s/)[0] ?? "";
  const plain = first.replace(/\s*\([^)]*\)/g, "");
  return plain.length > 70 ? `${plain.slice(0, 67).replace(/\s+\S*$/, "")}…` : plain;
}
