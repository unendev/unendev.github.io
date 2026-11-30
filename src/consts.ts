import { PILLARS as PILLAR_DATA } from './data/pillars.mjs';

export interface PillarInfo {
  id: 'engineering' | 'games' | 'narrative' | 'ai_universe' | 'tools';
  name: string;
  icon: string;
  tagline: string;
  description: string;
  color: string;
  badgeBg: string;
}

export const PILLARS: Record<string, PillarInfo> = PILLAR_DATA;

export const SITE_TITLE = "渥奇的思考卷轴";
export const SITE_DESCRIPTION = "关于工程、AI、叙事与数字生活的长文与短札，记录值得继续追问的问题。";
export const SITE_AUTHOR = "渥奇";
export const SITE_AI_COMPANION = "Antigravity";
