import recentTracksData from './showcase-music.json';

export interface ShowcaseTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: string;
  tag?: string;
}

export interface ShowcaseCharacter {
  id: string;
  name: string;
  work: string;
  image: string;
  url: string;
  channelLabel: string;
  tags: string[];
  note: string;
  aspect?: 'landscape' | 'portrait';
}

export interface ShowcaseBook {
  id: string;
  title: string;
  author: string;
  cover: string;
  url: string;
  chaptersCount: number;
  tags: string[];
  intro: string;
}

export const NETEASE_PROFILE = {
  uid: '646467996',
  name: '业火封杀之箱',
  url: 'https://music.163.com/#/user/home?id=646467996',
};

export const RECENT_TRACKS: ShowcaseTrack[] = recentTracksData;

export const FEATURED_TRACKS: ShowcaseTrack[] = [
  {
    id: '687111',
    title: 'Spring Comes Along',
    artist: 'mican*',
    album: 'Double Counterpoint',
    cover: '/images/showcase/music-687111.jpg',
    duration: '05:55',
  },
  {
    id: '29922939',
    title: '花映「タマシイノハナ」',
    artist: 'めらみぽっぷ',
    album: '奉 (配信ver)',
    cover: '/images/showcase/music-29922939.jpg',
    duration: '06:59',
  },
];

export const SHOWCASE_CHARACTERS: ShowcaseCharacter[] = [
  {
    id: 'xiaer',
    name: '夏儿',
    work: '蓝色星原：旅谣',
    image: '/images/showcase/xiaer.jpg',
    url: 'https://t.me/lnxxxp',
    channelLabel: 'Telegram · XP (@lnxxxp)',
    tags: ['龙角与长尾', '青绿发色', '灵动体态'],
    note: '点击卡片直接跳转到 Telegram 频道观看原视频。',
    aspect: 'landscape',
  },
];

export const SHOWCASE_BOOKS: ShowcaseBook[] = [
  {
    id: 'gensokyo',
    title: '众神眷恋幻想乡',
    author: '幻想乡之恋',
    cover: '/images/showcase/book-gensokyo.jpg',
    url: '/showcase/gensokyo/',
    chaptersCount: 30,
    tags: ['东方Project', '同人', '日常'],
    intro: '那是隐于幻想的世界，孤独的，遗忘的，忧伤的，淡漠的，欢乐的……很喜欢的一本东方同人，自己已在起点全订。这里只放前 30 章作安利节选，喜欢的话欢迎去起点支持原作者。',
  },
];
