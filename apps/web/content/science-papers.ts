export type SciencePaper = {
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  pdfSrc: string;
};

export const sciencePapers = [
  {
    slug: "brownian-motion-and-thermal-diffusion",
    title: "Measuring the Boltzmann Constant Via Sedimentation and Brownian Diffusion",
    eyebrow: "PRL-style paper",
    description:
      "Experimental paper measuring the Boltzmann constant from sedimentation equilibrium and Brownian diffusion in colloidal polystyrene beads.",
    pdfSrc: "/media/science/brownian-motion-and-thermal-diffusion/paper.pdf"
  },
  {
    slug: "gamma-ray-spectroscopy",
    title: "Gamma-Ray Energy Deposition in NaI(Tl): Photoelectric Absorption, Compton Scattering, and Pair Production",
    eyebrow: "PRL-style paper",
    description:
      "Experimental paper on NaI(Tl) gamma-ray spectroscopy recovering photoelectric absorption, Compton scattering, and pair-production signatures across Cs-137, Co-60, and Na-22 spectra.",
    pdfSrc: "/media/science/gamma-ray-spectroscopy/paper.pdf"
  }
] satisfies SciencePaper[];

export function getSciencePaperBySlug(slug: string): SciencePaper | null {
  return sciencePapers.find((paper) => paper.slug === slug) ?? null;
}
