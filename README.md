# Beyond the Menu

A mobile-first Guangzhou dining guide for demos and user testing. It uses a local Guangzhou catalog, bundled dish images and a single JSON file for the current personal profile.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The profile API starts automatically. Run `npm test` for matching, profile and dietary card tests. Run `npm run build` followed by `npm run preview` to try the production bundle with the same API. This prototype is for one person at a time. Use fictional data only.

## Guide and Settings

The [CanAcross questionnaire](src/onboarding/Onboarding.tsx) runs inside this app. The profile adapter can also import initialized answers from an existing `canacross.settings.v1` browser record.

1. Start with **My profile**. Complete any sections or leave them blank. Select **Explore dishes** to save your answers and open the home page.
2. Open **Settings** to change the avatar, display name and home country, edit one category or switch the app language. **Edit dining questionnaire** reopens the full guide with your saved answers. Cancel discards the draft. **Reset preferences** clears the personal profile.
3. Switch between My profile, Amir, Maya, Linh and Alex using the header or Settings. The four demo profiles are read-only. Look under **To confirm** when a requirement depends on missing evidence.
4. Try **I want light Cantonese food without pork.** in Search. Remove a preference chip to update the results. Voice input depends on browser support. Sentence interpretation covers a short list of [demo phrases](src/search/mockIntentParser.ts).

The JSON API and integration examples are documented in the [backend guide](backend/README.md). The profile file stays out of Git. A static-only host can retain edits in the browser but needs the API for file storage.

## My Dietary Card

Open [Dietary Card](http://localhost:5173/dietary-card) to show the active profile’s requirements in Chinese and English. Review any untranslated notes before using **Show to Staff**, **Save as Image** or **Copy Text**. In **Nearby Venues**, choose **Show Dietary Card** at a restaurant or **Ask About This Dish** in a dish sheet to include local checks and conflicts. See the [Chinese handover guide](docs/dietary-card.md) for templates, privacy and test coverage.

## Guangzhou catalog

The default [catalog](backend/catalog_data/PROTOTYPE_DEMO_VENUES_README.md) contains 1,204 venues and 3,165 standard dish records. Of these dishes, 2,425 link to at least one included venue. Discover shows the subset with mapped dish photos. Search also covers dishes without photos. Restaurant photos come from external URLs and may be unavailable. Prices refer to average spending per guest at a venue.

**Discover Guangzhou** and **Nearby Venues** share temporary filters. The starting location is Canton Tower with a 3 km radius. Change the radius or use device location from the home page. Location and radius stay in the browser. Coordinates are sent to the local catalog API for straight-line distance calculations. Changing a location label does not geocode an address.

Search uses saved requirements and its own temporary filters. Opening a restaurant keeps the checks from the originating list. Returning to the list restores browsing state. A direct venue link uses the visitor's saved requirements. Dietary cards use the saved profile and can include venue or dish checks. Recipe evidence and signage are illustrative. Verify ingredients, allergens and certifications with the restaurant.

## Fixture mode

Run `VITE_CATALOG=mock npm run dev` to use the original fictional catalog. Static deployments without the catalog API also use this mode. The following notes describe fixture mode.


Both tabs and the restaurant route share one [eligibility session](src/eligibility/EligibilityProvider.tsx). The [matching engine](src/matching/index.ts) checks saved requirements against the catalog for the current date in Guangzhou. Open **To confirm** to review incomplete evidence. Skipping dietary setup or selecting only tastes enables ordinary browsing.

- **Taste of Home** applies home region and its own **Cuisines** selection, then sorts restaurants by menu counts. Multiple cuisines match any selected tag. Switching personas clears the temporary filters.
- **Discover Guangzhou** starts with eligible dishes from all regions. In **My Dietary Needs**, pause a saved requirement to recheck the menu for Discover only. **Reapply saved needs** restores the saved checks and keeps extra seafood, pork and beef exclusions. **Clear filters** clears category, flavour and cooking method selections. Edit your saved requirements in Settings. Familiar Flavours uses the source and classic-dish order. Surprise Me shuffles eligible dishes. [Discover](src/discover/Discover.tsx) accepts an optional filter and ranker. Returned scores or ordered restaurant/dish pairs are checked against the current visible set.

In **Taste of Home**, open a restaurant to see its checks and menu. Select a dish for the recorded ingredients and reasons. Both back buttons return to the previous filters and scroll position. A shared path such as [Palm & Spice](http://localhost:5173/restaurants/palm) uses the visitor's own profile. Excluded dishes stay hidden until explicitly selected. Mock venues never offer directions.

The [demo catalog](src/data/mock/index.ts) combines the original fixtures and additional fictional examples. Certifications, kitchen practices, recipes, and photos are illustrative. Do not use these records to make real dietary decisions.

- [Matching rules and M2 demo](docs/matching-engine.md)
- [Restaurant data contract](docs/restaurant-data-contract.md)
- [Recommendation integration and JSON examples](docs/recommendation-integration.md)
- [Shared eligibility checks, browser replay and merge preflight](docs/shared-eligibility.md)
- [Original engine test report](docs/matching-test-report.md)

Generated images and the prompts used for them are documented in [IMAGE-PROMPTS.md](IMAGE-PROMPTS.md).
