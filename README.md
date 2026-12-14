# JAR.js

Put a page's requests in a jar, wait for `ferment()`, then render what passed. This is a small, framework-agnostic TypeScript prototype for the server-side data step.

```ts
const jar = await ferment(festivalRecipe, { event: loadEvent, lineup: loadLineup });
if (jar.botched) return null; // Or render a checked subset, fall back, or show an error.
return render(jar.data);
```

`recipe()` takes Zod schemas and an optional synchronous check across their parsed outputs. Loader types are checked against the schemas' input types. If a loader returns unknown JSON, wrap it in `fromJSON()` to opt into the runtime-only boundary. Either way, all responses are validated. A loader using `fetch()` is responsible for checking HTTP status and parsing JSON; Jar doesn't intercept requests.

## Two outcomes

- `botched: false` (ready): `data` contains the fully checked, typed outputs.
- `botched: true`: `issues` says what went wrong, and `valid` contains the schema-checked ingredients that the recipe's rules did not exclude. It's a partial result, not a guarantee that the page is safe to render. The caller chooses the fallback.

An individually valid lineup can still be wrong for the event. The festival recipe excludes a lineup from a different edition and identifies the rule. An empty lineup for the right edition still passes. A rule gets a partial snapshot, so it can skip comparisons if a dependency failed. Rules should name the ingredient to withhold and use diagnostics that don't contain private data. Jar reports schema issue codes and paths, not raw responses or exception text.

## Run the comparison

Node.js 20 or later:

```sh
npm ci
npm test
npm run typecheck
npm run demo
node dist/examples/baseline.js
```

Both demos use synthetic data. Compare `examples/festival.ts` with `examples/baseline.ts` (plain `Promise.allSettled()` and Zod). Both omit last year's lineup. The Jar version puts the repeatable validation and named issues in the recipe; the page still makes the rendering decision.

All declared loaders run concurrently; Jar currently waits for all of them. Timeouts, retries, caching, streaming and framework integrations are out of scope.
