# Kilo MCP

Kilo MCP is a read-only Streamable HTTP server. It reads data that has synced to the signed-in Kilo account. It exposes routine and workout summaries, their exercise and set details, and the exercise catalog including the account's custom exercises. It uses the caller's Supabase OAuth token and the existing owner policies. The database migration blocks OAuth clients from writing Kilo data or reading body measurements, profiles, and folders.

## Production activation

1. Apply `supabase/migrations/20261210000100_kilo_oauth_read_only.sql` to the Kilo Supabase project before enabling the OAuth server.
2. Deploy the web changes. In Supabase Auth, set the authorization path to `/oauth/consent`, allow `https://kilo-rust.vercel.app/oauth/consent` as a Google sign-in redirect, and enable the OAuth 2.1 server. Enable dynamic client registration for clients that register themselves.
3. In the Kilo Vercel project, set `KILO_MCP_ORIGIN=https://kilo-rust.vercel.app` and `KILO_MCP_ENABLED=true`, then redeploy. The function uses the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables.

## Connect after activation

- **Antigravity** — add `"kilo": {"serverUrl":"https://kilo-rust.vercel.app/api/mcp"}` under `mcpServers` in its MCP configuration. [Antigravity MCP](https://antigravity.google/docs/ide/mcp)
- **Codex** — run `codex mcp add kilo --url https://kilo-rust.vercel.app/api/mcp` and `codex mcp login kilo` if it prompts for sign-in. [Codex MCP](https://developers.openai.com/codex/mcp)
- **Claude** — add `https://kilo-rust.vercel.app/api/mcp` as a custom connector and choose OAuth. [Claude custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

Approve the connection on the Kilo consent screen. Try listing routines or summarizing last week's synced workouts.
