# Claude Dash

A Pagani Huayra-inspired instrument cluster for monitoring your [Claude Code](https://docs.anthropic.com/en/docs/claude-code) sessions in real time. Because why stare at plain text when you can have Italian supercar gauges?

This is a fun vibe-coded app — built entirely through conversation with Claude, from scaffolding to the final pixel.

![Claude Dash screenshot](screenshot.png)

## What it does

Claude Dash watches your active Claude Code sessions and displays live stats across four analog gauges:

- **Sessions** — active session count and total recent sessions
- **Context** — current context window usage (tokens)
- **Turns** — conversation turn count
- **Output** — total output tokens generated

The center nameplate shows the active model, session title, working directory, and time since last activity. A session ticker at the bottom lets you switch between active sessions.

## Tech stack

- **Tauri v2** (Rust backend + webview)
- **React + TypeScript** frontend
- **Tailwind CSS** + hand-crafted CSS (conic-gradient bezels, radial-gradient dials, oklch colors)
- **Pillow** for programmatic icon generation

## Data sources

Claude Dash reads directly from Claude Code's local files:

- Session transcripts in `~/.claude/projects/*/`
- Active session detection via file modification time (5-minute threshold)

No API keys or network access required — it's all local file watching.

## Building

```bash
# Install dependencies
npm install

# Run in development
npx tauri dev

# Build the .app bundle
npx tauri build --bundles app
```

The built app lands in `src-tauri/target/release/bundle/macos/Claude Dash.app`.

### Regenerating the icon

```bash
pip install Pillow
python scripts/gen_icon.py
```

## Requirements

- macOS
- [Rust](https://rustup.rs/) toolchain
- Node.js 18+
- Active Claude Code sessions to monitor

## License

MIT
