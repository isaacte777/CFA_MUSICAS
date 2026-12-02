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

## Imported application architecture
- Keep TanStack bootstrap and generated Cloud clients owned by the target project; source platform configuration must not overwrite runtime bindings.
- Keep shared calendar writes behind authenticated server functions and database administrator checks; public calendar reads use the publishable client.
- Preserve the source browser-local repertoire separately from shared service lists; it is an existing per-browser capability, not an application database.
- Keep the MIDI bridge in a separate desktop package; native MIDI cannot execute in the hosted web runtime.
- Preserve native wrappers under native-source for a separate user-managed rebuild; do not replace the supported web bootstrap with native tooling.
- Generate offline caching with vite-plugin-pwa and register only through the guarded wrapper outside previews; never cache account pages or OAuth navigation.
- Keep Yamaha mixer OSC in the desktop bridge, separate from Playback MIDI; only authenticated local clients can send validated commands to the configured private IP, because the hosted app cannot open local UDP.
- Treat DM3 OSC state as last transmitted commands, never hardware telemetry; rehearsal sends nothing and connection/reconnection must never write stored levels to the mixer.
- Native cutover must target a validated permanent HTTPS publication and require an explicit device rebuild; preview URLs are not production destinations.
- Build native wrappers from the independent native-source package against the shared HTTPS publication, never a static build of the hosted app; this keeps server functions and calendar writes on the same origin.
