# The Hidden Road to Avalon

An original Celtic-Arthurian first-person maze adventure by Wolf Bishop. Explore ten passages, avoid mythical guardians, recover ancient relics and claim Excalibur at Avalon.

## Installation

Extract the release ZIP and upload its six files into the same web directory. Keep the filenames exactly as they are.

- `index.html` — main game page, with Play Flat and supported Play VR options.
- `Avalon-VR.html` — VR-branded entry page with the same game content.
- `roadmap.html` — public development roadmap, linked from both game menus. Edit this file when priorities or status change.
- `LICENSE` — complete GNU Affero General Public License, version 3.
- `THIRD-PARTY-NOTICES.txt` — component licenses and credits.
- `README.md` — this guide.

No build, database, runtime package manager or separate media upload is needed. The HTML files contain the game's JavaScript, CSS, artwork, sound track and Babylon.js runtime. Host the files as ordinary static files (HTML as `text/html`). Serve over HTTPS to use immersive VR. A compatible WebXR headset and browser are required for VR. The flat edition can also be opened locally.

Open the main site URL for the flat edition, append `Avalon-VR.html` for the VR edition, and append `roadmap.html` for the public roadmap. All links work relative to the installation directory, regardless of domain.

Back up your existing files before deployment. On subsequent manual updates upload only modified files. If your hosting caches the HTML, clear the site's cache after replacing them.

## Automated SFTP deployment (maintainers)

The repository includes the **Deploy Avalon via SFTP** GitHub Actions workflow. It checks every regression suite first, compares remote file hashes, and stages and verifies only changed deployable files before an atomic replacement of each file. It never syncs the entire repository or deletes unrelated server files. It requires an existing Avalon installation and an SFTP server that supports POSIX overwrite-rename. A deployment is atomic per file, not across the entire site; rerunning after a partial failure converges to the verified main revision.

One-time configuration: under repository **Settings → Secrets and variables → Actions**, add repository secrets as follows:

| Secret | Value |
|---|---|
| `AVALON_SFTP_HOST` | SFTP hostname (not a URL) |
| `AVALON_SFTP_USERNAME` | Dedicated, least-privilege SFTP account username |
| `AVALON_SFTP_PASSWORD` | SFTP account password |
| `AVALON_SFTP_REMOTE_DIR` | Exact absolute existing Avalon document root |
| `AVALON_SFTP_HOST_KEY_SHA256` | Trusted server SSH host-key SHA256 fingerprint, including the SHA256: prefix |
| `AVALON_SFTP_PORT` | Optional; defaults to 22 |
| `AVALON_SFTP_HOST_KEY_TYPE` | Optional trusted host-key algorithm if the selected key differs (e.g. ssh-ed25519) |

Confirm the fingerprint using your hosting provider or a previously verified SSH/SFTP connection, never an unverified first connection. The deployer verifies the server key **before sending the password**. Use a dedicated account restricted to the Avalon directory if possible; repository maintainers able to modify workflows should be trusted. Never commit credentials.

Leave the repository variable `AVALON_DEPLOY_ENABLED` unset or false. Open **Actions → Deploy Avalon via SFTP → Run workflow**, choose main, and keep the dry-run checkbox checked. Inspect the successful comparison, then run the workflow again with dry-run unchecked to authorize the first upload. Once the live site has been verified and automatic deployment is desired, set `AVALON_DEPLOY_ENABLED` to `true` under repository Actions variables. Subsequent main merges deploy automatically after passing the regression tests. Disable the variable or revoke the SFTP account if automatic deployment should stop.

GitHub-hosted runners must be able to reach the SFTP server. No production transfer is performed when automatic deployment is disabled and no manual upload run is authorized.

## Controls

Desktop: W/S or up/down to move, A/D or left/right to turn. M opens the map and Q opens spells. Use Pause to access the journal and settings. Mobile: swipe or use the on-screen movement buttons.

Quest: use Play VR with a compatible headset. Left stick steps along the nearest corridor direction you face; right stick turns. X opens the map, Y opens the spell inventory, A (or right trigger) chooses/continues, B pauses or returns. In the Druid's shop, use the left stick to select, then A to purchase or continue. Settings → VR offers Comfortable (default snap movement and 30° turns), Balanced (gentler smooth movement and turning), Unrestricted (original smooth pace) or custom settings. Adjust movement pace, smooth turn speed, snap angle, peripheral vignette and VR graphics. The smooth movement pace scales the entire simulation, including guardians and spells, so slowing down does not give the guardians an advantage. Holding a movement stick now carries continuous movement across successive straight corridor cells, with gradual acceleration and braking at a stop. Compact VR HUD textures refresh only when visible content changes. Settings also work inside VR: use the left stick to scroll through the options, A or right stick to change, and B to return. Original saved snap/smooth choices are retained on migration with gentler speeds. Stop playing if you feel unwell; resume only after symptoms have resolved. Comfort settings cannot guarantee a symptom-free experience.

Study the maze before moving. Guardians awaken on the first step. Find the key, reach the gate and recover the relic. You start with three lives and can carry up to three spells.

Guardians use distinct patterns: Cŵn Annwn follows fading footprints, Cath Palug stalks and commits to a pounce, the Red Dragon rotates between gold caches and defends its territory, the Afanc ambushes from pools in a locked direction, and Twrch Trwyth charges along straight corridors. Watch the clear warnings in both Flat and VR and the gold warning rings on the map. Break sight, change corridors, and exploit recovery periods without touching the guardians. Early levels have slower patrols and a single telegraphed special attack at a time.

The arrival, artifact reveal and merchant artwork are shared by flat and immersive VR. Instructions adapt to keyboard/touch or headset controllers.

## Licensing and source

Copyright 2026 Wolf Bishop. The original game code is offered under GNU AGPL-3.0-or-later (see `LICENSE`). The game code, including its HTML/CSS/JavaScript, is delivered in editable form in the two HTML pages; they also provide source download links. Preserve copyright and license notices when redistributing. Babylon.js is a separately licensed, bundled dependency under Apache-2.0; see `THIRD-PARTY-NOTICES.txt` for its notice and upstream source.

The soundtrack, “Ode To Taranis” by Wolf Bishop, and the original artwork are included as game assets with separate rights. The game-code license does not separately grant rights to reuse them. The rights holder should confirm the terms for redistribution of the assets before distributing modified versions.

## Testing

Run `node tests/guardian-regression.cjs` from the repository to check both game cores, creature-specific actions, committed attack directions, spell interruption, spawn spacing, randomized placement, and reachable objective routes across 20 deterministic layouts per level in each edition. No packages are required. These are simulated gameplay checks rather than human or headset playtests.

Run `node tests/vr-comfort-regression.cjs` to verify comfort preferences, movement ramps, time scaling, turning and locomotion rig math in both builds. The deployment logic has isolated tests: `python3 -m unittest discover -s tests -p 'test_deploy_sftp.py'`.

Browser gameplay and transition checks do not substitute for testing on a physical Quest headset. Immersive VR remains experimental.
