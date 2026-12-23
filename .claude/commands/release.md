---
description: Commit changes, pull, push, and create a version tag (patch/minor/major)
argument-hint: [patch|minor|major]
allowed-tools: Bash(git:*), Bash(bun run release:version:*), Bash(npm version:*), Read, Edit
---

# Release Workflow

Create a release by committing staged changes, syncing with remote, and tagging a new version.

## Arguments

- No argument: the step follows from the commits since the last version (OPS-002): a breaking change (`type!:` or a `BREAKING CHANGE:` footer) → major, a `feat` → minor, anything else → patch. Below 1.0.0 a breaking change is a minor step
- `patch`, `minor` or `major`: use this step instead (e.g. `major` for 1.0.0)

The argument is: `$ARGUMENTS`

## Workflow Steps

Execute these steps in order. **Stop immediately if any step fails.**

### Step 1: Check for Changes

Run `git status` to see what will be committed. If there are no changes and no commits since the last version tag, inform the user and stop.

Then run the full gate, `bun run gate`. If it fails, report the cause and stop: no release on a red gate.

### Step 2: Determine and Update Version

1. Get the next version and why (pass the argument through, if any):
```bash
bun run release:version $ARGUMENTS
```
It prints e.g. `0.6.0 minor: breaking 0, features 1, other 2 (3 commits since 0.5.21)`. Show that line to the user. It exits 1 when there is nothing to release: stop then.

2. Add a section for the new version at the top of `docs/CHANGELOG.md` (`## YYYY-MM-DD (release X.Y.Z)`, then `### Added` / `### Fixed` / `### Security` …), one line per user-visible change since the last version, with its backlog ID. This keeps it traceable which changes are in which version

3. Update `package.json` version field to match the new version:
```bash
npm version X.Y.Z --no-git-tag-version --allow-same-version
```
This updates the version in package.json without creating a git tag (we'll do that later).

### Step 3: Create Commit

If there are changes:
1. Stage `package.json`, `docs/CHANGELOG.md` plus the changed files the user confirms, by path (`git add <paths>`). Never `git add -A`: it is blocked globally and can sweep in another session's work
2. Run `git diff --cached` to see what's being committed
3. Analyze the changes and create a meaningful commit message following conventional commits format
4. Create the commit using:
```bash
git commit -m "$(cat <<'EOF'
type(scope): description

Body if needed
EOF
)"
```

**Do NOT include any co-author lines or AI attribution in the commit message.**

### Step 4: Pull Latest Changes

Run `git fetch` and `git rev-list --count HEAD..@{u}`. If it is 0, there is nothing to pull: go on (this also works with someone else's uncommitted changes in the tree). Otherwise run `git pull --rebase` to rebase on top of the latest remote changes.

**CRITICAL: If there are merge conflicts:**
1. Run `git status` to show the conflicting files
2. Inform the user: "There are merge conflicts that need manual resolution. Please resolve the conflicts, then run `/release` again."
3. **STOP HERE - Do not continue to push or tag**

### Step 5: Push Changes

If pull succeeded without conflicts, run `git push` to push the commit to remote.

If push fails, inform the user of the error and stop.

### Step 6: Create and Push Tag

Use the version calculated in Step 2:

1. Create an annotated tag:
```bash
git tag -a X.Y.Z -m "Release X.Y.Z"
```

2. Push the tag to remote:
```bash
git push origin X.Y.Z
```

### Step 7: Watch CI

Run `gh run watch --exit-status` on the runs for this commit and tag. The release is finished only when CI is green. If it fails, read the logs and report the cause with a proposed fix.

### Step 8: Summary

Report to the user:
- The commit that was created (hash and message)
- The new version tag
- The CI result, with the link to the run

## Error Handling

- **No changes**: "No changes to commit. Nothing to release."
- **Merge conflicts**: Stop and ask user to resolve manually
- **Push rejected**: "Push was rejected. Please pull and resolve any issues manually."
- **Network error**: "Network error occurred. Please check your connection and try again."

## Example Output

```
✓ Updated package.json to 1.3.0
✓ Committed: feat(homepage): add inventory statistics cards
✓ Pulled latest changes (no conflicts)
✓ Pushed to origin/main
✓ Created tag 1.3.0
✓ Pushed tag to remote

Release 1.3.0 complete!
```
