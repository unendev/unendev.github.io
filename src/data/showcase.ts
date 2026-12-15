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
  gallery?: string[];
  url?: string;
  channelLabel?: string;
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
  {
    id: 'maomao-red-banquet',
    name: '猫猫（盛装回眸）',
    work: '药屋少女的呢喃',
    image: '/images/showcase/maomao-red-1.jpg',
    gallery: [
      '/images/showcase/maomao-red-1.jpg',
      '/images/showcase/maomao-red-2.jpg',
      '/images/showcase/maomao-red-3.jpg',
    ],
    tags: ['罗家大小姐', '盛装挽发', '红柱回眸三连'],
    note: '宴会盛装转身闭眼三连帧，点击卡片以弧形扇面展开全部连拍。',
    aspect: 'landscape',
  },
];
