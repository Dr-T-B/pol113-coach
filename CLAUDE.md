# POL113 Coach: rules for anyone working on this code

1. `content/` is the approved teaching pack, version 1.0. Never edit it. A correction that the client has approved goes in `tools/corrections.json`. Never write facts, questions or study advice in the code.
2. The app gets its study data only from `server/pack.json`, which `tools/build-pack.mjs` makes. Never import `content/` anywhere else.
3. Nothing hidden may reach her device: sealed questions, test essays, tutor notes, marker notes, card anchors, or anything with `hold_back`. `npm run build` checks this and fails if it finds any.
4. The study data is never in the public files. `/api/content` gives it only to a signed-in member.
5. The books must never enter this repository.
6. No print, export or share feature. No predicted grade. No analytics. No sign-up page.
7. All rules about dates and what opens when are in `src/lib/rules.ts`. Change the tests with them.
8. From Saturday 2 January 2027, fix faults only. Put nothing new live on 5, 6 or 7 January.
9. Never put a secret in a `VITE_` variable.

Checks: `npm test`, then `npm run test:e2e` (needs Chrome and Playwright's WebKit), then `npm run build`.
