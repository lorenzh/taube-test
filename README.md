# Flugbuch

Flugbuch reads a [Taube](https://github.com/lorenzh/taube) session watch stream and reports the last observed status of each dispatch. Use Markdown for a handoff or JSON for another agent.

## Try it

With [Bun](https://bun.sh/) installed, run the included example from this checkout:

```sh
bun run demo
bun src/cli.ts --json examples/watch.ndjson
```

The example contains three dispatches. One completes, one fails, and one is interrupted. You can run it offline with Bun alone.

## Use real session events

With a Taube CLI that supports `sessions watch`, capture a single scope. For example, in one terminal:

```sh
taube sessions watch --dispatcher demo > watch.local.ndjson
```

In another terminal, run a dispatch from a workspace you want the agent to read:

```sh
taube dispatch codex --dispatcher demo --prompt 'Summarize the README in one sentence.'
```

After the dispatch finishes, stop the watcher with Ctrl-C. From the Flugbuch checkout, pass the path to your capture:

```sh
bun src/cli.ts watch.local.ndjson
bun src/cli.ts --json < watch.local.ndjson
```

Flugbuch emits one report when input ends. A snapshot replaces the current set of sessions. A status event updates one entry by ID. Repeated events count once. The report includes only the session ID, harness, and observed status. The original capture can contain local paths and dispatcher IDs. The included example uses synthetic data.

## How it was built

The orchestrator delegated the implementation to Codex with `gpt-6.2-astra` at high effort and the CLI contract tests to Codex with `gpt-6.2-sol` at medium effort. Each received the same event contract through `taube dispatch --prompt-file` in a separate Git worktree. The orchestrator combined their outputs and passed a real Taube snapshot of both jobs through Flugbuch.

[Field notes from the orchestration experiment](docs/field-notes.md)

## Development

```sh
bun install --frozen-lockfile
bun run check
bun test
```

[MIT license](LICENSE)
