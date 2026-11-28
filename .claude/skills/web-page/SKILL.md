---
name: web-page
description: Add or change a screen in the React web app (web/src/pages, react-router, api() client, plain CSS in styles.css) following the wishlist design. Use for any frontend/UI change.
---

# Frontend changes

React 19 + Vite + react-router 7, plain CSS, no UI library. Keep it that way.

## Where things are
- Routes: `web/src/main.tsx` (`<Route path=... element={<Private>...</Private>}>`). Public: `/login`, `/i/:code` (invite).
  Guest: `/e/:eventId`, `/e/:eventId/item/:itemId`, `/e/:eventId/vouchers`, `/e/:eventId/welcome`.
  Admin: `/admin/e/:eventId`, `/admin/e/:eventId/item/:itemId` (`new` for create).
- API client: `web/src/api.ts` → `api(method, path, body)` (path without `/api`, adds the Bearer token, throws `Error`
  with the server's message), `uploadPhoto(eventId, file)`, `getUser()`, `logout()`.
- Shared bits: `web/src/ui.tsx` (`Screen`, `BackButton`, `Thumb`, `ErrorNote`, `Loading`, icons).
- Styles: `web/src/styles.css` only. Classes in use: `card`, `stack`, `row between`, `field`, `lbl`, `input`, `btn`
  (`secondary`, `ghost`, `sm`), `chip` (`on`), `dashed`, `round-btn`. Colours via CSS variables (`--green` #2F6B4F, `--ink`,
  `--line`); fonts Inter (body) + Space Grotesk (headings). Mobile-first: most guests open it on a phone.

## Text and languages
No hard-coded UI strings. Use `const t = useT()` (from `src/i18n.ts`) and `t('page.key', { vars })`; add the key to **both**
the `en` and `de` dictionaries in `src/i18n.ts` (German: Swiss spelling without ß, informal "du"). Module-level constants
that need text become functions called at render time (see `SUGGESTED()` in AdminEvent). `LangSwitch` from `ui.tsx` is the
EN/DE toggle (Login, Home, Wishlist header).

## Pattern for a page
```tsx
const { eventId } = useParams();
const [data, setData] = useState<T | null>(null); const [error, setError] = useState('');
useEffect(() => { api('GET', `/events/${eventId}`).then(setData).catch((e) => setError(e.message)); }, [eventId]);
if (error) return <ErrorNote error={error} />; if (!data) return <Loading />;
```
Show server error messages as-is (they are written for users). Keep forms accessible: `label htmlFor`, `aria-label` on
icon buttons, `required`/`maxLength` matching the API limits (`str(..., max)` in handler.ts).

## Verify
```bash
cd web && npm run build          # typecheck + build; must pass
```
Then run it (`dev` skill) and click through the changed screen on a narrow viewport. Deploy with the `deploy` skill.
