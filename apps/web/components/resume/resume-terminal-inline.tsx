"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  EXTRA_SECTION_ORDER,
  MAIN_SECTION_ORDER,
  RESUME_AWARDS,
  RESUME_CERTIFICATIONS,
  RESUME_EDUCATION,
  RESUME_EXPERIENCE_ROLES,
  RESUME_LEADERSHIP,
  RESUME_PDF_HREF,
  RESUME_PROJECTS,
  RESUME_PROMPT_HOST,
  RESUME_SECTION_TITLES,
  RESUME_SKILL_GROUPS,
  RESUME_WHOAMI_ROWS,
  SECTION_RENDER_ORDER,
  type ResumeSectionId,
  type ResumeWhoAmIRow
} from "./resume-terminal-data";
import {
  executeNavigationCommand,
  formatPrompt,
  listTerminalDirectory,
  type TerminalDirectory
} from "./resume-terminal-engine";

type CommandCategory = "resume" | "navigation" | "utility" | "extras";

type CommandId =
  | "help"
  | "whoami"
  | "education"
  | "experience"
  | "leadership"
  | "skills"
  | "certifications"
  | "projects"
  | "awards"
  | "all"
  | "clear"
  | "history"
  | "download"
  | "ls"
  | "pwd"
  | "cd"
  | "cat"
  | "sudo"
  | "vim"
  | "emacs"
  | "hack"
  | "coffee"
  | "joke"
  | "debug"
  | "exit";

type DirectoryItem = {
  label: string;
  command: string;
};

type TranscriptBlock =
  | { type: "message"; text: string; tone?: "default" | "muted" | "accent" | "error" }
  | { type: "section"; sectionId: ResumeSectionId }
  | { type: "help" }
  | { type: "history"; commands: string[] }
  | { type: "directory"; title?: string; items: readonly DirectoryItem[] }
  | { type: "download" };

type TranscriptEntry = {
  id: string;
  command?: string;
  promptDirectory?: TerminalDirectory;
  blocks: TranscriptBlock[];
};

type CommandDefinition = {
  id: CommandId;
  label: string;
  description: string;
  category: CommandCategory;
  aliases?: string[];
  visibleAliases?: string[];
  showInHelp?: boolean;
};

type ParsedCommand = {
  definition: CommandDefinition | null;
  argument: string;
};

type CommandExecution =
  | { kind: "clear" }
  | { kind: "blocks"; blocks: TranscriptBlock[]; nextDirectory?: TerminalDirectory };

type CommandContext = {
  history: string[];
  transcriptCount: number;
  currentDirectory: TerminalDirectory;
};

type AutocompleteResult =
  | { kind: "none" }
  | { kind: "replace"; value: string }
  | { kind: "suggest"; suggestions: string[] };

const EXPERIENCE_ROLE_FILES = [
  "2025-puffin-pulsed-power-laboratory.md",
  "2025-imperial-college-london.md",
  "2024-laboratory-of-plasma-studies.md",
  "2023-general-dynamics-electric-boat.md"
] as const;

const LEADERSHIP_ROLE_FILES = [
  "cornell-outdoor-education.md",
  "physics-learning-strategies-center.md"
] as const;

const PATH_AUTOCOMPLETE_COMMANDS = ["cd", "ls", "cat", "open"] as const;

const KNOWN_FILE_PATHS = [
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
  ...EXPERIENCE_ROLE_FILES.map((fileName) => `experience/${fileName}`),
  "leadership/index.md",
  ...LEADERSHIP_ROLE_FILES.map((fileName) => `leadership/${fileName}`),
  "projects/index.md",
  ...RESUME_PROJECTS.map((project) => `projects/${project.file}`)
] as const;

const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  {
    id: "help",
    label: "help",
    description: "List all available commands.",
    category: "utility",
    aliases: ["?"],
    visibleAliases: ["?"]
  },
  {
    id: "whoami",
    label: "whoami",
    description: "Print the full Who I Am section.",
    category: "resume",
    aliases: ["who"],
    visibleAliases: ["who"]
  },
  {
    id: "education",
    label: "education",
    description: "Print the full Education section.",
    category: "resume",
    aliases: ["edu"],
    visibleAliases: ["edu"]
  },
  {
    id: "experience",
    label: "experience",
    description: "Print the full Experience section.",
    category: "resume",
    aliases: ["exp"],
    visibleAliases: ["exp"]
  },
  {
    id: "skills",
    label: "skills",
    description: "Print the full Skills section.",
    category: "resume",
    aliases: ["skill", "cat skills", "cat skills.txt"],
    visibleAliases: ["skill", "cat skills.txt"]
  },
  {
    id: "leadership",
    label: "leadership",
    description: "Print leadership and extracurricular experience.",
    category: "resume"
  },
  {
    id: "certifications",
    label: "certifications",
    description: "Print current résumé certifications.",
    category: "resume",
    aliases: ["certs", "cat certifications.txt"],
    visibleAliases: ["certs", "cat certifications.txt"]
  },
  {
    id: "projects",
    label: "projects",
    description: "Print the full Projects section.",
    category: "resume",
    aliases: ["project", "proj"],
    visibleAliases: ["proj"]
  },
  {
    id: "awards",
    label: "awards",
    description: "Print the Awards section from the current resume page.",
    category: "resume",
    aliases: ["award", "cat awards", "cat awards.txt"],
    visibleAliases: ["award", "cat awards.txt"]
  },
  {
    id: "all",
    label: "all",
    description: "Print the complete terminal résumé in order.",
    category: "resume",
    aliases: ["resume"],
    visibleAliases: ["resume", "cat resume.txt"]
  },
  {
    id: "ls",
    label: "ls",
    description: "List the current path or a target directory.",
    category: "navigation",
    visibleAliases: ["ls projects/"]
  },
  {
    id: "cd",
    label: "cd",
    description: "Move through the displayed folder hierarchy, .., and ~.",
    category: "navigation",
    visibleAliases: ["cd experience", "cd .."]
  },
  {
    id: "cat",
    label: "cat",
    description: "Open a file from the current path without leaving the terminal.",
    category: "navigation",
    visibleAliases: ["cat skills.txt", "cat index.md"]
  },
  {
    id: "pwd",
    label: "pwd",
    description: "Print the current working directory.",
    category: "navigation"
  },
  {
    id: "download",
    label: "download",
    description: "Show the direct link to the PDF resume.",
    category: "utility",
    aliases: ["pdf", "open pdf", "open resume.pdf"],
    visibleAliases: ["pdf", "open Resume.pdf"]
  },
  {
    id: "clear",
    label: "clear",
    description: "Clear the terminal output and keep the prompt ready.",
    category: "utility",
    aliases: ["cls"],
    visibleAliases: ["cls"]
  },
  {
    id: "history",
    label: "history",
    description: "Show the commands entered in this session.",
    category: "utility"
  },
  {
    id: "sudo",
    label: "sudo",
    description: "Absolutely not.",
    category: "extras"
  },
  {
    id: "vim",
    label: "vim",
    description: "Respectfully decline a full-screen editing session.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "emacs",
    label: "emacs",
    description: "Acknowledge the other camp.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "hack",
    label: "hack",
    description: "Do not become a plot point.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "coffee",
    label: "coffee",
    description: "Check the beverage subsystem.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "joke",
    label: "joke",
    description: "Print one tasteful lab-adjacent joke.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "debug",
    label: "debug",
    description: "Show a small terminal diagnostic readout.",
    category: "extras",
    showInHelp: false
  },
  {
    id: "exit",
    label: "exit",
    description: "Try to leave the shell.",
    category: "extras",
    showInHelp: false
  }
] as const;

const HELP_GROUPS = {
  resume: COMMAND_DEFINITIONS.filter((command) => command.category === "resume" && command.showInHelp !== false),
  navigation: COMMAND_DEFINITIONS.filter(
    (command) => command.category === "navigation" && command.showInHelp !== false
  ),
  utility: COMMAND_DEFINITIONS.filter((command) => command.category === "utility" && command.showInHelp !== false),
  extras: COMMAND_DEFINITIONS.filter((command) => command.category === "extras" && command.showInHelp !== false)
} as const;

let entryCounter = 0;

function nextEntryId(): string {
  entryCounter += 1;
  return `resume-terminal-entry-${entryCounter}`;
}

function normalizeCommand(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}

function renderCommandLabel(definition: CommandDefinition): string {
  const aliases = definition.visibleAliases ?? [];
  return aliases.length > 0 ? `${definition.label} (${aliases.join(", ")})` : definition.label;
}

function directoryItemsFor(directory: TerminalDirectory): readonly DirectoryItem[] {
  const parentItem: DirectoryItem[] = directory ? [{ label: "../", command: "cd .." }] : [];
  const childItems = listTerminalDirectory(directory, KNOWN_FILE_PATHS).map((entry): DirectoryItem => {
    if (entry.kind === "directory") {
      return { label: `${entry.name}/`, command: `cd ${entry.name}` };
    }

    const command = entry.name.toLowerCase() === "resume.pdf" ? `open ${entry.name}` : `cat ${entry.name}`;
    return { label: entry.name, command };
  });

  return [...parentItem, ...childItems];
}

function directoryLabel(directory: TerminalDirectory): string {
  return directory ? `~/${directory}` : "~";
}

function TerminalPrompt({ directory }: { directory: TerminalDirectory }) {
  return (
    <span
      className="resume-terminal-prompt"
      aria-label={formatPrompt(directory, RESUME_PROMPT_HOST)}
      title={formatPrompt(directory, RESUME_PROMPT_HOST)}
    >
      <span className="resume-terminal-prompt-mark" aria-hidden="true">
        ➜
      </span>
      <span className="resume-terminal-prompt-path" aria-hidden="true">
        {directoryLabel(directory)}
      </span>
    </span>
  );
}

function createWelcomeEntry(): TranscriptEntry {
  return {
    id: "welcome",
    blocks: [
      {
        type: "message",
        tone: "muted",
        text: "Last login: now on davidmcqueston.com\nType `help` to see commands or `ls` to browse."
      }
    ]
  };
}

function resolveStaticCommand(raw: string): CommandDefinition | null {
  const normalized = normalizeCommand(raw);
  if (!normalized) {
    return null;
  }

  for (const definition of COMMAND_DEFINITIONS) {
    if (definition.label === normalized) {
      return definition;
    }

    if (definition.aliases?.some((alias) => alias === normalized)) {
      return definition;
    }
  }

  return null;
}

function parseCommand(raw: string): ParsedCommand {
  const trimmed = raw.trim();
  const normalized = normalizeCommand(trimmed);
  for (const commandName of ["ls", "cd", "cat"] as const) {
    if (normalized === commandName || normalized.startsWith(`${commandName} `)) {
      const definition = COMMAND_DEFINITIONS.find((command) => command.id === commandName) ?? null;
      return {
        definition,
        argument: trimmed.slice(commandName.length).trim()
      };
    }
  }

  const staticMatch = resolveStaticCommand(trimmed);
  if (staticMatch) {
    return { definition: staticMatch, argument: "" };
  }

  return { definition: null, argument: "" };
}

function uniquePreservingOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(value);
  }

  return result;
}

function longestCommonPrefix(values: string[]): string {
  if (values.length === 0) {
    return "";
  }

  const lowered = values.map((value) => value.toLowerCase());
  let prefixLength = lowered[0]?.length ?? 0;

  for (let index = 1; index < lowered.length; index += 1) {
    while (
      prefixLength > 0 &&
      lowered[0]?.slice(0, prefixLength) !== lowered[index]?.slice(0, prefixLength)
    ) {
      prefixLength -= 1;
    }
  }

  return values[0]?.slice(0, prefixLength) ?? "";
}

function commandCompletionOptions(): string[] {
  return uniquePreservingOrder(
    COMMAND_DEFINITIONS.flatMap((command) => [
      command.label,
      ...(command.aliases?.filter((alias) => !alias.includes(" ")) ?? [])
    ])
  );
}

function pathCompletionCandidates(commandName: string, currentDirectory: TerminalDirectory): string[] {
  if (commandName === "cd") {
    const directories = directoryItemsFor(currentDirectory)
      .filter((item) => item.label.endsWith("/"))
      .map((item) => item.label);
    return uniquePreservingOrder([...directories, "~/"]);
  }

  if (commandName === "open") {
    return directoryItemsFor(currentDirectory)
      .filter((item) => item.label.toLowerCase().endsWith(".pdf"))
      .map((item) => item.label);
  }

  if (commandName === "ls") {
    return directoryItemsFor(currentDirectory).map((item) => item.label);
  }

  if (commandName === "cat") {
    return directoryItemsFor(currentDirectory)
      .filter((item) => item.label !== "../" && !item.label.endsWith("/"))
      .map((item) => item.label);
  }

  return [];
}

function autocompleteInput(raw: string, currentDirectory: TerminalDirectory): AutocompleteResult {
  const trimmedStart = raw.trimStart();
  if (!trimmedStart) {
    return { kind: "none" };
  }

  const parts = trimmedStart.split(/\s+/);
  const hasTrailingSpace = /\s$/.test(raw);
  const firstToken = parts[0] ?? "";
  const lowerFirstToken = firstToken.toLowerCase();

  const shouldCompleteArgument =
    PATH_AUTOCOMPLETE_COMMANDS.includes(lowerFirstToken as (typeof PATH_AUTOCOMPLETE_COMMANDS)[number]) &&
    (parts.length > 1 || hasTrailingSpace);

  if (!shouldCompleteArgument) {
    const matches = commandCompletionOptions().filter((option) =>
      option.toLowerCase().startsWith(lowerFirstToken)
    );

    if (matches.length === 0) {
      return { kind: "none" };
    }

    if (matches.length === 1) {
      const match = matches[0] ?? firstToken;
      if (match.toLowerCase() === lowerFirstToken) {
        return hasTrailingSpace ? { kind: "none" } : { kind: "replace", value: `${match} ` };
      }
      return { kind: "replace", value: `${match} ` };
    }

    const prefix = longestCommonPrefix(matches);
    if (prefix && prefix.length > firstToken.length) {
      return { kind: "replace", value: prefix };
    }

    return { kind: "suggest", suggestions: matches.sort((a, b) => a.localeCompare(b)) };
  }

  const argumentRaw = hasTrailingSpace ? "" : parts.slice(1).join(" ");
  const matches = pathCompletionCandidates(lowerFirstToken, currentDirectory).filter((candidate) =>
    candidate.toLowerCase().startsWith(argumentRaw.toLowerCase())
  );

  if (matches.length === 0) {
    return { kind: "none" };
  }

  if (matches.length === 1) {
    return { kind: "replace", value: `${firstToken} ${matches[0]}` };
  }

  const prefix = longestCommonPrefix(matches);
  if (prefix && prefix.length > argumentRaw.length) {
    return { kind: "replace", value: `${firstToken} ${prefix}` };
  }

  return { kind: "suggest", suggestions: matches.sort((a, b) => a.localeCompare(b)) };
}

function catMessageForExperienceRole(index: number): string {
  const role = RESUME_EXPERIENCE_ROLES[index];
  if (!role) {
    return "No matching experience file found.";
  }

  return [
    `${role.title} (${role.dates})`,
    ...role.bullets.map((bullet) => `- ${bullet}`)
  ].join("\n");
}

function catMessageForProjectFile(fileName: string): string | null {
  const project = RESUME_PROJECTS.find((item) => item.file.toLowerCase() === fileName.toLowerCase());
  if (!project) {
    return null;
  }

  return `${project.file}\n# ${project.note}`;
}

function catMessageForCoursework(): string {
  const undergraduate = RESUME_EDUCATION.find((entry) => entry.directory === "Cornell_University");
  if (!undergraduate) {
    return "No coursework file found.";
  }

  return [
    "physics course highlights",
    ...(undergraduate.physicsHighlights ?? []).map((line) => `- ${line}`),
    "",
    "computing course highlights",
    ...(undergraduate.computingHighlights ?? []).map((line) => `- ${line}`)
  ].join("\n");
}

function catBlocksForPath(filePath: string): TranscriptBlock[] | null {
  const normalized = filePath.toLowerCase();

  if (normalized === "whoami") {
    return [{ type: "section", sectionId: "whoami" }];
  }
  if (normalized === "skills.txt") {
    return [{ type: "section", sectionId: "skills" }];
  }
  if (normalized === "awards.txt") {
    return [{ type: "section", sectionId: "awards" }];
  }
  if (normalized === "resume.txt") {
    return SECTION_RENDER_ORDER.map((sectionId) => ({ type: "section", sectionId }));
  }
  if (normalized === "resume.pdf") {
    return [{ type: "download" }];
  }

  if (normalized === "education/index.md") {
    return [{ type: "section", sectionId: "education" }];
  }
  if (normalized === "experience/index.md") {
    return [{ type: "section", sectionId: "experience" }];
  }
  if (normalized === "projects/index.md") {
    return [{ type: "section", sectionId: "projects" }];
  }
  if (normalized === "certifications.txt") {
    return [{ type: "section", sectionId: "certifications" }];
  }
  if (normalized === "education/cornell_tech/degree.txt") {
    const school = RESUME_EDUCATION[0];
    return [{ type: "message", text: `${school.degree}\n${school.institution}\n${school.completion}` }];
  }
  if (normalized === "education/cornell_university/degree.txt") {
    const school = RESUME_EDUCATION[1];
    return [{ type: "message", text: `${school.degree}\n${school.institution}\n${school.completion}\nGPA: ${school.gpa}` }];
  }
  if (normalized === "education/cornell_university/coursework.txt") {
    return [{ type: "message", text: catMessageForCoursework() }];
  }

  for (const [index, fileName] of EXPERIENCE_ROLE_FILES.entries()) {
    if (normalized === `experience/${fileName.toLowerCase()}`) {
      return [{ type: "message", text: catMessageForExperienceRole(index) }];
    }
  }

  if (normalized === "leadership/index.md") {
    return [{ type: "section", sectionId: "leadership" }];
  }
  for (const [index, fileName] of LEADERSHIP_ROLE_FILES.entries()) {
    if (normalized === `leadership/${fileName.toLowerCase()}`) {
      const item = RESUME_LEADERSHIP[index];
      return [{ type: "message", text: `${item.organization} — ${item.role} (${item.dates})\n- ${item.note}` }];
    }
  }

  for (const project of RESUME_PROJECTS) {
    if (normalized === `projects/${project.file.toLowerCase()}`) {
      return [{ type: "message", text: catMessageForProjectFile(project.file) ?? "" }];
    }
  }

  return null;
}

function executeCommand(parsed: ParsedCommand, context: CommandContext): CommandExecution {
  const { definition, argument } = parsed;

  if (!definition) {
    return {
      kind: "blocks",
      blocks: [
        {
          type: "message",
          tone: "error",
          text: "Command not found. Type `help` to see available commands."
        }
      ]
    };
  }

  switch (definition.id) {
    case "help":
      return { kind: "blocks", blocks: [{ type: "help" }] };
    case "whoami":
    case "education":
    case "experience":
    case "leadership":
    case "skills":
    case "certifications":
    case "projects":
    case "awards":
      return { kind: "blocks", blocks: [{ type: "section", sectionId: definition.id }] };
    case "all":
      return {
        kind: "blocks",
        blocks: SECTION_RENDER_ORDER.map((sectionId) => ({ type: "section", sectionId }))
      };
    case "download":
      return { kind: "blocks", blocks: [{ type: "download" }] };
    case "clear":
      return { kind: "clear" };
    case "history":
      return {
        kind: "blocks",
        blocks: [{ type: "history", commands: context.history }]
      };
    case "ls": {
      const result = executeNavigationCommand("ls", argument, context.currentDirectory, KNOWN_FILE_PATHS);
      if (result.kind === "error") {
        return {
          kind: "blocks",
          blocks: [{ type: "message", tone: "error", text: `Path not found: ${argument}` }]
        };
      }
      if (result.kind === "file") {
        return {
          kind: "blocks",
          blocks: [{ type: "message", text: result.label }]
        };
      }
      if (result.kind !== "directory") {
        return { kind: "blocks", blocks: [] };
      }
      return {
        kind: "blocks",
        blocks: [
          {
            type: "directory",
            items: directoryItemsFor(result.directory)
          }
        ]
      };
    }
    case "cd": {
      const result = executeNavigationCommand("cd", argument, context.currentDirectory, KNOWN_FILE_PATHS);
      if (result.kind === "error") {
        const errorText = result.code === "not-a-directory" ? `Not a directory: ${argument}` : `Directory not found: ${argument}`;
        return {
          kind: "blocks",
          blocks: [{ type: "message", tone: "error", text: errorText }]
        };
      }
      if (result.kind !== "directory" || result.nextDirectory === undefined) {
        return { kind: "blocks", blocks: [] };
      }
      return {
        kind: "blocks",
        nextDirectory: result.nextDirectory,
        blocks: []
      };
    }
    case "cat": {
      const result = executeNavigationCommand("cat", argument, context.currentDirectory, KNOWN_FILE_PATHS);
      if (result.kind === "error") {
        const errorText =
          result.code === "usage"
            ? "Usage: cat <file>"
            : result.code === "is-a-directory"
              ? `Is a directory: ${argument}`
              : `File not found: ${argument}`;
        return {
          kind: "blocks",
          blocks: [{ type: "message", tone: "error", text: errorText }]
        };
      }
      if (result.kind !== "file") {
        return { kind: "blocks", blocks: [] };
      }
      const blocks = catBlocksForPath(result.path);
      if (!blocks) {
        return { kind: "blocks", blocks: [{ type: "message", tone: "error", text: `File not found: ${argument}` }] };
      }
      return { kind: "blocks", blocks };
    }
    case "pwd": {
      const result = executeNavigationCommand("pwd", "", context.currentDirectory, KNOWN_FILE_PATHS);
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: result.kind === "pwd" ? result.path : "" }]
      };
    }
    case "sudo":
      return {
        kind: "blocks",
        blocks: [{ type: "message", tone: "accent", text: "Oh you sly dog! Don't you do that, you!" }]
      };
    case "vim":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "Opening vim... just kidding. Type `help` when you want something useful." }]
      };
    case "emacs":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "Launching emacs... estimated startup time exceeds this session." }]
      };
    case "hack":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "Nice try. The only thing exposed here is the résumé." }]
      };
    case "coffee":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "Coffee status: critical path dependency acknowledged." }]
      };
    case "joke":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "I asked the plasma to stay confined. It said it needed more space." }]
      };
    case "debug":
      return {
        kind: "blocks",
        blocks: [
          {
            type: "message",
            text: [
              "mode: interactive",
              `cwd: ${directoryLabel(context.currentDirectory)}`,
              `history_entries: ${context.history.length}`,
              `transcript_entries: ${context.transcriptCount}`,
              `main_sections: ${MAIN_SECTION_ORDER.length}`,
              `extra_sections: ${EXTRA_SECTION_ORDER.length}`,
              "content_source: resume-terminal-data.ts"
            ].join("\n")
          }
        ]
      };
    case "exit":
      return {
        kind: "blocks",
        blocks: [{ type: "message", text: "Session persisted. Type `help` whenever you're ready for the next command." }]
      };
  }
}

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-3 border-y border-[color:var(--accent)]/45 py-2 text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-[color:var(--accent)]">
      <span className="shrink-0">═══</span>
      <span className="shrink-0">{title}</span>
      <span className="h-px flex-1 bg-[color:var(--accent)]/35" aria-hidden="true" />
    </div>
  );
}

function renderWhoAmIRowValue(value: ResumeWhoAmIRow["value"]) {
  if (typeof value === "string") {
    return <span className="font-semibold text-text">{value}</span>;
  }

  return (
    <a
      href={value.href}
      target="_blank"
      rel="noreferrer"
      className="font-semibold text-text underline decoration-[color:var(--accent)]/55 underline-offset-4 transition hover:text-[color:var(--accent)]"
    >
      {value.label}
    </a>
  );
}

function ResumeSection({ sectionId }: { sectionId: ResumeSectionId }) {
  switch (sectionId) {
    case "whoami":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.whoami} />
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(92px,auto),1fr]">
            {RESUME_WHOAMI_ROWS.map((row) => (
              <div key={row.label} className="contents">
                <p className="text-[color:var(--muted)]">{row.label}:</p>
                <p>{renderWhoAmIRowValue(row.value)}</p>
              </div>
            ))}
          </div>
        </section>
      );
    case "skills":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.skills} />
          <div className="space-y-3">
            {RESUME_SKILL_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="text-[color:var(--text-soft)]">## {group.heading}</p>
                <p>{group.text}</p>
              </div>
            ))}
          </div>
        </section>
      );
    case "experience":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.experience} />
          <div className="space-y-4">
            {RESUME_EXPERIENCE_ROLES.map((role, index) => (
              <div key={`${role.title}-${role.dates}`} className="space-y-3">
                <article className="border-l border-[color:var(--accent)]/40 pl-4">
                  <div className="space-y-1 md:flex md:items-start md:justify-between md:gap-6 md:space-y-0">
                    <p className="font-semibold text-text">{role.title}</p>
                    <p className="text-[color:var(--muted)] md:text-right">({role.dates})</p>
                  </div>
                  <div className="mt-3 space-y-2">
                    {role.bullets.map((bullet) => (
                      <p key={bullet} className="pl-4 -indent-4">
                        › {bullet}
                      </p>
                    ))}
                  </div>
                </article>
                {index < RESUME_EXPERIENCE_ROLES.length - 1 ? (
                  <p className="text-center tracking-[0.35em] text-[color:var(--text-soft)]">....</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      );
    case "leadership":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.leadership} />
          <div className="space-y-4">
            {RESUME_LEADERSHIP.map((item) => (
              <article key={item.organization} className="space-y-1">
                <div className="md:flex md:items-start md:justify-between md:gap-6">
                  <p className="font-semibold text-text">{item.organization} — {item.role}</p>
                  <p className="text-[color:var(--muted)] md:text-right">({item.dates})</p>
                </div>
                <p>› {item.note}</p>
              </article>
            ))}
          </div>
        </section>
      );
    case "education":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.education} />
          <div className="space-y-4">
            {RESUME_EDUCATION.map((entry) => (
              <div key={entry.directory} className="space-y-1">
                <p>drwxr-xr-x {entry.directory}/</p>
                <p>├── <span className="font-semibold text-text">degree</span>: {entry.degree}</p>
                <p>├── <span className="font-semibold text-text">institution</span>: {entry.institution}</p>
                <p>├── <span className="font-semibold text-text">completion</span>: {entry.completion}</p>
                {entry.gpa ? <p>└── <span className="font-semibold text-text">gpa</span>: {entry.gpa}</p> : null}
              </div>
            ))}
          </div>
        </section>
      );
    case "certifications":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.certifications} />
          <div className="space-y-1">
            {RESUME_CERTIFICATIONS.map((certification) => (
              <p key={certification}>- {certification}</p>
            ))}
          </div>
        </section>
      );
    case "projects":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.projects} />
          <div className="space-y-2">
            {RESUME_PROJECTS.map((project) => (
              <p key={project.file} className="space-y-1 md:flex md:gap-3">
                <span className="font-semibold text-text">{project.file}</span>
                <span className="text-[color:var(--text-soft)]"># {project.note}</span>
              </p>
            ))}
          </div>
        </section>
      );
    case "awards":
      return (
        <section className="space-y-4">
          <SectionHeading title={RESUME_SECTION_TITLES.awards} />
          <div className="space-y-1">
            {RESUME_AWARDS.map((award) => (
              <p key={`${award.year}-${award.text}`}>
                <span className="inline-block min-w-[5ch] text-[color:var(--muted)]">{award.year}</span>
                {award.text}
              </p>
            ))}
          </div>
        </section>
      );
  }
}

function MessageBlock({ text, tone = "default" }: { text: string; tone?: "default" | "muted" | "accent" | "error" }) {
  const toneClass =
    tone === "muted"
      ? "text-[color:var(--muted)]"
      : tone === "accent"
        ? "text-[color:var(--accent)]"
        : tone === "error"
          ? "text-[color:var(--cta)]"
          : "text-text";

  return <p className={`whitespace-pre-wrap ${toneClass}`}>{text}</p>;
}

function HelpBlock() {
  return (
    <div className="space-y-5">
      {([
        ["resume", "Resume Commands"],
        ["navigation", "Navigation"],
        ["utility", "Utilities"],
        ["extras", "Extras"]
      ] as const).map(([key, title]) => {
        const commands = HELP_GROUPS[key];
        return (
          <section key={key} className="space-y-3">
            <SectionHeading title={title} />
            <div className="space-y-3">
              {commands.map((command) => (
                <div key={command.id} className="grid gap-1 md:grid-cols-[minmax(280px,auto),1fr] md:gap-4">
                  <p className="text-text">
                    <span className="font-semibold">{renderCommandLabel(command)}</span>
                  </p>
                  <p className="text-[color:var(--muted)]">{command.description}</p>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function HistoryBlock({ commands }: { commands: string[] }) {
  return (
    <div className="space-y-2">
      {commands.length === 0 ? (
        <MessageBlock text="No commands in history yet." tone="muted" />
      ) : (
        <ol className="space-y-1">
          {commands.map((command, index) => (
            <li key={`${command}-${index}`} className="whitespace-pre-wrap">
              <span className="mr-4 inline-block min-w-[3ch] text-[color:var(--muted)]">{index + 1}</span>
              <span>{command}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function DownloadBlock() {
  return (
    <p>
      Resume PDF:{" "}
      <a
        href={RESUME_PDF_HREF}
        download
        className="font-semibold text-text underline decoration-[color:var(--accent)]/55 underline-offset-4 transition hover:text-[color:var(--accent)]"
      >
        {RESUME_PDF_HREF}
      </a>
    </p>
  );
}

function DirectoryBlock({
  title,
  items,
  onRunCommand
}: {
  title?: string;
  items: readonly DirectoryItem[];
  onRunCommand: (command: string) => void;
}) {
  const itemsView = (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {items.map((item) => (
        <button
          key={`${item.label}-${item.command}`}
          type="button"
          onClick={() => onRunCommand(item.command)}
          className={`resume-terminal-directory-item px-1 py-0.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-2)]/55 ${
            item.command.startsWith("cd ") ? "font-semibold text-[color:var(--accent-2)]" : "text-text"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  if (!title) {
    return itemsView;
  }

  return (
    <div className="space-y-2">
      <p className="text-[color:var(--muted)]">{title}</p>
      {itemsView}
    </div>
  );
}

function TranscriptBlockView({
  block,
  onRunCommand
}: {
  block: TranscriptBlock;
  onRunCommand: (command: string) => void;
}) {
  switch (block.type) {
    case "message":
      return <MessageBlock text={block.text} tone={block.tone} />;
    case "section":
      return <ResumeSection sectionId={block.sectionId} />;
    case "help":
      return <HelpBlock />;
    case "history":
      return <HistoryBlock commands={block.commands} />;
    case "download":
      return <DownloadBlock />;
    case "directory":
      return <DirectoryBlock title={block.title} items={block.items} onRunCommand={onRunCommand} />;
  }
}

export function ResumeTerminalInline({ autoFocus = true }: { autoFocus?: boolean }) {
  const [entries, setEntries] = useState<TranscriptEntry[]>([createWelcomeEntry()]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [draftBeforeHistory, setDraftBeforeHistory] = useState("");
  const [currentDirectory, setCurrentDirectory] = useState<TerminalDirectory>("");
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastAutocompleteRef = useRef<{ rawInput: string; suggestionsKey: string } | null>(null);

  const terminalFont = useMemo(
    () => ({
      fontFamily:
        'var(--font-mono), "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace'
    }),
    []
  );

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }, [entries]);

  const setInputAndMoveCaretToEnd = (value: string) => {
    setInput(value);
    requestAnimationFrame(() => {
      const element = inputRef.current;
      if (!element) return;
      const cursor = value.length;
      element.setSelectionRange(cursor, cursor);
    });
  };

  const submitCommand = (rawCommand: string) => {
    const trimmed = rawCommand.trim();
    if (!trimmed) return;

    const promptDirectory = currentDirectory;
    const nextHistory = [...history, trimmed];
    setHistory(nextHistory);
    setHistoryIndex(null);
    setDraftBeforeHistory("");
    setInput("");
    lastAutocompleteRef.current = null;

    const result = executeCommand(parseCommand(trimmed), {
      history: nextHistory,
      transcriptCount: entries.length + 1,
      currentDirectory: promptDirectory
    });

    if (result.kind === "clear") {
      setEntries([]);
      return;
    }

    if (result.nextDirectory !== undefined) {
      setCurrentDirectory(result.nextDirectory);
    }

    setEntries((current) => [
      ...current,
      {
        id: nextEntryId(),
        command: trimmed,
        promptDirectory,
        blocks: result.blocks
      }
    ]);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitCommand(input);
      return;
    }

    if (event.key === "Tab") {
      const element = inputRef.current;
      const selectionStart = element?.selectionStart ?? input.length;
      const selectionEnd = element?.selectionEnd ?? input.length;
      if (selectionStart !== input.length || selectionEnd !== input.length) {
        return;
      }

      event.preventDefault();
      const result = autocompleteInput(input, currentDirectory);
      if (result.kind === "none") {
        lastAutocompleteRef.current = null;
        return;
      }

      if (result.kind === "replace") {
        lastAutocompleteRef.current = null;
        if (result.value !== input) {
          setInputAndMoveCaretToEnd(result.value);
        }
        return;
      }

      const suggestionsKey = result.suggestions.join("\u0000");
      const lastCompletion = lastAutocompleteRef.current;
      if (lastCompletion?.rawInput === input && lastCompletion.suggestionsKey === suggestionsKey) {
        setEntries((current) => [
          ...current,
          {
            id: nextEntryId(),
            blocks: [
              {
                type: "message",
                tone: "muted",
                text: result.suggestions.join("   ")
              }
            ]
          }
        ]);
        lastAutocompleteRef.current = null;
        return;
      }

      lastAutocompleteRef.current = {
        rawInput: input,
        suggestionsKey
      };
      return;
    }

    if (event.key === "ArrowUp") {
      if (history.length === 0) return;
      event.preventDefault();
      lastAutocompleteRef.current = null;

      if (historyIndex === null) {
        setDraftBeforeHistory(input);
        setHistoryIndex(history.length - 1);
        setInput(history[history.length - 1] ?? "");
        return;
      }

      if (historyIndex > 0) {
        const nextIndex = historyIndex - 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex] ?? "");
      }
      return;
    }

    if (event.key === "ArrowDown") {
      if (historyIndex === null) return;
      event.preventDefault();
      lastAutocompleteRef.current = null;

      if (historyIndex < history.length - 1) {
        const nextIndex = historyIndex + 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex] ?? "");
      } else {
        setHistoryIndex(null);
        setInput(draftBeforeHistory);
      }
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
      event.preventDefault();
      setEntries([]);
      lastAutocompleteRef.current = null;
    }
  };

  return (
    <div
      className="resume-terminal-shell flex h-full min-h-0 flex-col overflow-hidden rounded-[1.05rem]"
      onClick={() => inputRef.current?.focus()}
      style={terminalFont}
    >
      <div className="resume-terminal-chrome shrink-0 px-4 md:px-5">
        <div className="resume-terminal-window-controls" aria-hidden="true">
          <span className="resume-terminal-window-control resume-terminal-window-control-close" />
          <span className="resume-terminal-window-control resume-terminal-window-control-minimize" />
          <span className="resume-terminal-window-control resume-terminal-window-control-maximize" />
        </div>
        <div className="resume-terminal-title">
          <span className="resume-terminal-folder-icon" aria-hidden="true" />
          <span>{directoryLabel(currentDirectory)}</span>
          <span className="resume-terminal-title-shell">— zsh</span>
        </div>
        <p className="resume-terminal-chrome-meta">resume · utf-8</p>
      </div>

      <div
        ref={scrollerRef}
        className="resume-terminal-scroller min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6 md:py-6"
        aria-live="polite"
      >
        <div className="resume-terminal-transcript mx-auto max-w-[72rem] space-y-5 text-text">
          {entries.map((entry) => (
            <div key={entry.id} className="space-y-3">
              {entry.command && entry.promptDirectory !== undefined ? (
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <TerminalPrompt directory={entry.promptDirectory} />
                  <span className="resume-terminal-command">{entry.command}</span>
                </div>
              ) : null}

              <div className="space-y-4">
                {entry.blocks.map((block, index) => (
                  <TranscriptBlockView key={`${entry.id}-block-${index}`} block={block} onRunCommand={submitCommand} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="resume-terminal-composer shrink-0 px-4 py-2 md:px-6">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitCommand(input);
          }}
          className="mx-auto max-w-[72rem] space-y-2"
        >
          <div className="resume-terminal-input-row flex items-center gap-3">
            <label htmlFor="resume-terminal-input" className="sr-only">
              Resume terminal command input
            </label>
            <TerminalPrompt directory={currentDirectory} />
            <input
              id="resume-terminal-input"
              ref={inputRef}
              value={input}
              onChange={(event) => {
                lastAutocompleteRef.current = null;
                setInput(event.target.value);
              }}
              onKeyDown={handleKeyDown}
              autoFocus={autoFocus}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="resume-terminal-input min-w-0 flex-1 bg-transparent outline-none"
              placeholder="type a command…"
            />
          </div>
        </form>
      </div>
    </div>
  );
}
