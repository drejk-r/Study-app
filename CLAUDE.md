# Comparative Politics Study app

Study app for a comparative politics course (Lectures 2–11). It's plain HTML/CSS/JS, with no framework and no build step needed to run it. Open `index.html` in a browser.

## Files
- `index.html`: markup for the five screens (Today `#s-home`, Cards `#s-log`, Tests, Notes, Stats), the glass dock/sidebar (`aside.chrome`), the full-screen cover (`#cover`) and the sheet (`#ov`/`#modal`). `ui.js` loads before `app.js`.
- `styles.css`: the 2.0 iOS-style look: colour tokens via `light-dark()` (forced with `data-theme`), liquid glass, spring easings, phone layout with a floating tab bar, sidebar + two panes from 900px, print styles at the end. Blue = accent, green = right, red = wrong/missed, gold = “Remember it”.
- `ui.js`: global `UI`: springs, sheets, cover, push/pop pages, swipe and drag gestures, browser Back, the lens on the tab bar, real glass refraction (`UI.bend`, Chromium only; others get frosted glass), icons, lecture emblems (`PAL`/`ART`, by `week % 12`), the parliament chart, rings, confetti. It knows nothing about study data.
- `app.js`: all study logic and the views. It's wrapped in `{ }` and reads globals from the data files and `UI`. Views: `drawH` Today, `draw`/`drawDetail` Cards, `openDeck` flashcards, `drawM` quiz, `drawT`/`openRun` tests, `drawN` Notes, `drawS` Stats, `drawP` profiles, `drawSub` subjects.
- `icons/`, `manifest.webmanifest`: Home Screen icon
- Keeping it smooth: hidden tabs keep their layout (`content-visibility:hidden`), views set HTML through `put()`/`page()` in `app.js` (they skip it when nothing changed; if code changes such a part by hand, reset its `_h`), and the other tabs are prepared while idle. The first screen enters through `UI.boot()`, once fonts, glass and scripts are done, and data from sync waits until an entrance is over. Per-frame code may only touch `transform`/`opacity` of its own layer, never a style on `<html>` or a CSS variable other elements inherit. No `backdrop-filter` on things that repeat inside a scroller.
- `data/log.js`: `WEEKS`, `LOG` (concepts), `QZ` (3 quiz questions per concept)
- `data/tests.js`: `TESTS` (practice tests)
- `SUBJECTS.md`: how extra subjects work (a JSON file uploaded in the app, made by Claude from the course materials with `SUBJECT_PROMPT` in `app.js`)
- `build.py`: inlines everything into `dist/study-app.html` (one file, for sharing/hosting as a single page)

## Data formats
- `LOG` row: `[week, concept title, "miss"|"asked", what went wrong (not displayed), definition HTML, example HTML, hook HTML, "YYYY-MM-DD" added]`
- `QZ["<exact concept title>"]`: 3 × `[question, [correct, wrong, wrong, wrong]]`. The correct option is always first, and the app shuffles them. **Every new LOG entry needs 3 QZ questions.**
- `TESTS` entry: `{id, title, sub, type:"mc"|"tf", Q}`
  - mc: `[week, question, [correct, wrong, wrong, wrong], explanation]`
  - tf: `[week, lead-in, [[statement, 1|0 isTrue, correction if false], ×5]]` (1–3 false per question)
- Question refs are `"<testId>:<index>"`. **Never reorder or delete existing questions or rename test ids.** Saved progress points at them. Append new questions at the end.

## Subjects
Comparative Politics is the built-in subject (id `cp`), and its data files stay as they are. Uploaded subjects are stored in `cp-subjects` (`{id: {id, name, json, by, at, del?}}`), and `cp-subject` holds the current one. `useSubject()` swaps that subject's `WEEKS`/`LOG`/`QZ`/`TESTS` in. Progress in an uploaded subject uses `cp-<profileId>~<subjectId>-…` keys (also for "main"); the cloud docs are `subj-<id>`, `progress-<pid>~<sid>` and `a-<pid>~<sid>-<day>-<dev>`. An uploaded subject's concepts show for every profile. To make a subject file here, follow `SUBJECT_PROMPT` and `SUBJECTS.md`.

## Saved data (localStorage, per browser): keep these keys
`cp-mistakes-known` (known concept titles), `cp-missed` (missed question refs), `cp-scores` (test history), `cp-run` (test in progress), `cp-answers` (every answer, for Stats), `cp-tab`, `cp-tsel`, `cp-notes` (Notes filters, not synced), `cp-theme` (auto/light/dark, this device only), `cp-ui` (2 = has opened version 2.0).
Profiles: `cp-profiles`, `cp-profile` (current). `LOG` is the student's own mistakes, so only the profile with `log:1` (the original "main" one by default) sees those concepts; other profiles start with an empty log and fill it only through *Missed* in Cards. That owner profile can't be deleted. Any profile can set its own password (SHA-256 hash in the profile's `pw` field); the owner profile falls back to `OWNER_PASS` in `app.js` until it sets one. A casual lock, not real security. `cp-unlocked` holds the id of the locked profile this device opened, until it switches away.
Hosting: GitHub Pages serves the source files from `drejk-r/Study-app` at https://drejk-r.github.io/Study-app/ (push to `main` = live; the repo was renamed from Comparative-politics, and the old Pages URL is gone). Central storage: Firebase Firestore collection `cp` (config in `app.js`); its security rules are in `firestore.rules` (paste them in Firebase console → Firestore → Rules whenever a new document name is added); on claude.ai the artifact db is used instead. The "main" profile uses the keys above; other profiles use `cp-<profileId>-…` (e.g. `cp-p1a2b3-missed`). Sync bookkeeping: `cp-dev`, `cp-at`, `cp-reset`, `cp-synced`, `cp-profiles-at`.
On claude.ai, progress also syncs to the artifact's db under `data/users/<id>/`: `profiles`, `progress` / `progress-<pid>`, and answer docs `a-<day>-<dev>` / `a-<pid>-<day>-<dev>`.

## Content rules (from the student)
- Log entries: one flat list (not grouped by week), each concept with a definition + example + "Remember it" hook. Never show which wrong option the student picked.
- Quiz writing: wrong options must match the correct one in length, detail and structure. The correct answer must never be the longest or most qualified. Spread "NOT" questions, and avoid giveaway extremes.
- The exam: 50-pt written test on essential readings + lecture slides, multiple choice + open-ended. Explanations should be short and accurate to the lecture slides.
- Write the content in English, matching the course.

## Workflow
1. Edit the source files and check at `index.html?offline` (never test on the live database; without `?offline` the page writes to it). Check phone and desktop widths, light and dark.
2. Before a push to `main`, raise the `?v=` marks in `index.html`, so browsers don't mix cached old files with new ones.
3. `python3 build.py` → `dist/study-app.html` (a single self-contained file).
