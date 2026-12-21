# The Hidden Road to Avalon — development workflow

## Source of truth

- The GitHub repository `replybotz/The-Hidden-Road-To-Avalon` and its `main` branch are the canonical development baseline.
- Before changing anything, check the current repository and branch head. Do not build on stale chat attachments or overwrite contributors' changes.
- Make one focused feature or fix per branch; never force-push or directly overwrite `main`. Open a pull request and merge only after validation and owner authorization. Preserve history and rollback options.

## Game commitments

- Preserve the original, permanently free ten-level campaign from Stonehenge to the Isle of Avalon, including both Flat and VR play.
- Keep changes consistent in both `index.html` and `Avalon-VR.html` unless an intentional platform-specific difference is documented. Preserve responsive, keyboard, mobile swipe, fullscreen and WebXR interactions.
- Preserve randomized placement, fair key placement, unlimited pre-movement study time, guardians moving on the player's first move, and three lives unless the owner explicitly directs otherwise.
- Keep the established Celtic-Arthurian identity; prioritize evasion, exploration, atmosphere and gradual difficulty.
- Keep the game code under GNU AGPL-3.0-or-later and preserve the license and credits. Soundtrack and artwork have separate rights; do not relicense assets or introduce third-party content without a rights check.
- No advertisements, compulsory account, pay-to-win, or paywall for the original campaign. Future optional paid content requires an owner decision.

## Every feature or fix

1. Read the current `main`, open a descriptive feature branch, and establish clear scope.
2. Implement and test the smallest useful change. Keep Flat and VR story, progression, behavior and interludes aligned.
3. Run `node tests/guardian-regression.cjs` when touching gameplay or guardian logic. Run `node tests/vr-comfort-regression.cjs` when touching VR movement, tracking, or comfort preferences. Run `node tests/vr-smooth-regression.cjs` when touching smooth VR locomotion or the VR HUD. Verify both builds: syntax, start menu, keyboard/touch controls, settings, HUD, transitions, shops, lives, responsive layout and no new console errors; validate new behavior with targeted tests. Test WebXR on hardware when possible and explicitly distinguish real headset testing from software simulation.
4. Update `roadmap.html` when implementation or priority changes. Do not label a feature as complete until validated. Update `README.md` and `THIRD-PARTY-NOTICES.txt` when instructions or dependencies change. Maintain the clickable community URL and public free-campaign commitment.
5. Check the diff, license notices and file safety; keep secrets, scratch work, and temporary outputs out of the repository. Commit with a descriptive message and open a pull request with changes, tests and limitations.
6. When the owner authorizes the change, merge the validated PR into `main` using a normal merge. Verify the actual merged commit and repository file contents. If a test, review, or branch protection blocks the merge, report it; do not bypass safeguards.
7. Prepare the deployable files from the verified merged revision, with the exact filenames below. Do not deploy directly to production without explicit authorization. Once the owner has validated a dry run and opted in by setting the repository variable `AVALON_DEPLOY_ENABLED=true`, a validated merge to main authorizes the SFTP workflow to publish the six allowlisted files only when their hashes differ. Keep automatic deployment disabled until that opt-in; run tests before accessing credentials and never log or commit secrets. Report the PR, deployment outcome and hardware testing limitations. Offer a changed-file-only archive if deployment is disabled or unsuccessful.

## Deployment

For initial manual deployment or automatic SFTP deployment, use these six allowlisted files in the same static web directory, keeping exact names. For subsequent manual updates, include only changed deployable files. HTTPS is required for immersive VR. The game HTML files remain self-contained and can be downloaded as standalone files.

- `index.html`
- `Avalon-VR.html`
- `roadmap.html`
- `LICENSE`
- `README.md`
- `THIRD-PARTY-NOTICES.txt`

Public game: https://avalon.pendraigon.ai/
Public roadmap: https://avalon.pendraigon.ai/roadmap.html
Community: https://ae.pendraigon.com/
