# Beyond the Menu

A mobile-first Guangzhou dining guide for demos and user testing. It uses a local demo catalog, bundled assets and a single JSON file for the current personal profile.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The profile API starts automatically. Run `npm test` for matching and profile tests. Run `npm run build` followed by `npm run preview` to try the production bundle with the same API. This prototype is for one person at a time. Use fictional data only.

## Guide and Settings

Keep the teammate's `local-canacross/` folder next to this repository, or set `CANACROSS_HTML` to the location of its `frontend/offline.html` before starting or building. The Vite plugin serves that existing single-file guide in offline mode on the same origin. No changes to the teammate's sources and no second frontend server are needed. If the file is missing, the app starts with a blank editable profile. The four original personas still work.

1. Start with **My profile**. Complete any sections in the guide, or leave them blank. Select **进入推荐主页**. The host imports `canacross.settings.v1` when initialization finishes. A refresh during setup retains the draft.
2. Open **Settings** to change the avatar, display name and home country, edit one category or switch the Settings language. Cancel discards the current editor's draft. Select **Reset preferences** to clear the personal profile and start again.
3. For a quick demo, set Malaysia as the home country and require a halal-certified venue. **Taste of Home** shows Palm & Spice. Add a peanut allergy and the mock candidate count drops from two to one. Clear the allergy to restore the count. Without a home country the list covers all cuisines.
4. Switch between My profile, Amir, Maya, Linh and Alex using the header or Settings. Personal edits do not overwrite the four fixtures. Try Linh for the bánh cuốn comparison in Discover Guangzhou, or Alex to see dishes with peanut conflicts disappear.

The JSON API and integration examples are documented in the [backend guide](backend/README.md). The profile file stays out of Git. A static-only host can retain edits in the browser but needs the API for file storage.

## Data and matching

Edit `src/data/` to replace the fixtures. The restaurant names, certifications, ingredient lists and confidence labels are demo data. The edamame chicken fixture follows the supplied ingredient list. Photos illustrate the dishes. Do not use these records to make real dietary decisions.

`src/lib/matching.ts` checks compound ingredients recursively. Possible ingredients are modeled as AI-inferred possibilities in `mayContain` and produce reasons with source `may_contain`. Only listed ingredients determine the confidence badge. The guide excludes both kinds of conflict from Discover Guangzhou and ranks by confidence, then local classic status. Texture preferences do not change the ranking.

Generated images and the prompts used for them are documented in [IMAGE-PROMPTS.md](IMAGE-PROMPTS.md).
