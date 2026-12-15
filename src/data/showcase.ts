import tracksData from './showcase-music.json';

export interface ShowcaseTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: string;
  tag?: string;
  note?: string;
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

export const NETEASE_PLAYLIST = {
  id: '18727120284',
  name: '逝去',
  url: 'https://music.163.com/#/playlist?id=18727120284',
  profileUrl: 'https://music.163.com/#/user/home?id=646467996',
};

export const SHOWCASE_TRACKS: ShowcaseTrack[] = tracksData;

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
