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

- Game code lives in src/game (input, camera, map, lighting, render, engine) with data in src/game/config; keeps future weapons/enemies data-driven.
- The world streams deterministic chunks and stores only mutable differences in a versioned browser save; this bounds memory while preserving exploration.
- Sprite manifests hold image pointers, foot anchors and dimensions; world rendering sorts base positions so artwork and collision remain independent.
- Survival interactions are isolated from combat and configured in src/game/config; tools never enter the combat weapon list.

- Render-only terrain elevation and cached procedural surface maps live in the rendering layer; align visual feet to terrain without changing simulation coordinates or collisions.
- Terrain/material colour maps come from the user-supplied atlas crops in src/assets/textures (bump stays procedural); ground zones (forest/stone/shore mud/path) are a per-vertex attribute so biomes read distinctly.

- Player articulation lives in src/game/character: pose.ts is pure math and rig.ts reads simulation state without mutating it; enemies keep their existing renderer so player animation changes cannot alter combat.

- Infinite chunk streaming preserves the original spawn/seed; cache at most 30x30 data chunks, evict/generate incrementally and only render/simulate the local area to avoid mobile stalls.
- Water movement and action immunity are simulation rules in map/combat/survival; submersion and pooled water effects belong only to the renderer.
- DEV-only window.__game exposes state, moveTo(x,y), findWater() and sim(seconds) for live verification; the canvas data-scene-ready marks the first rendered frame.
