export type TerminalDirectory = string;

export type TerminalDirectoryEntry = {
  kind: "directory" | "file";
  name: string;
  path: string;
};

export type TerminalPathResult =
  | { kind: "directory"; directory: TerminalDirectory; path: string }
  | { kind: "file"; path: string; label: string }
  | { kind: "missing"; path: string };

export type NavigationCommandResult =
  | { kind: "directory"; directory: TerminalDirectory; nextDirectory?: TerminalDirectory }
  | { kind: "file"; path: string; label: string }
  | { kind: "pwd"; path: string }
  | {
      kind: "error";
      code: "file-not-found" | "is-a-directory" | "not-a-directory" | "path-not-found" | "usage";
      target: string;
    };

export const SHELL_PATH_ROOT = "/Users/davidjohnson/resume";

function currentSegments(directory: TerminalDirectory): string[] {
  return directory ? directory.split("/").filter(Boolean) : [];
}

function directoryMapFor(knownFiles: readonly string[]): Map<string, string> {
  const directories = new Map<string, string>([["", ""]]);

  for (const filePath of knownFiles) {
    const parts = filePath.split("/").filter(Boolean);
    for (let index = 1; index < parts.length; index += 1) {
      const directory = parts.slice(0, index).join("/");
      directories.set(directory.toLowerCase(), directory);
    }
  }

  return directories;
}

function pathSegments(raw: string, currentDirectory: TerminalDirectory, emptyPath: "current" | "home"): string[] | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return emptyPath === "home" ? [] : currentSegments(currentDirectory);
  }

  const normalizedSeparators = trimmed.replace(/\/{2,}/g, "/");
  const lowerPath = normalizedSeparators.toLowerCase();
  const lowerShellRoot = SHELL_PATH_ROOT.toLowerCase();
  let remainder = normalizedSeparators;
  let segments: string[];

  if (lowerPath === "~" || lowerPath === "/" || lowerPath === lowerShellRoot) {
    return [];
  }

  if (lowerPath.startsWith("~/")) {
    segments = [];
    remainder = normalizedSeparators.slice(2);
  } else if (lowerPath.startsWith(`${lowerShellRoot}/`)) {
    segments = [];
    remainder = normalizedSeparators.slice(SHELL_PATH_ROOT.length + 1);
  } else if (normalizedSeparators.startsWith("/")) {
    return null;
  } else {
    segments = currentSegments(currentDirectory);
  }

  for (const rawSegment of remainder.split("/")) {
    const segment = rawSegment.trim();
    if (!segment || segment === ".") {
      continue;
    }
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  return segments;
}

export function formatPrompt(directory: TerminalDirectory, host: string): string {
  const shellLocation = directory ? `~/${directory}` : "~";
  return `${host}:${shellLocation}$`;
}

export function formatShellPath(directory: TerminalDirectory): string {
  return directory ? `${SHELL_PATH_ROOT}/${directory}` : SHELL_PATH_ROOT;
}

export function resolveTerminalPath(
  raw: string,
  currentDirectory: TerminalDirectory,
  knownFiles: readonly string[],
  emptyPath: "current" | "home" = "current"
): TerminalPathResult {
  const segments = pathSegments(raw, currentDirectory, emptyPath);
  if (segments === null) {
    return { kind: "missing", path: raw.trim() };
  }

  const requestedPath = segments.join("/");
  const directory = directoryMapFor(knownFiles).get(requestedPath.toLowerCase());
  if (directory !== undefined) {
    return { kind: "directory", directory, path: directory };
  }

  const normalizedFiles = new Map(knownFiles.map((filePath) => [filePath.toLowerCase(), filePath]));
  const matchedFile = normalizedFiles.get(requestedPath.toLowerCase());
  if (matchedFile) {
    return {
      kind: "file",
      path: matchedFile,
      label: matchedFile.split("/").at(-1) ?? matchedFile
    };
  }

  return { kind: "missing", path: requestedPath };
}

export function listTerminalDirectory(
  directory: TerminalDirectory,
  knownFiles: readonly string[]
): TerminalDirectoryEntry[] {
  const canonicalDirectory = directoryMapFor(knownFiles).get(directory.toLowerCase());
  if (canonicalDirectory === undefined) {
    return [];
  }

  const prefix = canonicalDirectory ? `${canonicalDirectory}/` : "";
  const lowerPrefix = prefix.toLowerCase();
  const entries = new Map<string, TerminalDirectoryEntry>();

  for (const filePath of knownFiles) {
    if (lowerPrefix && !filePath.toLowerCase().startsWith(lowerPrefix)) {
      continue;
    }

    const remainder = filePath.slice(prefix.length);
    if (!remainder) {
      continue;
    }

    const separatorIndex = remainder.indexOf("/");
    const isDirectory = separatorIndex >= 0;
    const name = isDirectory ? remainder.slice(0, separatorIndex) : remainder;
    const path = prefix ? `${prefix}${name}` : name;
    const key = `${isDirectory ? "directory" : "file"}:${name.toLowerCase()}`;

    if (!entries.has(key)) {
      entries.set(key, {
        kind: isDirectory ? "directory" : "file",
        name,
        path
      });
    }
  }

  return Array.from(entries.values()).sort((left, right) => {
    if (left.kind !== right.kind) {
      return left.kind === "directory" ? -1 : 1;
    }
    return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
  });
}

export function executeNavigationCommand(
  command: "ls" | "cd" | "cat" | "pwd",
  argument: string,
  currentDirectory: TerminalDirectory,
  knownFiles: readonly string[]
): NavigationCommandResult {
  if (command === "pwd") {
    return { kind: "pwd", path: formatShellPath(currentDirectory) };
  }

  if (command === "cat" && !argument.trim()) {
    return { kind: "error", code: "usage", target: "" };
  }

  const emptyPath = command === "cd" ? "home" : "current";
  const target = resolveTerminalPath(argument, currentDirectory, knownFiles, emptyPath);

  if (command === "cd") {
    if (target.kind === "file") {
      return { kind: "error", code: "not-a-directory", target: argument };
    }
    if (target.kind === "missing") {
      return { kind: "error", code: "path-not-found", target: argument };
    }
    return { kind: "directory", directory: target.directory, nextDirectory: target.directory };
  }

  if (command === "ls") {
    if (target.kind === "missing") {
      return { kind: "error", code: "path-not-found", target: argument };
    }
    if (target.kind === "file") {
      return target;
    }
    return { kind: "directory", directory: target.directory };
  }

  if (target.kind === "directory") {
    return { kind: "error", code: "is-a-directory", target: argument };
  }
  if (target.kind === "missing") {
    return { kind: "error", code: "file-not-found", target: argument };
  }
  return target;
}
