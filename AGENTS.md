<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep the imported calendar at `/`, with browser-safe schedule helpers and a separate draft editor; preserve the target TanStack runtime and generated routing to avoid source-version conflicts.
- Persist schedules in Cloud services rows; load public year data through query-backed server functions and authorize every mutation using authenticated user_roles plus RLS.
- Assign admin roles only after a verified auth email matches a protected admin_access record; never trust client flags, user metadata, or exposed source passwords.
- Save list/date changes atomically with an expected update timestamp to prevent accidental overwrites; keep draft changes local until explicit save.

## GitHub Pages build
- `vite.pages.config.ts` + `gh-pages/` build a static copy for GitHub Pages; it aliases `services.functions` to browser Supabase calls and stubs router/start imports. Why: Pages cannot run server functions; RLS and RPC checks keep writes admin-only.
- Keep `services.functions.ts` and `gh-pages/shims/services.browser.ts` in the same call shape; build redirect URLs from `import.meta.env.BASE_URL` so both hosts work.

- Mount Playback controls only inside PlaybackAccess after the existing server-validated admin status resolves; unmounting on access loss also closes the local bridge connection, while the public URL exposes only a sign-in shell.

## Native iOS and Android
- Keep both Capacitor apps on `https://cfa-musicas.pages.dev/` and the shared `gh-pages-dist` build so web and native packages use one interface and one set of styles; native changes still require a signed app release.
- Keep service-list synchronization in the shared React Query options, using the existing data source and periodic/focus/reconnect refreshes; do not add schema changes for app synchronization.

## Header layout
- Keep church selection and utility actions in separate header groups, with navigation on its own row and a stacked narrow-screen layout; this prevents variable admin controls from squeezing navigation labels.

## Completing changes
- After completing and verifying a task, commit only its changes, push to the current branch on GitHub, and verify the remote commit. Leave unrelated work untouched.
