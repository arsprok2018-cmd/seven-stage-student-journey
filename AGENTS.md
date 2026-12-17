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

- Tracker rules (wait days, date validation, Fragebogen date carry-over, progress, CSV) live as pure functions in `src/lib/tracker/` with tests in `src/test/tracker-logic.test.ts`; UI calls them, never re-implements them. Why: the same rules feed the student screen, the curator table and the export.
- All app data (accounts, roles, registrations, notes, cohorts, settings, session) lives in the browser's localStorage: rules and permission checks are pure functions in `src/lib/tracker/local-db.ts` (tests in `src/test/local-db.test.ts`), `src/lib/tracker/store.ts` is the only code touching localStorage, and no code imports `src/integrations/` or calls a server. Why: the owner asked for a browser-only version with no Lovable Cloud features.
- Event dates are plain `date` values compared as `YYYY-MM-DD` strings with "today" in Europe/Berlin. Why: avoids timezone shifts in day counts.
