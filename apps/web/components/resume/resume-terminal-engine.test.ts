import assert from "node:assert/strict";
import test from "node:test";
import {
  executeNavigationCommand,
  formatPrompt,
  formatShellPath,
  listTerminalDirectory,
  resolveTerminalPath,
  SHELL_PATH_ROOT,
  type TerminalDirectory
} from "./resume-terminal-engine.ts";

const KNOWN_FILES = [
  "whoami",
  "skills.txt",
  "awards.txt",
  "certifications.txt",
  "resume.txt",
  "Resume.pdf",
  "education/index.md",
  "education/Cornell_Tech/degree.txt",
  "education/Cornell_University/degree.txt",
  "education/Cornell_University/coursework.txt",
  "experience/index.md",
  "experience/2025-puffin-pulsed-power-laboratory.md",
  "experience/labs/diagnostics.txt",
  "leadership/index.md",
  "leadership/cornell-outdoor-education.md",
  "projects/index.md",
  "projects/gas-puff-release-mechanism.md"
] as const;

function navigate(command: string, from: TerminalDirectory): TerminalDirectory {
  const result = executeNavigationCommand("cd", command, from, KNOWN_FILES);
  assert.equal(result.kind, "directory");
  if (result.kind !== "directory" || result.nextDirectory === undefined) {
    throw new Error(`Expected ${command} to resolve to a directory`);
  }
  return result.nextDirectory;
}

test("formats the visible prompt and pwd consistently", () => {
  assert.equal(formatPrompt("", "david@resume"), "david@resume:~$");
  assert.equal(formatPrompt("education", "david@resume"), "david@resume:~/education$");
  assert.equal(formatPrompt("experience/labs", "david@resume"), "david@resume:~/experience/labs$");
  assert.equal(formatShellPath(""), SHELL_PATH_ROOT);
  assert.equal(formatShellPath("projects"), `${SHELL_PATH_ROOT}/projects`);
  assert.equal(formatShellPath("experience/labs"), `${SHELL_PATH_ROOT}/experience/labs`);
});

test("cd changes the directory used by later commands", () => {
  let directory: TerminalDirectory = "";
  directory = navigate("education", directory);
  assert.equal(directory, "education");

  const listing = executeNavigationCommand("ls", "", directory, KNOWN_FILES);
  assert.deepEqual(listing, { kind: "directory", directory: "education" });

  const index = executeNavigationCommand("cat", "index.md", directory, KNOWN_FILES);
  assert.deepEqual(index, { kind: "file", path: "education/index.md", label: "index.md" });

  directory = navigate("../projects", directory);
  assert.equal(directory, "projects");
  assert.deepEqual(executeNavigationCommand("pwd", "", directory, KNOWN_FILES), {
    kind: "pwd",
    path: `${SHELL_PATH_ROOT}/projects`
  });

  const parentFile = executeNavigationCommand("cat", "../skills.txt", directory, KNOWN_FILES);
  assert.deepEqual(parentFile, { kind: "file", path: "skills.txt", label: "skills.txt" });

  directory = navigate("", directory);
  assert.equal(directory, "");
});

test("supports dot, parent, home, trailing slash, and full virtual paths", () => {
  assert.equal(navigate("./education/", ""), "education");
  assert.equal(navigate("..", "education"), "");
  assert.equal(navigate("~/experience", "education"), "experience");
  assert.equal(navigate(`${SHELL_PATH_ROOT}/projects`, "experience"), "projects");
  assert.equal(navigate("../education", "projects"), "education");
  assert.equal(navigate("/", "projects"), "");
});

test("derives a true nested hierarchy from the virtual files", () => {
  assert.deepEqual(listTerminalDirectory("", KNOWN_FILES), [
    { kind: "directory", name: "education", path: "education" },
    { kind: "directory", name: "experience", path: "experience" },
    { kind: "directory", name: "leadership", path: "leadership" },
    { kind: "directory", name: "projects", path: "projects" },
    { kind: "file", name: "awards.txt", path: "awards.txt" },
    { kind: "file", name: "certifications.txt", path: "certifications.txt" },
    { kind: "file", name: "Resume.pdf", path: "Resume.pdf" },
    { kind: "file", name: "resume.txt", path: "resume.txt" },
    { kind: "file", name: "skills.txt", path: "skills.txt" },
    { kind: "file", name: "whoami", path: "whoami" }
  ]);

  assert.deepEqual(listTerminalDirectory("experience", KNOWN_FILES), [
    { kind: "directory", name: "labs", path: "experience/labs" },
    { kind: "file", name: "2025-puffin-pulsed-power-laboratory.md", path: "experience/2025-puffin-pulsed-power-laboratory.md" },
    { kind: "file", name: "index.md", path: "experience/index.md" }
  ]);

  let directory = navigate("experience", "");
  directory = navigate("labs", directory);
  assert.equal(directory, "experience/labs");
  assert.deepEqual(executeNavigationCommand("cat", "diagnostics.txt", directory, KNOWN_FILES), {
    kind: "file",
    path: "experience/labs/diagnostics.txt",
    label: "diagnostics.txt"
  });
  assert.equal(navigate("../..", directory), "");
});

test("every displayed education and leadership folder is navigable", () => {
  assert.deepEqual(listTerminalDirectory("education", KNOWN_FILES), [
    { kind: "directory", name: "Cornell_Tech", path: "education/Cornell_Tech" },
    { kind: "directory", name: "Cornell_University", path: "education/Cornell_University" },
    { kind: "file", name: "index.md", path: "education/index.md" }
  ]);

  const cornellTech = navigate("Cornell_Tech", "education");
  assert.deepEqual(executeNavigationCommand("cat", "degree.txt", cornellTech, KNOWN_FILES), {
    kind: "file",
    path: "education/Cornell_Tech/degree.txt",
    label: "degree.txt"
  });

  assert.deepEqual(listTerminalDirectory("leadership", KNOWN_FILES), [
    { kind: "file", name: "cornell-outdoor-education.md", path: "leadership/cornell-outdoor-education.md" },
    { kind: "file", name: "index.md", path: "leadership/index.md" }
  ]);
});

test("resolves paths case-insensitively while preserving file labels", () => {
  assert.deepEqual(resolveTerminalPath("RESUME.PDF", "", KNOWN_FILES), {
    kind: "file",
    path: "Resume.pdf",
    label: "Resume.pdf"
  });
  assert.deepEqual(resolveTerminalPath("../PROJECTS/GAS-PUFF-RELEASE-MECHANISM.MD", "education", KNOWN_FILES), {
    kind: "file",
    path: "projects/gas-puff-release-mechanism.md",
    label: "gas-puff-release-mechanism.md"
  });
});

test("distinguishes missing paths, files, and directories", () => {
  assert.deepEqual(executeNavigationCommand("cd", "skills.txt", "", KNOWN_FILES), {
    kind: "error",
    code: "not-a-directory",
    target: "skills.txt"
  });
  assert.deepEqual(executeNavigationCommand("cat", "education", "", KNOWN_FILES), {
    kind: "error",
    code: "is-a-directory",
    target: "education"
  });
  assert.deepEqual(executeNavigationCommand("cat", "missing.txt", "", KNOWN_FILES), {
    kind: "error",
    code: "file-not-found",
    target: "missing.txt"
  });
  assert.deepEqual(executeNavigationCommand("ls", "missing", "", KNOWN_FILES), {
    kind: "error",
    code: "path-not-found",
    target: "missing"
  });
  assert.deepEqual(executeNavigationCommand("cat", "", "", KNOWN_FILES), {
    kind: "error",
    code: "usage",
    target: ""
  });
});

test("ls accepts both directories and individual files", () => {
  assert.deepEqual(executeNavigationCommand("ls", "../experience", "projects", KNOWN_FILES), {
    kind: "directory",
    directory: "experience"
  });
  assert.deepEqual(executeNavigationCommand("ls", "coursework.txt", "education/Cornell_University", KNOWN_FILES), {
    kind: "file",
    path: "education/Cornell_University/coursework.txt",
    label: "coursework.txt"
  });
});

test("relative navigation does not silently treat sibling names as absolute", () => {
  assert.deepEqual(executeNavigationCommand("cd", "education", "experience", KNOWN_FILES), {
    kind: "error",
    code: "path-not-found",
    target: "education"
  });
  assert.equal(navigate("../education", "experience"), "education");
});

test("absolute paths outside the virtual resume are rejected", () => {
  assert.deepEqual(executeNavigationCommand("cd", "/tmp", "", KNOWN_FILES), {
    kind: "error",
    code: "path-not-found",
    target: "/tmp"
  });
});
