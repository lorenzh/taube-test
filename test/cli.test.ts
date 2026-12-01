import { expect, test } from "bun:test";

function run(args: string[], input = "") {
  const result = Bun.spawnSync([process.execPath, "src/cli.ts", ...args], {
    cwd: `${import.meta.dir}/..`,
    stdin: Buffer.from(input),
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

test("reads the example file and reports sorted sessions with exact JSON fields", () => {
  const result = run(["--json", "examples/watch.ndjson"]);
  expect(result.code).toBe(0);
  expect(result.stderr).toBe("");
  expect(JSON.parse(result.stdout)).toStrictEqual({
    total: 3,
    counts: { running: 0, completed: 1, failed: 1, interrupted: 1 },
    sessions: [
      { id: "demo-01", target: "codex", status: "completed" },
      { id: "demo-02", target: "claude", status: "failed" },
      { id: "demo-03", target: "grok", status: "interrupted" },
    ],
  });
});

test("reads stdin, replaces scope, and keeps only the latest record per ID", () => {
  const session = { id: "demo-a", target: "draft", status: "running" };
  const input = [
    { type: "status", session: { ...session, id: "discarded" } },
    { type: "snapshot", sessions: [{ ...session, id: "old-scope" }] },
    {
      type: "snapshot",
      sessions: [session, { ...session, target: "revised" }],
    },
    { type: "status", session: { ...session, id: "demo-b" } },
    {
      type: "status",
      session: {
        id: "demo-b",
        target: "final",
        status: "completed",
        output: "synthetic-extra",
      },
    },
  ]
    .map((event) => JSON.stringify(event))
    .join("\n\n");
  const result = run(["--json"], input);
  expect(result.code).toBe(0);
  expect(result.stderr).toBe("");
  expect(JSON.parse(result.stdout)).toStrictEqual({
    total: 2,
    counts: { running: 1, completed: 1, failed: 0, interrupted: 0 },
    sessions: [
      { id: "demo-a", target: "revised", status: "running" },
      { id: "demo-b", target: "final", status: "completed" },
    ],
  });
});

test("renders Markdown headings and protects its table cells", () => {
  const result = run(
    [],
    JSON.stringify({
      type: "status",
      session: {
        id: "demo|cell\nnext",
        target: "first|part\nsecond",
        status: "running",
        prompt: "synthetic-hidden-prompt",
      },
    }),
  );
  expect(result.code).toBe(0);
  expect(result.stderr).toBe("");
  expect(result.stdout).toMatch(/^#+\s+\S/m);
  expect(
    result.stdout
      .split("\n")
      .some(
        (line) =>
          /demo.*cell.*next/.test(line) &&
          /first.*part.*second/.test(line) &&
          line.includes("running"),
      ),
  ).toBe(true);
  expect(result.stdout).not.toContain("demo|cell");
  expect(result.stdout).not.toContain("first|part");
  expect(result.stdout).not.toContain("synthetic-hidden-prompt");
});

test.each([
  ["invalid JSON", '{"type":"synthetic-private"'],
  ["unknown event", '{"type":"synthetic-private"}'],
  [
    "invalid snapshot",
    '{"type":"snapshot","sessions":{"id":"synthetic-private"}}',
  ],
  [
    "empty target",
    '{"type":"snapshot","sessions":[{"id":"synthetic-private","target":"","status":"running"}]}',
  ],
  [
    "empty ID",
    '{"type":"status","session":{"id":"","target":"synthetic-private","status":"running"}}',
  ],
  [
    "unknown status",
    '{"type":"status","session":{"id":"demo-a","target":"draft","status":"synthetic-private"}}',
  ],
])("reports %s on physical line three", (_, invalidLine) => {
  const validLine =
    '{"type":"status","session":{"id":"demo-a","target":"draft","status":"running"}}';
  const result = run(["--json"], `${validLine}\n\n${invalidLine}\n`);
  expect(result.code).not.toBe(0);
  expect(result.stdout).toBe("");
  expect(result.stderr).toMatch(/\bline\s*[:#]?\s*3\b/i);
  expect(result.stderr).not.toContain("synthetic-private");
});

test("accepts empty input and help, and rejects surplus arguments", () => {
  const empty = run(["--json"]);
  expect(empty.code).toBe(0);
  expect(JSON.parse(empty.stdout)).toStrictEqual({
    total: 0,
    counts: { running: 0, completed: 0, failed: 0, interrupted: 0 },
    sessions: [],
  });

  const help = run(["--help"]);
  expect(help.code).toBe(0);
  expect(help.stdout).toContain("--json");
  for (const args of [
    ["--unknown"],
    ["examples/watch.ndjson", "extra.ndjson"],
  ]) {
    expect(run(args).code).not.toBe(0);
  }
});
