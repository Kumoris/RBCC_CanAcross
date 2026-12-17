# Beyond the Menu

A mobile-first Guangzhou dining guide for demos and user testing. It uses a local demo catalog, bundled assets and a single JSON file for the current personal profile.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The profile API starts automatically. Run `npm test` for matching, profile and dietary card tests. Run `npm run build` followed by `npm run preview` to try the production bundle with the same API. This prototype is for one person at a time. Use fictional data only.

## Guide and Settings

Keep the teammate's `local-canacross/` folder next to this repository, or set `CANACROSS_HTML` to the location of its `frontend/offline.html` before starting or building. The Vite plugin serves that existing single-file guide in offline mode on the same origin. No changes to the teammate's sources and no second frontend server are needed. If the file is missing, the app starts with a blank editable profile. The four original personas still work.

1. Start with **My profile**. Complete any sections in the guide, or leave them blank. Select **进入推荐主页**. The host imports `canacross.settings.v1` when initialization finishes. A refresh during setup retains the draft.
2. Open **Settings** to change the avatar, display name and home country, edit one category or switch the app language. Cancel discards the current editor's draft. Select **Reset preferences** to clear the personal profile and start again.
3. For a quick demo, set Malaysia as the home country and require a halal-certified venue. **Taste of Home** shows Palm & Spice. Add a peanut allergy and the mock candidate count drops from two to one. Clear the allergy to restore the count. Without a home country the list covers all cuisines.
4. Switch between My profile, Amir, Maya, Linh and Alex using the header or Settings. Personal edits do not overwrite the four fixtures. Try Linh for the bánh cuốn comparison in Discover Guangzhou, or Alex to see dishes with peanut conflicts disappear.

The JSON API and integration examples are documented in the [backend guide](backend/README.md). The profile file stays out of Git. A static-only host can retain edits in the browser but needs the API for file storage.

## My Dietary Card

Open [Dietary Card](http://localhost:5173/dietary-card) to show the active profile’s requirements in Chinese and English. Review any untranslated notes before using **Show to Staff**, **Save as Image** or **Copy Text**. In **Taste of Home**, choose **Show Dietary Card** at a restaurant or **Ask About This Dish** in a dish sheet to include local checks and conflicts. See the [Chinese handover guide](docs/dietary-card.md) for templates, privacy and test coverage.

## Data and matching

Both tabs and the restaurant route share one [eligibility session](src/eligibility/EligibilityProvider.tsx). The [matching engine](src/matching/index.ts) checks saved requirements against the catalog for the current date in Guangzhou. Open **To confirm** to review incomplete evidence. Skipping dietary setup or selecting only tastes enables ordinary browsing.

- **Taste of Home** applies home region and its own **Cuisines** selection, then sorts restaurants by menu counts. Multiple cuisines match any selected tag. Switching personas clears the temporary filters.
- **Discover Guangzhou** starts with eligible dishes from all regions. It has a separate cuisine filter. [DiscoverPage](src/discover/DiscoverPage.tsx) accepts an optional filter and ranker. Returned scores or ordered restaurant/dish pairs are checked against the current visible set. Without a ranker the page keeps its existing source and classic-dish order.

In **Taste of Home**, open a restaurant to see its checks and menu. Select a dish for the recorded ingredients and reasons. Both back buttons return to the previous filters and scroll position. A shared path such as [Palm & Spice](http://localhost:5173/restaurants/palm) uses the visitor's own profile. Excluded dishes stay hidden until explicitly selected. Mock venues never offer directions.

The [demo catalog](src/data/mock/index.ts) combines the original fixtures and additional fictional examples. Certifications, kitchen practices, recipes, and photos are illustrative. Do not use these records to make real dietary decisions. To import a real catalog, replace the data source in [src/data/catalog.ts](src/data/catalog.ts) as a whole and keep the mock fixtures for tests.

- [Matching rules and M2 demo](docs/matching-engine.md)
- [Restaurant data contract](docs/restaurant-data-contract.md)
- [Recommendation integration and JSON examples](docs/recommendation-integration.md)
- [Shared eligibility checks, browser replay and merge preflight](docs/shared-eligibility.md)
- [Original engine test report](docs/matching-test-report.md)

Generated images and the prompts used for them are documented in [IMAGE-PROMPTS.md](IMAGE-PROMPTS.md).
