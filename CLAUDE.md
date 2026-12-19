# cafe-social

## Committing — overrides the global rule

Commit and push straight to `main`. **Do not open pull requests in this repo.**

This replaces the Committing section of the global `~/.claude/CLAUDE.md`, which
mandates a branch and a PR and says "Always finish on an open PR. No exception."
That rule does not apply here. This is a solo repo with no reviewer waiting, so a
PR is a round trip to nobody.

Everything else in the global file still stands — in particular, Codex implements
and Claude reviews, and the review happens *before* the push, not after. Pushing
to `main` removes the PR, not the review: read the diff, run the gate, say what
you would change.

Still off limits: force-pushing `main`, and rewriting history that is already
pushed.

## Ship when you push

Do not leave finished work only on GitHub. After pushing `main`, **ship it**:

- App JS/assets that match the live `runtimeVersion` → `eas update` on the
  production channel (Cafe Social from `app/`, MeetPitch from the freesport
  repo).
- API, Caddy, or schema → deploy the VPS containers so production runs the
  same commit.
- Native/config that OTA cannot carry → EAS build (and submit if a store
  binary is required).

Ask before shipping only when the change is docs-only or you were told not to
release. Default is: **push `main` and ship.**
