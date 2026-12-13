export type DeskObject = {
  id: string;
  label: string;
  title: string;
  body: string[];
  anchors: string[];
  image?: {
    src: string;
    alt: string;
    caption?: string;
  };
  cta?: {
    href: string;
    label: string;
  };
};

export const defaultSelectedId = "lab-notebook";

export const objects: DeskObject[] = [
  {
    id: "lab-notebook",
    label: "Lab Notebook",
    title: "Research Since Fall 2023",
    body: [
      "Since Fall 2023, I’ve worked in plasma-focused research environments where careful measurement and interpretation matter.",
      "I’ve had the chance to learn under Bruce R. Kusse, Jack D. Hare, and Jeremy Chittenden.",
      "What I value most in research is disciplined iteration: frame the question clearly, test assumptions, and improve the model."
    ],
    anchors: ["Fall 2023 → present", "Bruce R. Kusse", "Jack D. Hare", "Jeremy Chittenden", "Plasma research"],
    cta: {
      href: "/now",
      label: "See what I’m focused on now"
    }
  },
  {
    id: "laptop-terminal",
    label: "Terminal Laptop",
    title: "Computational Tinkering",
    body: [
      "I like building with both software and hardware, especially when computation helps clarify physical intuition.",
      "A lot of my work style is exploratory: prototype quickly, test rigorously, then harden the result.",
      "The machine-shop mindset and the software mindset feel similar to me: both reward precision, iteration, and curiosity."
    ],
    anchors: ["Computational science", "Modeling + simulation", "Machine shop + software", "Build-test-refine"]
  },
  {
    id: "roadmap-note",
    label: "Roadmap Note",
    title: "Post-Grad Decision Space",
    body: [
      "After graduation, I want to continue plasma research or join a technically serious startup.",
      "I’m also thinking carefully about graduate school and where I’d fit best: computational, experimental, or a hybrid route.",
      "Right now I’m optimizing for environments where I can keep learning quickly while doing meaningful work."
    ],
    anchors: ["After graduation", "Research or startup", "Grad school decision", "Computational vs experimental"],
    cta: {
      href: "/resume",
      label: "See full resume"
    }
  },
  {
    id: "climbing-gear",
    label: "Carabiner + Rope",
    title: "Outdoors and Teaching",
    body: [
      "I’m involved with Cornell Outdoor Education and I really value technical trust and teamwork outside the classroom.",
      "One highlight was teaching tree climbing in the California redwoods.",
      "Outdoor work sharpens the same habits I use in research: preparation, composure, and clear communication."
    ],
    anchors: ["Cornell Outdoor Education", "California redwoods", "Tree climbing instruction", "Team judgment"],
    image: {
      src: "/images/about-desk/climbing.jpg",
      alt: "Climbing rope and carabiner on a desk",
      caption: "Optional photo: add /public/images/about-desk/climbing.jpg."
    }
  },
  {
    id: "book-stack",
    label: "Book Stack",
    title: "Reading Habits",
    body: [
      "I read widely because it helps me think across disciplines and avoid narrow assumptions.",
      "Recently that includes philosophical fiction, spy novels, and history of science.",
      "I usually choose books that either challenge my worldview or sharpen how I reason."
    ],
    anchors: ["Philosophical fiction", "Spy novels", "History of science", "Cross-disciplinary thinking"]
  },
  {
    id: "proof-pages",
    label: "Marked-up Proofs",
    title: "Writing and Editing",
    body: [
      "I write about culture, literature, philosophy, and theology.",
      "I’m a Senior Editor at Claritas and my writing has been featured in Mere Orthodoxy.",
      "Editing taught me how to tighten ideas without flattening them, which helps in both technical and human conversations."
    ],
    anchors: ["Senior Editor, Claritas", "Featured in Mere Orthodoxy", "Culture + literature", "Philosophy + theology"],
    cta: {
      href: "/writing",
      label: "Read selected writing"
    }
  }
];
