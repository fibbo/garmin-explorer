import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test } from "node:test";
import {
  ClaudeError,
  findClaude,
  garminMcpConfig,
  runClaude,
} from "../server/claude.ts";

const fixtures = join(import.meta.dirname, "fixtures");
const OK = join(fixtures, "fake-claude-ok.ts");
const LOGGED_OUT = join(fixtures, "fake-claude-logged-out.ts");
const SLOW = join(fixtures, "fake-claude-slow.ts");
const base = {
  bin: OK,
  prompt: "hello",
  systemPrompt: "coach",
  schema: { type: "object" },
  timeoutMs: 5000,
};

type Echo = { argv: string[]; stdin: string; cwd: string };

before(() => {
  for (const f of [OK, LOGGED_OUT, SLOW]) chmodSync(f, 0o755);
});

test("passes the prompt on stdin and isolates the run", async () => {
  const out = (await runClaude(base)) as Echo;
  assert.equal(out.stdin, "hello");
  for (const flag of [
    "-p",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-session-persistence",
  ])
    assert.ok(out.argv.includes(flag));
  assert.equal(out.argv[out.argv.indexOf("--tools") + 1], "");
  assert.equal(out.argv[out.argv.indexOf("--setting-sources") + 1], "");
  assert.equal(out.argv[out.argv.indexOf("--system-prompt") + 1], "coach");
  assert.equal(out.argv[out.argv.indexOf("--output-format") + 1], "json");
  assert.equal(
    out.argv[out.argv.indexOf("--json-schema") + 1],
    '{"type":"object"}',
  );
  assert.ok(!existsSync(out.cwd), "the temporary folder is removed");
});

test("not found", async () => {
  await assert.rejects(
    runClaude({ ...base, bin: null }),
    (e) =>
      e instanceof ClaudeError &&
      /not found/.test(e.message) &&
      !e.message.includes("`"),
  );
});

test("logged out", async () => {
  await assert.rejects(
    runClaude({ ...base, bin: LOGGED_OUT }),
    /Not logged in/,
  );
});

test("timeout", async () => {
  await assert.rejects(
    runClaude({ ...base, bin: SLOW, timeoutMs: 300 }),
    /longer than/,
  );
});

test("findClaude falls back to ~/.local/bin", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  try {
    mkdirSync(join(home, ".local/bin"), { recursive: true });
    writeFileSync(join(home, ".local/bin/claude"), "", { mode: 0o755 });
    assert.equal(
      findClaude({ PATH: "/nonexistent" }, home),
      join(home, ".local/bin/claude"),
    );
    assert.equal(findClaude({ PATH: "/nonexistent" }, "/nonexistent"), null);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("passes the MCP config and the allowed tools", async () => {
  const config = { mcpServers: { garmin: { command: "x" } } };
  const out = (await runClaude({
    ...base,
    mcp: { config, allowedTools: ["mcp__garmin__a", "mcp__garmin__b"] },
  })) as Echo;
  assert.equal(
    out.argv[out.argv.indexOf("--mcp-config") + 1],
    JSON.stringify(config),
  );
  assert.equal(
    out.argv[out.argv.indexOf("--allowedTools") + 1],
    "mcp__garmin__a,mcp__garmin__b",
  );
});

test("without MCP there is no MCP config and no allowed tools", async () => {
  const out = (await runClaude(base)) as Echo;
  assert.ok(!out.argv.includes("--mcp-config"));
  assert.ok(!out.argv.includes("--allowedTools"));
});

test("garminMcpConfig reads the garmin server from ~/.claude.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "claude-json-"));
  try {
    const file = join(dir, ".claude.json");
    writeFileSync(file, '{"mcpServers":{"garmin":{"command":"x"}}}');
    assert.deepEqual(garminMcpConfig(file), {
      mcpServers: { garmin: { command: "x" } },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("garminMcpConfig says how to fix a missing garmin server", () => {
  const dir = mkdtempSync(join(tmpdir(), "claude-json-"));
  try {
    const file = join(dir, ".claude.json");
    const fails = () =>
      assert.throws(
        () => garminMcpConfig(file),
        (e) =>
          e instanceof ClaudeError &&
          e.message ===
            'The Garmin MCP server is not set up in Claude Code. Add it as "garmin" with claude mcp add --scope user.',
      );
    fails();
    writeFileSync(file, "{}");
    fails();
    writeFileSync(file, "not json");
    fails();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
