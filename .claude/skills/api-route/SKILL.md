---
name: api-route
description: Add or change an API endpoint in api/src/handler.ts following this repo's route(), validation, auth and DynamoDB conventions, with an end-to-end test in api/test/api.test.ts. Use for any backend/Lambda change.
---

# Adding or changing an API route

Single Lambda, dependency-free apart from the AWS SDK (esbuild bundles `api/src` into `api/dist/index.mjs`). Do not add npm
dependencies to the runtime; devDependencies are fine.

## Route shape
```ts
route('POST', '/api/events/:eventId/things', true, async ({ me, params, body }) => {
  const e = await requireManage(me!, params.eventId);          // owner/admin only; use access() for any member
  const thing = { id: id(), name: str(body.name, 'name', 100), qty: int(body.qty, 'quantity', 1, 100, 1), url: httpUrl(body.url, 'url') };
  await put({ pk: `EVENT#${e.id}`, sk: `THING#${thing.id}`, ...thing });
  return { thing };                                             // returned as JSON 200; undefined -> {ok:true}
});
```
- Third arg `auth: true` means a valid Bearer token is required (`me` is set). Path params match `[A-Za-z0-9_-]+`.
- Validate **every** input with `str`, `int`, `httpUrl`, `normEmail` from `lib.ts`; they throw 400 with a readable message.
  Throw `bad()`, `notFound()`, `forbidden()`, `conflict()` for other errors. Never leak stack traces (the handler maps
  unknown errors to a generic 500 and logs them).
- Data model: single table `wishlist`, keys `pk`/`sk` (see CLAUDE.md table). Helpers `get`, `put`, `queryPrefix`, `loadEvent`, `canManage` live in
  handler.ts near "db helpers". New entity types get a new `sk` prefix under `EVENT#id`.
- Anything that two users could do at once must be **one conditional UpdateItem** (see the claim route), never
  read-then-write. `ConditionalCheckFailedException` is turned into a 409 automatically.
- Privacy: guests never receive other people's emails or names. Build responses through view functions like `itemView`
  and respect `showClaimers` (surprise mode).
- Photo keys must start with `photos/<eventId>/`. Emails go through `sendEmail`/`notify` (SES; printed locally).

## Messages and emails
Keep error messages in English in the code and add a German translation in `src/i18n.ts` (`exact` map, or `patterns` for
messages with numbers). The handler translates on the way out using the `x-lang` header (`lang` is on the route context).
Emails go through `mail.*` in `src/i18n.ts` with the recipient's language: the request language for the login code,
`ownerLang(email)` for owner notifications.

## Test it
`api/test/api.test.ts` runs the real handler against dynalite. Add a `test()` that uses `call(method, path, body, token)`
and `login(email, name)`; tokens for `admin`, `priya`, `anil`, `stranger` already exist from earlier tests. Assert both the
happy path and that the wrong role gets 403/404.
```bash
cd api && npm test && npx tsc --noEmit
```
Tests must pass before deploying. If the web app needs the endpoint, add the call in `web/src/api.ts` consumers (see the
`web-page` skill).
