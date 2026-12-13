export type NowItem = {
  id: string;
  title: string;
  context?: string;
  status?: string;
  note?: string;
  link?: string;
  image?: string;
  progress?: number;
};

export type ArchiveItem = {
  id: string;
  title: string;
  labels: string[];
  context?: string;
  note?: string;
  when?: string;
  link?: string;
};

export type NowPageData = {
  title: string;
  updated: string | null;
  location?: string;
  shortSummary?: string;
  reading: NowItem[];
  listening: NowItem[];
  workingOn: NowItem[];
  recently: string[];
  openTo: string[];
  archive: ArchiveItem[];
};
