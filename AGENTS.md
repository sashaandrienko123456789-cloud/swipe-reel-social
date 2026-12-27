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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- The app is one client-only screen-state SPA (`src/App.tsx`) mounted at `/` inside `ClientOnly`; screens are tabs and overlays, not routes (the one extra route is `/reset-password`, the target of the reset email). Why: ported as-is from the Bolt source, and everything depends on the browser session.
- Data is read and written from the browser through the Lovable Cloud client under RLS; the only server function is @username sign-in (`src/lib/auth.functions.ts`), which resolves the email server-side so emails never reach the browser. Why: same as the source app.
- Uploaded videos go to Cloudinary (config and link helpers in `src/lib/cloudinary.ts`); Cloud storage holds only avatars and banners. Why: owner's choice for smooth playback.
- Every feed uses `SwipeFeed` + `VideoCard`, with sound state in `src/lib/sound.ts` and tap rules in `src/lib/taps.ts`. Why: one player behaviour everywhere.
- Styling keeps the source's raw Tailwind colour utilities instead of semantic tokens. Why: preserves the imported design.
