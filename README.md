# Beyond the Menu

A mobile-first Guangzhou dining guide for demos and user testing. Choose the bundled catalog or the shared Supabase catalog and published menu. The current visitor profile stays in a local JSON file.

这就是我们的 [CanAcross](https://canacross-web-production.up.railway.app/)。

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The profile API starts automatically. Run `npm test` for matching, profile and dietary card tests. Run `npm run build` followed by `npm run preview` to try the production bundle with the same API. This prototype is for one person at a time. Use fictional data only.

### Local catalog previews

On loopback, `npm run dev` and `npm run preview` load the active Supabase catalog when `SUPABASE_DB_URL` is configured in the server environment or `.env.local`. To share an existing connection file across checkouts, set `CANACROSS_CATALOG_ENV_FILE` in your local `.env.local`. The CA path in that file is relative to the connection file. Keep credentials out of Git and browser variables.

Check `/api/ready` for `storage` and `catalogRelease`. Restart the preview after activating a new release. Profiles stay local and merchant publishing remains disabled in this mode. An unconfigured checkout uses the bundled catalog. A configured connection failure stops startup.

Taste of Home counts and displays dishes with photos from that branch's menu. If an image fails to load, the current visit excludes it from matching. Returning to the page retries the image.

## Railway menu demo

Before deploying, configure the [Supabase Auth account and Railway service](docs/supabase.md#railway). Sign in under **Menu** with the Rong Ji merchant email and password. Open **Scan to view** and scan the guest QR with a phone. Preview and confirm a saved dish, change its price and republish, then unpublish. Guests don't need an account. The phone checks for updates while the page is visible.

## Supabase two-window demo

With the server connection in `.env.local` and the catalog imported, run `npm run dev:supabase`. Open [Merchant menu](http://127.0.0.1:5173/landing/merchant.html#/menu) and [Guest menu](http://127.0.0.1:5173/restaurants/GZ_M_RONGJI). Published items, photos and prices are shared through PostgreSQL. See [setup, verification and data boundaries](docs/supabase.md).

## Local two-window menu demo

After installing dependencies, run `npm run dev:menu` to start the opt-in local demo. Open [Merchant menu](http://127.0.0.1:5173/landing/merchant.html#/menu) and [Rong Ji Dim Sum](http://127.0.0.1:5173/restaurants/GZ_M_RONGJI) in separate windows. Publish a saved dish to see the guest view and dietary checks update. The demo uses a separate local menu and profile file. It leaves the Guangzhou recommendation indexes unchanged. See the [bilingual demo walkthrough and checks](docs/local-menu.md).

## Guide and Settings

The [CanAcross questionnaire](src/onboarding/Onboarding.tsx) runs inside this app. The profile adapter can also import initialized answers from an existing `canacross.settings.v1` browser record.

1. Start with **My profile**. Complete any sections or leave them blank. Select **Explore dishes** to save your answers and open the home page.
2. In **Me**, use **Edit profile** to change your avatar, display name and home country. Select **Edit** beside **My Dietary Profile** to reopen the questionnaire, or select a row to edit one category. Cancel discards the draft.
   - **Settings** saves language changes immediately for the active user.
   - **Return to landing page** and the CanAcross logo open the welcome screen without clearing your answers. Select **Let’s start** to replay the questionnaire.
   - **Reset dietary preferences** asks for confirmation and clears only the active user's dietary answers. It keeps personal details, language, saved restaurants and saved dishes.
3. Switch between My profile, Amir, Maya, Linh and Alex using the header or the name dropdown in **Me**. Edits to demo personas in **Me** stay in the current browser. Look under **To confirm** when a requirement depends on missing evidence.
4. Try **I want light Cantonese food without pork.** in Search. Remove a preference chip to update the results. Voice input depends on browser support. Sentence interpretation covers a short list of [demo phrases](src/search/mockIntentParser.ts).

The JSON API and integration examples are documented in the [backend guide](backend/README.md). The profile file stays out of Git. A static-only host can retain edits in the browser but needs the API for file storage.

## Scan

Open [CanAcross Lens](http://localhost:5173/scan) to photograph a menu or dish, upload an image or try a preloaded sample. Switch personas to compare the same dishes and use **Show to Staff** for bilingual questions. Check the [demo and configuration guide](docs/scan.md) before using live recognition.

## My Dietary Card

Open [Dietary Card](http://localhost:5173/dietary-card) to show the active profile’s requirements in Chinese and English. Review any untranslated notes before using **Show to Staff**, **Save as Image** or **Copy Text**. In **Nearby Venues**, choose **Show Dietary Card** at a restaurant or **Ask About This Dish** in a dish sheet to include local checks and conflicts. See the [Chinese handover guide](docs/dietary-card.md) for templates, privacy and test coverage.

## Guangzhou catalog

The default [catalog](backend/catalog_data/PROTOTYPE_DEMO_VENUES_README.md) contains 1,204 venues and 3,165 standard dish records. Of these dishes, 2,425 link to at least one included venue. Discover shows the subset with mapped dish photos. Search also covers dishes without photos. Restaurant photos come from external URLs and may be unavailable. Prices refer to average spending per guest at a venue.

**Home** has two tabs, [Discover Guangzhou](http://localhost:5173/discover) and [Taste of Home](http://localhost:5173/taste-of-home). Discover shows nearby dishes and [Nearby Venues](http://localhost:5173/discover#nearby) together. Swipe through dishes or select **View all dishes** to expand the grid. Both sections share temporary filters and keep separate sort controls. The starting location is Canton Tower with a 3 km radius. Change the radius or use device location from the home page. Location and radius stay in the browser. Coordinates are sent to the local catalog API for straight-line distance calculations. Changing a location label does not geocode an address.

Search uses saved requirements and its own temporary filters. Opening a restaurant keeps the checks from the originating list. Returning to the list restores browsing state. A direct venue link uses the visitor's saved requirements. Dietary cards use the saved profile and can include venue or dish checks. Recipe evidence and signage are illustrative. Verify ingredients, allergens and certifications with the restaurant.

## Taste of Home

Select **Taste of Home** to the right of **Discover Guangzhou**. The tab runs the original [matching engine](src/matching/index.ts) in a browser worker on the bundled Guangzhou prototype catalog. The current snapshot has 1,204 restaurants and 2,425 distinct standard recipes linked to those branches. Home region and the temporary **Cuisines** filter narrow the list. **Show all regions** widens the search while retaining dietary checks. Switching personas clears temporary selections. Discover keeps its own radius, filters and recommendation order.

In the prototype, **Matches** includes restaurants with at least one matching standard recipe. The list and menu mark these results as unverified by the restaurant. Ingredient conflicts and recorded risks still exclude dishes. Missing recipe data, an unresolved requirement or an unknown required certificate keeps a dish under **To confirm**. For allergies, the dietary card retains questions about ingredients and kitchen cross-contact.

Open [a Guangzhou menu](http://localhost:5173/taste-of-home/restaurants/GZ_00143) to inspect ingredients, reasons and the dietary card. The list and menu share one result. Returning restores the filter and scroll position. Discover and search retain their existing `/restaurants/GZ_…` links. If the catalog is unavailable, use **Retry**.

## Fixture mode

Run `VITE_CATALOG=mock npm run dev` to use the original fictional fixtures. The live Taste of Home and Nearby Venues require the Guangzhou API.

In this mode Discover, Taste of Home and the restaurant route share one [eligibility session](src/eligibility/EligibilityProvider.tsx). The matching engine checks saved requirements against the catalog for the current date in Guangzhou. Skipping dietary setup or selecting only tastes enables ordinary browsing.

**Discover Guangzhou** starts with eligible dishes from all regions. In **My Dietary Needs**, pause a saved requirement to recheck the menu for Discover only. **Reapply saved needs** restores the saved checks and keeps extra seafood, pork and beef exclusions. **Clear filters** clears category, flavour and cooking method selections. Edit your saved requirements in **Me → My Dietary Profile**. Familiar Flavours uses the source and classic-dish order. Surprise Me shuffles eligible dishes. [Discover](src/discover/Discover.tsx) accepts an optional filter and ranker. Returned scores or ordered restaurant/dish pairs are checked against the current visible set.

The [demo catalog](src/data/mock/index.ts) combines the original fixtures and additional fictional examples. Certifications, kitchen practices, recipes, and photos are illustrative. Do not use these records to make real dietary decisions.

- [Matching rules and M2 demo](docs/matching-engine.md)
- [Restaurant data contract](docs/restaurant-data-contract.md)
- [Recommendation integration and JSON examples](docs/recommendation-integration.md)
- [Shared eligibility checks, browser replay and merge preflight](docs/shared-eligibility.md)
- [Original engine test report](docs/matching-test-report.md)

Generated images and the prompts used for them are documented in [IMAGE-PROMPTS.md](IMAGE-PROMPTS.md).
