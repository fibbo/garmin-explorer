// Runs Claude Code headless (`claude -p`) with no tools and returns its structured output.

import { spawn } from "node:child_process";
import { accessSync, constants, mkdtempSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/** An error whose message is safe to show to the user as it is. */
export class ClaudeError extends Error {}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** The first executable `claude` on PATH, then `~/.local/bin/claude`. */
export function findClaude(
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string | null {
  const dirs = (env.PATH ?? "").split(delimiter).filter(Boolean);
  const candidates = [
    ...dirs.map((dir) => join(dir, "claude")),
    join(home, ".local/bin/claude"),
  ];
  return candidates.find(isExecutable) ?? null;
}

function describeDuration(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} seconds`;
  const minutes = Math.round(ms / 60_000);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

function lastLine(text: string): string {
  const lines = text.split("\n").filter((l) => l.trim());
  return lines.at(-1)?.trim() ?? "";
}

/** Runs Claude Code once in an empty temporary folder and returns `structured_output`. */
export async function runClaude(o: {
  bin: string | null;
  prompt: string;
  systemPrompt: string;
  schema: object;
  timeoutMs: number;
}): Promise<unknown> {
  if (o.bin === null)
    throw new ClaudeError(
      "Claude Code was not found. Install it, or check that the claude command runs in a terminal. The plan is updated by running Claude Code.",
    );
  const cwd = mkdtempSync(join(tmpdir(), "garmin-coach-"));
  try {
    const { code, stdout, stderr, timedOut } = await new Promise<{
      code: number | null;
      stdout: string;
      stderr: string;
      timedOut: boolean;
    }>((resolve, reject) => {
      const child = spawn(
        o.bin!,
        [
          "-p",
          "--setting-sources",
          "",
          "--strict-mcp-config",
          "--tools",
          "",
          "--disable-slash-commands",
          "--no-session-persistence",
          "--system-prompt",
          o.systemPrompt,
          "--output-format",
          "json",
          "--json-schema",
          JSON.stringify(o.schema),
        ],
        { cwd, shell: false, stdio: ["pipe", "pipe", "pipe"] },
      );
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let killTimer: NodeJS.Timeout | undefined;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
        killTimer = setTimeout(() => child.kill("SIGKILL"), 2000);
      }, o.timeoutMs);
      const done = () => {
        clearTimeout(timer);
        clearTimeout(killTimer);
      };
      child.stdout.setEncoding("utf8").on("data", (c: string) => (stdout += c));
      child.stderr.setEncoding("utf8").on("data", (c: string) => (stderr += c));
      child.stdin.on("error", () => {});
      child.on("error", (e) => {
        done();
        reject(
          new ClaudeError(`Claude Code could not be started: ${e.message}`),
        );
      });
      child.on("close", (code) => {
        done();
        resolve({ code, stdout, stderr, timedOut });
      });
      child.stdin.end(o.prompt);
    });

    if (timedOut)
      throw new ClaudeError(
        `Claude Code took longer than ${describeDuration(o.timeoutMs)}.`,
      );

    let result: {
      is_error?: boolean;
      result?: unknown;
      structured_output?: unknown;
    } | null = null;
    try {
      result = JSON.parse(stdout);
    } catch {
      // handled below
    }
    const text = typeof result?.result === "string" ? result.result.trim() : "";
    if (code !== 0 || result?.is_error)
      throw new ClaudeError(
        `Claude Code failed: ${text || lastLine(stderr) || `exit code ${code}`}`,
      );
    if (result?.structured_output == null)
      throw new ClaudeError("Claude Code returned no plan.");
    return result.structured_output;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
