import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { keepRun, runFolderName, tracesRoot } from "../e2e/keep-traces-reporter";

let work = "";
let source = "";
let root = "";

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), "keep-traces-"));
  source = path.join(work, "repo", "test-results");
  root = path.join(work, "traces");
  mkdirSync(path.join(source, "some-test"), { recursive: true });
  writeFileSync(path.join(source, "some-test", "trace.zip"), "x");
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("keep-traces reporter", () => {
  it("puts the copies next to the repository, named after its folder", () => {
    expect(tracesRoot(path.join("x", "My_Shop"), {})).toBe(path.resolve("x", "My_Shop-e2e-traces"));
    expect(tracesRoot("anything", { E2E_TRACES_DIR: " /tmp/t " })).toBe("/tmp/t");
    expect(runFolderName(new Date("2026-11-13T07:08:09.123Z"))).toBe("2026-11-13-07-08-09");
  });

  it("copies the results of a run into a dated folder", () => {
    const target = keepRun(source, root, new Date("2026-11-13T07:08:09Z"));
    expect(target).toBe(path.join(root, "2026-11-13-07-08-09"));
    expect(readdirSync(path.join(target!, "some-test"))).toEqual(["trace.zip"]);
  });

  it("keeps nothing when there are no results", () => {
    expect(keepRun(path.join(work, "missing"), root, new Date())).toBeNull();
    rmSync(path.join(source, "some-test"), { recursive: true });
    expect(keepRun(source, root, new Date())).toBeNull();
  });

  it("keeps the newest ten runs", () => {
    for (let minute = 0; minute < 12; minute++) {
      keepRun(source, root, new Date(Date.UTC(2026, 10, 13, 7, minute)));
    }
    const runs = readdirSync(root).sort();
    expect(runs).toHaveLength(10);
    expect(runs[0]).toBe("2026-11-13-07-02-00");
  });
});
