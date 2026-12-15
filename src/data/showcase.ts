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

export const NETEASE_PLAYLIST = {
  id: '18727120284',
  name: '逝去',
  url: 'https://music.163.com/#/playlist?id=18727120284',
  profileUrl: 'https://music.163.com/#/user/home?id=646467996',
};

export const TELEGRAM_CHANNEL = {
  name: 'XP',
  handle: '@lnxxxp',
  url: 'https://t.me/lnxxxp',
  description: '日常收藏的角色动画与视觉切片，统一存放在 Telegram 频道中。',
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
    note: '深沉的感情底色，节奏与韵律很稳，唱起来不疾不徐。',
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
    note: '总让人有种恍惚感，少年时期就能听出它的节奏与深沉。',
  },
  {
    id: '687111',
    title: 'Spring Comes Along',
    artist: 'mican*',
    album: 'Double Counterpoint',
    cover: '/images/showcase/music-687111.jpg',
    duration: '05:54',
    tag: '常听',
    note: '明亮轻盈的听感，像春风穿过房间，带着弦乐般的流动感。',
  },
];
