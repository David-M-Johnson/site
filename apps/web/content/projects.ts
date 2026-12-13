export type ProjectGroupKey = "plasma" | "experiments" | "engineering";

export type ProjectGroup = {
  key: ProjectGroupKey;
  title: string;
  eyebrow: string;
};

export type ProjectEntry = {
  slug: string;
  title: string;
  group: ProjectGroupKey;
  skills: string[];
  summary: string;
  detailNote: string;
  imageSrc?: string;
};

export const projectGroups: ProjectGroup[] = [
  {
    key: "plasma",
    title: "Plasma + Electromagnetics",
    eyebrow: "Fusion-facing work"
  },
  {
    key: "experiments",
    title: "Experimental Physics",
    eyebrow: "Measurement + analysis"
  },
  {
    key: "engineering",
    title: "Engineering + Build",
    eyebrow: "Systems + fabrication"
  }
];

export function getProjectGroupTitle(group: ProjectGroupKey): string {
  return projectGroups.find((entry) => entry.key === group)?.title ?? "Project";
}

export const projects: ProjectEntry[] = [
  {
    slug: "sheared-flow-stabilized-z-pinch",
    title: "Sheared-Flow Stabilized Z-Pinch",
    group: "plasma",
    skills: ["Scientific Computing", "Python", "HPC"],
    summary: "Simulation work on fusion-relevant Z-pinch behavior.",
    detailNote: "Fusion energy requires high energy plasmas, but confining and stabilizing plasma is notoriously difficult. One longstanding proposal is to use shear flow to stabilize Z-pinches. In the summer of 2025, I simulated Shear-Flow Stabilized (SFS) Z-Pinches using the Gorgon MHD Code developed by Professor Jerry Chittenden of Imperial College London. We used a radial wire array to generate shear flow over the surface of an axial target wire. I came up with three potential geometries to test experimentally, which was done by two PhD students in the Fall of 2025."
  },
  {
    slug: "frozen-out-condition-in-magnetic-reconnection",
    title: "Frozen Out Condition in Magnetic Reconnection",
    group: "plasma",
    skills: ["MHD", "Data Analysis", "CLI & SSH"],
    summary: "A study on how magnetic field lines can be frozen out of a plasma.",
    detailNote: "Magnetic Reconnection—the process where magnetic field lines break and reconnect, changing magnetic topology and converting magnetic energy to kinetic and thermal energy—is a fundamental process responsible for solar flares, auroras, and other astrophysical phenomena. Alongside two other undergrads, Jonathan Lee and Mandy Chen, I helped Dr. Jack Hare simulate and analyze the magnetic reconnection of two exploding wire arrays. We compared results to an experimental campaign done on MAIZE by Dr. Hare and Thomas Varnish. I helped edit the final manuscript, which was submitted to Physics of Plasmas."
  },
  {
    slug: "gas-puff-release-mechanism",
    title: "Gas Puff Release Mechanism",
    group: "plasma",
    skills: ["Machining", "Prototyping"],
    summary: "Built a gas puff release mechanism for plasma experiments.",
    detailNote:
      "In the summer of 2024, I developed a gas release mechanism for exploding gas puff Z-pinches. I wrote a script to simulate the explosion dynamics using the snowplow model to optimize the geometry, designed the part to be compact and versatile, and fabricated it using mill, lathe, and other machine tools. As of 2025, it is being used for experiments on COBRA at Cornell."
  },
  {
    slug: "brownian-motion-and-thermal-diffusion",
    title: "Brownian Motion and Thermal Diffusion",
    group: "experiments",
    skills: ["Technical Writing", "Data analysis", "Uncertainty analysis"],
    summary:
      "Repeated Jean Perrin's Nobel Prize-winning experiments on Brownian motion.",
    detailNote:
      "I used microscopy to study micron-scale polystyrene beads suspended in water. I analyzed the system in two ways: by measuring the sedimentation profile of the beads and by tracking their Brownian motion over time. I wrote an automated bead-counting script and undertook thorough uncertainty analysis. I reproduced Boltzmann's constant in the same way as Jean Perrin did in the early 20th century.\n\n[Read the report in Writing.](/media/science/brownian-motion-and-thermal-diffusion/paper.pdf)",
    imageSrc: "/images/writing/brownian-motion-and-thermal-diffusion.png"
  },
  {
    slug: "gamma-ray-spectroscopy",
    title: "Gamma Ray Spectroscopy",
    group: "experiments",
    skills: ["Signal Analysis", "Calibration", "Technical Writing"],
    summary:
      "Extracting physical meaning from gamma-ray spectra.",
    detailNote:
      "I calibrated a NaI(Tl) scintillation detector and analyzed spectra from Cs-137, Co-60, and Na-22. I wrote a script to extract live times from MCA files, and I used background subtraction, peak fitting, and energy calibration to identify photopeaks, the Compton edge, and other features associated with gamma-ray interactions in matter. I showed how the light produced from the detector is proportional to the energy deposited in the crystal.\n\n[Read the report in Writing.](/media/science/gamma-ray-spectroscopy/paper.pdf)",
    imageSrc: "/images/writing/gamma-ray-spectroscopy.png"
  },
  {
    slug: "muon-decay-lifetime-measurements",
    title: "Muon Decay — Lifetime Measurements",
    group: "experiments",
    skills: ["Detector instrumentation", "Experimental Hardware", "Statistics"],
    summary: "Measuring muon lifetime from experimental decay data.",
    detailNote: "This is an ongoing project. I am working on measuring muon decay lifetimes. More info soon!"
  },
  {
    slug: "solar-panel-frequency-response",
    title: "Solar Panel Frequency-Response",
    group: "experiments",
    skills: ["Frequency response", "Data acquisition", "Signal analysis"],
    summary: "Studied the response of a solar panel to the wavelength of incident light.",
    detailNote: "I examined the effect of light wavelength on solar panel efficiency. Sunlight is broadband—it contains a wide range of wavelengths, and optimizing solar panels for a given light profile could increase energy generation. The most challenging component of this project was defining \"efficiency.\" I accounted for variables like lux meter frequency response and the wavelength-energy relation."
  },
  {
    slug: "general-dynamics-engineering-management",
    title: "General Dynamics Engineering Management",
    group: "engineering",
    skills: ["Process analysis", "Systems thinking", "Technical communication"],
    summary: "Engineering management work focused on finding costly process and timeline problems inside a large organization.",
    detailNote: "At General Dynamics, I worked on engineering management problems where careful analysis had real operational and financial consequences. I identified and helped solve an inefficiency that saved over $500,000 per year, and I also found a design timeline issue worth more than $2 million. I wrote a detailed letter explaining that timeline problem and its implications, and the issue was ultimately elevated to a vice president at a company with more than 20,000 employees. The project pushed me to think clearly about complex systems, quantify the cost of bad process, and communicate technical concerns in a way that leadership could act on. It also led to a return offer."
  },
  {
    slug: "hpc-job-status-monitor",
    title: "HPC Job Status Monitor",
    group: "engineering",
    skills: ["HPC", "GUI", "Python automation"],
    summary: "Software tooling for tracking cluster job state and making HPC workflows easier to monitor.",
    detailNote: "In the summer of 2025, I made an HPC Job Monitor, a Python tool to track the status of HPC jobs through SSH in a GUI. The app checks the status of your jobs at a specified interval and returns the latest state. It also keeps track of completed jobs so you have a log, and when you reopen it, it picks up from where it left off. Unfortunately, after two weeks, Imperial College blocked authentication via Paramiko, the Python library I was using. I switched the program to use keyboard-interactive authentication, and now it works again. The script can be found [here](https://github.com/David-M-Johnson/HPC-Job-Monitor)."
  },
  {
    slug: "redwood-charcuterie-board",
    title: "Redwood Charcuterie Board",
    group: "engineering",
    skills: ["Woodworking", "Design", "Shop tools"],
    summary: "I found this piece of Giant Sequoia in the woods, therefore I built a charcuterie board.",
    detailNote: "In the summer of 2025, as I was teaching tree climbing in the giant sequoias of California, I found this beautiful piece of giant sequoia wood. I used a friend's wood shop (shoutout Jeff!) to make it into a charcuterie board. I used a homemade planer, sanded it down by hand, and finished it with mineral oil and beeswax!"
  }
];
