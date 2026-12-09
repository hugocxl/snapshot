# Snapshot

### Your screen. One gesture. Ready to paste.

_Formerly Quickshot._

**A small, native screenshot utility for Mac.** Press both Command keys to capture the screen under your pointer as a full-resolution PNG and put its file path on your clipboard, ready to paste into your terminal, coding agent, or any tool that accepts images.

[Visit the website](https://snapshot.hugocxl.com/) · [Read the docs](https://snapshot.hugocxl.com/docs.html) · [Download for macOS](https://github.com/hugocxl/snapshot/releases)

[![Three steps: press both Command keys, capture the screen, paste the path](.github/preview.png)](https://snapshot.hugocxl.com/)

## Highlights

- **One gesture.** Left and right Command together from any app, Space, or full-screen window — without taking focus.
- **Every display.** Captures the display under your pointer at native resolution, with a quick floating preview.
- **Private & local.** Save to Desktop or auto-expiring 24-hour temporary storage; no account and no uploads.
- **Quietly native.** Swift and AppKit for macOS 14+ (Apple silicon & Intel), respecting Reduce Motion and mute.

## Development

Requires macOS 14+ and Xcode 27.

```sh
scripts/build.sh                  # Debug build into checkout-isolated DerivedData
scripts/run.sh                    # build and launch this checkout's dev app
scripts/stop.sh                   # quit this checkout's dev app
scripts/validate.sh               # build (warnings as errors), tests, app bundle
```

Website (self-contained in `website/`):

```sh
cd website && npm ci && npm run build:site && npm run check:site
```

Linked Git worktrees automatically get an isolated bundle ID (`com.hugocxl.snapshot-dev.<hash>`) and DerivedData so parallel worktrees never collide.

## Releases

Commits follow `<Added|Changed|Removed|Improved|Fixed>: <One user-facing sentence.>` — `.githooks/` automatically updates `CHANGELOG.md` and creates the matching `vX.Y.Z` tag. Pushing to `main` validates, signs, notarizes, and publishes a universal ZIP and `.sha256` checksum to GitHub Releases.

Signing and notarization credentials are shared by every macOS app and synced from one keychain entry with [`hugocxl/workflows`' `scripts/sync-apple-secrets.sh`](https://github.com/hugocxl/workflows/blob/main/scripts/sync-apple-secrets.sh). Local release builds notarize with `NOTARY_KEYCHAIN_PROFILE=notary`.

## License

Snapshot's code and original icon are [MIT licensed](LICENSE). Bundled WhiteSur artwork keeps its original [credits and GPLv3 license](Snapshot/IconCredits.txt). Made by [Hugo](https://github.com/hugocxl).
