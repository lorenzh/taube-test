import { createReadStream } from "node:fs";
import type { Readable } from "node:stream";

const statuses = ["running", "completed", "failed", "interrupted"] as const;
type Status = (typeof statuses)[number];
type Session = { id: string; target: string; status: Status };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStatus(value: unknown): value is Status {
  return statuses.some((status) => status === value);
}

function sessionFrom(value: unknown): Session {
  if (!isObject(value)) throw new Error();
  const { id, target, status } = value;
  if (!isIdentifier(id) || !isIdentifier(target) || !isStatus(status)) {
    throw new Error();
  }
  return { id, target, status };
}

function applyEvent(sessions: Map<string, Session>, event: unknown) {
  if (!isObject(event)) throw new Error();
  if (event.type === "snapshot" && Array.isArray(event.sessions)) {
    sessions.clear();
    for (const record of event.sessions) {
      const session = sessionFrom(record);
      sessions.set(session.id, session);
    }
  } else if (event.type === "status") {
    const session = sessionFrom(event.session);
    sessions.set(session.id, session);
  } else {
    throw new Error();
  }
}

// Split on LF before decoding so malformed UTF-8 has an exact line number,
// even when a multibyte character crosses a stream chunk boundary.
async function* lines(input: Readable): AsyncGenerator<Buffer> {
  let parts: Buffer[] = [];
  for await (const chunk of input) {
    const bytes: Buffer = chunk;
    let start = 0;
    for (
      let end = bytes.indexOf(10);
      end !== -1;
      end = bytes.indexOf(10, start)
    ) {
      parts.push(bytes.subarray(start, end));
      yield Buffer.concat(parts);
      parts = [];
      start = end + 1;
    }
    if (start < bytes.length) parts.push(bytes.subarray(start));
  }
  if (parts.length) yield Buffer.concat(parts);
}

function reportFor(sessions: Map<string, Session>) {
  const counts = { running: 0, completed: 0, failed: 0, interrupted: 0 };
  const sorted = Array.from(sessions.values()).sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  for (const session of sorted) counts[session.status]++;
  return { total: sorted.length, counts, sessions: sorted };
}

function cell(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\|`*_[\]~]/g, "\\$&")
    .replace(/\r\n|[\r\n\u2028\u2029]/g, "<br>");
}

function markdown(report: ReturnType<typeof reportFor>) {
  return [
    "# Flugbuch",
    "",
    "## Summary",
    "",
    `Total: ${report.total}`,
    "",
    ...statuses.map((status) => `- ${status}: ${report.counts[status]}`),
    "",
    "## Sessions",
    "",
    "| ID | Target | Status |",
    "| --- | --- | --- |",
    ...report.sessions.map(
      ({ id, target, status }) =>
        `| ${cell(id)} | ${cell(target)} | ${status} |`,
    ),
  ].join("\n");
}

const usage = "Usage: bun src/cli.ts [--json] [FILE]";

// Only these diagnostics are safe to print. I/O errors can include the path.
class CliError extends Error {}

async function main(args: string[]) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(
      `${usage}\nRead Taube watch events as UTF-8 NDJSON from FILE or stdin.\nOn EOF, print a Markdown summary, or use --json for JSON output.`,
    );
    return;
  }
  let json = false;
  let file: string | undefined;
  for (const arg of args) {
    if (arg === "--json" && !json) json = true;
    else if (!arg.startsWith("-") && file === undefined) file = arg;
    else throw new CliError(usage);
  }

  const sessions = new Map<string, Session>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let lineNumber = 0;
  const input = file === undefined ? process.stdin : createReadStream(file);
  for await (const bytes of lines(input)) {
    lineNumber++;
    try {
      const line = decoder.decode(bytes);
      if (line.trim()) applyEvent(sessions, JSON.parse(line));
    } catch {
      throw new CliError(`Invalid input on line ${lineNumber}.`);
    }
  }
  const report = reportFor(sessions);
  console.log(json ? JSON.stringify(report) : markdown(report));
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(
    error instanceof CliError ? error.message : "Unable to read input.",
  );
  process.exitCode = 1;
});
