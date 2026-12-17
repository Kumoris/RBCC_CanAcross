# Beyond the Menu

A mobile-first Guangzhou dining guide for demos and user testing. It runs entirely in the browser with local JSON and bundled assets.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm test` for matching and recommendation tests, or `npm run build` to type-check and create a production build in `dist/`. A static host should serve `index.html` for app routes.

## Five-minute demo

1. Start as Amir. Discover Guangzhou includes Soy Sauce Chicken from a mock certified restaurant. Har Gow is hidden because the filling may contain pork fat.
2. Open Taste of Home. The two Malaysian restaurants appear with the certified one first. Each count covers only the mock dishes in this guide.
3. Use the Demo dropdown to switch to Maya. The restaurants change to British cuisine. Return to Discover Guangzhou to see the vegetarian selections.
4. Try Linh to see the bánh cuốn comparison, Har Gow and Classic Edamame Braised Chicken. Switch to Alex to see dishes with peanuts, peanut oil or possible peanut filling disappear.
5. Search, filters, restaurant details and Settings show placeholders. Reloading resets the demo to Amir.

## Data and matching

Edit `src/data/` to replace the fixtures. The restaurant names, certifications, ingredient lists and confidence labels are demo data. The edamame chicken fixture follows the supplied ingredient list. Photos illustrate the dishes. Do not use these records to make real dietary decisions.

`src/lib/matching.ts` checks compound ingredients recursively. Possible ingredients are modeled as AI-inferred possibilities in `mayContain` and produce reasons with source `may_contain`. Only listed ingredients determine the confidence badge. The guide excludes both kinds of conflict from Discover Guangzhou and ranks by confidence, then local classic status. Texture preferences do not change the ranking.

Generated images and the prompts used for them are documented in [IMAGE-PROMPTS.md](IMAGE-PROMPTS.md).
