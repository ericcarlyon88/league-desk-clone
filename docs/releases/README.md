# Release notes

One file per release, newest first. Paste a file's text (without the first line) into the GitHub release box when
publishing; the first line is the release title.

| Release | Date | What |
|---|---|---|
| [v0.1.5](v0.1.5.md) | draft | The whole site in the new look, automatic trophies, Records and Stats |
| [v0.1.4](v0.1.4.md) | Nov 30, 2026 | Rollback test, meant to fail (rolled back to v0.1.3) |
| [v0.1.3](v0.1.3.md) | Nov 30, 2026 | Hardware v2 (cards or rings, admin settings) and a deploy fix. **Live on the test server.** |
| [v0.1.2](v0.1.2.md) | Nov 30, 2026 | Rollback test, meant to fail |
| [v0.1.1_rollback_test](v0.1.1_rollback_test.md) | Nov 30, 2026 | Deploy scripts keep Unix line endings |
| [v0.1.0](v0.1.0.md) | Nov 29, 2026 | The backbone: verified import, admin, jobs, server kit |

## For every new release

1. Before publishing, copy [TEMPLATE.md](TEMPLATE.md) to `vX.Y.Z.md` (higher than every tag so far, plain
   `vX.Y.Z` only: the server ignores other tags), fill it in from `git log <last tag>..main`, and add a row above.
2. Commit it on a branch and merge it, then publish the GitHub release with the same text.
3. After the deploy, change "Draft" to the published date and note anything that happened on the server.
