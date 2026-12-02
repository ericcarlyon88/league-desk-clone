import { describe, expect, it } from "vitest";
import { trimDraft } from "./write";
import { factCheck } from "./factcheck";

const facts = { season: 2024, champion: { team: "Xtra Lrg.Scooter", owner: "Scott Whitcomb" }, final: { championPoints: "160.00", opponentPoints: "145.25" } };

describe("article fixer: trim", () => {
  const body = "Xtra Lrg.Scooter won it 160.00 to 145.25. Scott Whitcomb's team was the best of 2024.\n\nWhat a run it was. Hopefully they can keep this going in 2025.";

  it("drops only the sentence about another season, and the result passes", () => {
    const draft = { title: "2024 in Review", dek: "Xtra Lrg.Scooter takes the title", body };
    const c = factCheck(`${draft.title}\n${draft.dek}\n${draft.body}`, facts, ["Xtra Lrg.Scooter", "Scott Whitcomb"]);
    expect(c.badNumbers).toEqual(["2025"]);
    const t = trimDraft(draft, c.badNumbers, c.badNames)!;
    expect(t.body).not.toMatch(/2025/);
    expect(t.body).toMatch(/What a run it was\./);
    expect(factCheck(`${t.title}\n${t.dek}\n${t.body}`, facts, ["Xtra Lrg.Scooter"]).passed).toBe(true);
  });

  it("won't trim the title or gut the article", () => {
    expect(trimDraft({ title: "Looking ahead to 2025", dek: "", body }, ["2025"], [])).toBeNull();
    expect(trimDraft({ title: "x", dek: "", body: "In 2025 they rise. In 2025 they fall." }, ["2025"], [])).toBeNull();
  });
});
