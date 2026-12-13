export type SiteConfig = {
  corpusDir: string;
  includeBiography: boolean;
  publicGlobs: string[];
  privateGlobs: string[];
};

export const siteConfig: SiteConfig = {
  corpusDir: "corpus",
  includeBiography: false,
  publicGlobs: [
    "identity/about.md",
    "identity/now.md",
    "career/resume.md",
    "writing/*.md",
    "writing/**/*.md"
  ],
  privateGlobs: ["biography/**"]
};
