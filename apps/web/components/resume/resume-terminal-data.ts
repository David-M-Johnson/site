export const RESUME_PROMPT_HOST = "david@resume";
export const RESUME_PDF_HREF = "/media/Resume.pdf";

export const MAIN_SECTION_ORDER = [
  "whoami",
  "education",
  "experience",
  "leadership",
  "skills",
  "certifications",
  "projects"
] as const;
export const EXTRA_SECTION_ORDER = ["awards"] as const;

export type MainResumeSectionId = (typeof MAIN_SECTION_ORDER)[number];
export type ExtraResumeSectionId = (typeof EXTRA_SECTION_ORDER)[number];
export type ResumeSectionId = MainResumeSectionId | ExtraResumeSectionId;

export type ResumeLinkValue = {
  label: string;
  href: string;
};

export type ResumeWhoAmIRow = {
  label: string;
  value: string | ResumeLinkValue;
};

export type ResumeSkillGroup = {
  heading: string;
  text: string;
};

export type ResumeExperienceRole = {
  title: string;
  dates: string;
  bullets: readonly string[];
};

export type ResumeEducationEntry = {
  directory: string;
  institution: string;
  degree: string;
  completion: string;
  gpa?: string;
  physicsHighlights?: readonly string[];
  computingHighlights?: readonly string[];
};

export type ResumeLeadershipRole = {
  organization: string;
  role: string;
  dates: string;
  note: string;
};

export type ResumeProject = {
  file: string;
  note: string;
};

export type ResumeAward = {
  year: string;
  text: string;
};

export type ResumeSectionData = {
  id: ResumeSectionId;
  title: string;
};

export const RESUME_SECTION_TITLES: Record<ResumeSectionId, string> = {
  whoami: "Who I Am",
  education: "Education",
  experience: "Experience",
  leadership: "Leadership & Extracurricular",
  skills: "Skills",
  certifications: "Certifications",
  projects: "Projects",
  awards: "Awards"
};

export const RESUME_WHOAMI_ROWS: readonly ResumeWhoAmIRow[] = [
  { label: "name", value: "David McQueston Johnson" },
  { label: "title", value: "MEng Operations Research Student @ Cornell Tech" },
  { label: "email", value: "dmj68@cornell.edu" },
  {
    label: "linkedin",
    value: {
      label: "https://linkedin.com/in/david-mcqueston",
      href: "https://linkedin.com/in/david-mcqueston"
    }
  }
] as const;

export const RESUME_SKILL_GROUPS: readonly ResumeSkillGroup[] = [
  {
    heading: "Programming & Computing",
    text: "Python, NumPy, pandas, SciPy, scikit-learn, PyTorch, MATLAB, Fortran, SQL, Java"
  },
  {
    heading: "Machine Learning",
    text: "Supervised and Unsupervised Learning, Model Validation, Regularization, CNNs, RNNs, Transformers"
  },
  {
    heading: "Optimization & Modeling",
    text: "Numerical ODE/PDE Solvers, Linear, Integer, and Nonlinear Optimization, Monte Carlo, Statistical Modeling, Uncertainty Quantification"
  },
  {
    heading: "Systems & Engineering",
    text: "Data Structures and Algorithms, Unit Testing, Debugging, CLI, Linux/Bash, Git/GitHub, HPC, SSH"
  }
] as const;

export const RESUME_EXPERIENCE_ROLES: readonly ResumeExperienceRole[] = [
  {
    title: "Undergraduate Researcher (paper submitted) — PUFFIN Pulsed Power Laboratory, Cornell University",
    dates: "Jan 2025 – May 2026",
    bullets: [
      "Modeled magnetic reconnection in plasma using HPC infrastructure and a full magnetohydrodynamics code.",
      "Analyzed outputs, generated publication-quality figures, and contributed to manuscript editing.",
      "Benchmarked findings against experimental literature to propose future research directions."
    ]
  },
  {
    title: "Undergraduate Researcher — Plasma Physics Group, Imperial College London",
    dates: "Jun 2025 – Aug 2025",
    bullets: [
      "Investigated sheared-flow stabilized Z-pinches using radial wire arrays with axial target wires.",
      "Tuned initial conditions and authored magnetic boundary conditions for cylindrical geometry.",
      "Built a flexible framework to add electrode inductance and control current division."
    ]
  },
  {
    title: "Undergraduate Researcher — Laboratory of Plasma Studies, Cornell University",
    dates: "Oct 2023 – Jan 2025; full-time Summer 2024",
    bullets: [
      "Designed, built, and calibrated magnetic diagnostics including Rogowski coils and B-dot probes.",
      "Built an 18-inch Helmholtz coil, wrote a 480 kV capacitor bank safety manual, and calibrated a current monitor.",
      "Simulated exploding gas-puff plasma with a snowplow non-linear ODE model and fabricated a gas-release mechanism from the results."
    ]
  },
  {
    title: "Design & Engineering Intern — General Dynamics Electric Boat, New London CT",
    dates: "Jun 2023 – Aug 2023",
    bullets: [
      "Identified and solved an engineering management inefficiency, saving over $500,000 annually.",
      "Escalated a major design timeline issue to executive leadership at a 20,000+ employee company.",
      "Authored a detailed VP-level recommendation that resulted in a return offer."
    ]
  }
] as const;

export const RESUME_EDUCATION: readonly ResumeEducationEntry[] = [
  {
    directory: "Cornell_Tech",
    institution: "Cornell Tech",
    degree: "MEng Operations Research",
    completion: "In progress"
  },
  {
    directory: "Cornell_University",
    institution: "Cornell University",
    degree: "BS Engineering Physics",
    completion: "May 2026",
    gpa: "3.82",
    physicsHighlights: [
      "Quantum Mechanics II · Mathematical Physics II · E&M III",
      "Fusion Energy · Statistical Mechanics"
    ],
    computingHighlights: [
      "Numerical Analysis · OOP & Data Structures · Analog & Digital Circuits"
    ]
  }
] as const;

export const RESUME_LEADERSHIP: readonly ResumeLeadershipRole[] = [
  {
    organization: "Cornell Outdoor Education",
    role: "Instructor",
    dates: "Sept 2022 – May 2026",
    note: "800+ hours teaching students and training new staff."
  },
  {
    organization: "Physics Learning Strategies Center",
    role: "Tutor",
    dates: "Aug 2024 – May 2025",
    note: "Tutored 15+ physics courses across multiple departments."
  }
] as const;

export const RESUME_CERTIFICATIONS = [
  "DoD SECRET Clearance",
  "Wilderness First Responder (WFR)"
] as const;

export const RESUME_PROJECTS: readonly ResumeProject[] = [
  {
    file: "gas-puff-release-mechanism.md",
    note: "Non-linear ODE plasma model for exploding gas puff dynamics"
  },
  {
    file: "frozen-out-condition-in-magnetic-reconnection.md",
    note: "HPC reconnection simulations with publication-ready figure generation"
  },
  {
    file: "sheared-flow-stabilized-z-pinch.md",
    note: "Configurable boundary + inductance framework for current division studies"
  },
  {
    file: "general-dynamics-engineering-management.md",
    note: "Process redesign with quantified cost and schedule impact"
  }
] as const;

export const RESUME_AWARDS: readonly ResumeAward[] = [
  {
    year: "----",
    text: "Dean’s List (All Semesters)"
  },
  {
    year: "2025",
    text: "Cornell Engineering International Summer Research Grant"
  },
  {
    year: "2025",
    text: "Caltech Summer Undergraduate Research Fellowship (declined)"
  }
] as const;

export const SECTION_RENDER_ORDER = [...MAIN_SECTION_ORDER, ...EXTRA_SECTION_ORDER] as const;
