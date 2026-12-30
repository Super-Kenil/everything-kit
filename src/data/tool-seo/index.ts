import images from "./images.json";
import pdf from "./pdf.json";
import data from "./data.json";
import developer from "./developer.json";
import text from "./text.json";
import design from "./design.json";
import files from "./files.json";
import utilities from "./utilities.json";
import business from "./business.json";
import social from "./social.json";
import security from "./security.json";
import media from "./media.json";
import itTools from "./it-tools.json";

export type ToolSeo = {
  /** Page title body (without " | Everything Kit" suffix) */
  t: string;
  /** Unique meta description (110 to 155 chars) */
  d: string;
  /** Dedicated target keywords for search and copy alignment */
  k: string[];
  /** Concise humanized intro paragraph */
  i: string;
  /** Three tool specific how to steps */
  s: string[];
  /** Two tool specific FAQ pairs */
  f: string[][];
};

const raw: Record<string, ToolSeo> = {
  ...(images as Record<string, ToolSeo>),
  ...(pdf as Record<string, ToolSeo>),
  ...(data as Record<string, ToolSeo>),
  ...(developer as Record<string, ToolSeo>),
  ...(text as Record<string, ToolSeo>),
  ...(design as Record<string, ToolSeo>),
  ...(files as Record<string, ToolSeo>),
  ...(utilities as Record<string, ToolSeo>),
  ...(business as Record<string, ToolSeo>),
  ...(social as Record<string, ToolSeo>),
  ...(security as Record<string, ToolSeo>),
  ...(media as Record<string, ToolSeo>),
  ...(itTools as Record<string, ToolSeo>),
};

export const getToolSeo = (slug: string): ToolSeo | undefined => raw[slug];
export const toolSeoCount = () => Object.keys(raw).length;
