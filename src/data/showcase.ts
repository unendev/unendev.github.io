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

export const SHOWCASE_TRACKS: ShowcaseTrack[] = [
  {
    id: '29922939',
    title: '花映「タマシイノハナ」',
    artist: 'めらみぽっぷ',
    album: '奉 (配信ver)',
    cover: '/images/showcase/music-29922939.jpg',
    duration: '06:59',
    tag: '逝去',
    note: '最近最常回味的一首，层层递进的宿命感。',
  },
  {
    id: '687468',
    title: 'For Your Pieces',
    artist: '三澤秋',
    album: 'For Your Pieces',
    cover: '/images/showcase/music-687468.jpg',
    duration: '05:27',
    tag: '常听',
    note: '清澈又克制的声线，适合深夜写代码或发呆。',
  },
  {
    id: '2140326841',
    title: 'Old City Market',
    artist: 'Mili',
    album: 'Ender Magnolia: Bloom in the Mist OST',
    cover: '/images/showcase/music-2140326841.jpg',
    duration: '02:36',
    tag: 'OST',
    note: '带着微凉雾气的市集旋律，很有画面纵深。',
  },
  {
    id: '27948638',
    title: "You're Not Alone (Original Mix)",
    artist: 'CMA',
    album: "You're Not Alone",
    cover: '/images/showcase/music-27948638.jpg',
    duration: '04:40',
    tag: 'Chillstep',
    note: '电子铺底里的温柔回响，节奏稳而不吵。',
  },
  {
    id: '687111',
    title: 'Spring Comes Along',
    artist: 'mican*',
    album: 'Double Counterpoint',
    cover: '/images/showcase/music-687111.jpg',
    duration: '05:54',
    tag: '常听',
    note: '轻盈明亮的钢琴与弦乐交织，像春风穿过房间。',
  },
];

export const SHOWCASE_CHARACTERS: ShowcaseCharacter[] = [
  {
    id: 'xiaer',
    name: '夏儿',
    work: '蓝色星原：旅谣',
    image: '/images/showcase/xiaer.jpg',
    tags: ['龙角与长尾', '青绿发色', '灵动体态'],
    note: '歪头回眸时带着一点狡黠的轻盈感，从角、发梢到尾巴的线条都很舒展。',
    aspect: 'landscape',
  },
];
