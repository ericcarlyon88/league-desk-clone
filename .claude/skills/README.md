# Project skills

Third-party skills from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT), copied as-is at commit `c31e1691f9d22911b0819d8bf8e4624fdf190a9f` (2026-12-06). Equivalent to:

    npx skills@latest add mattpocock/skills --skill=improve-codebase-architecture --skill=codebase-design --skill=grilling --skill=domain-modeling
    npx skills@latest add mattpocock/skills --skill=grill-with-docs
    npx skills@latest add mattpocock/skills --skill=handoff

| Skill | What it does |
| --- | --- |
| `improve-codebase-architecture` | Manual only (`/improve-codebase-architecture`). Reads recent `git log`, explores the code with a sub-agent, writes an HTML report of "deepening" refactor candidates to the OS temp dir (loads Tailwind and Mermaid from CDNs) and tries to open it, then grills you on the one you pick. |
| `codebase-design` | Shared vocabulary (module, interface, depth, seam, adapter) and principles for designing deep modules. "Design it twice" spawns 3+ parallel sub-agents. |
| `grill-with-docs` | Manual only (`/grill-with-docs`). Runs `grilling` and `domain-modeling` together, so the interview also writes the glossary and ADRs. |
| `handoff` | Manual only (`/handoff`). Writes a summary of the current conversation to the OS temp dir (not the repo) so a fresh session can pick up the work. |
| `grilling` | Interviews you in numbered rounds of questions, each with a recommended answer, until a plan has no open decisions. |
| `domain-modeling` | Sharpens project terminology and writes `GLOSSARY.md` and `docs/adr/NNNN-*.md` in the repo as terms and decisions settle. |

`agents/openai.yaml` files are for OpenAI Codex and are ignored by Claude Code.
