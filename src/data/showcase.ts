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

export interface ShowcaseComic {
  id: string;
  title: string;
  author: string;
  cover: string;
  pages: string[];
  sourceUrl: string;
  sourceLabel: string;
  tags: string[];
  note: string;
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
    id: 'santa-dragon-girl',
    name: '圣诞龙娘',
    work: '',
    image: '/images/showcase/santa-dragon-girl.jpg',
    url: '/images/showcase/santa-dragon-girl.jpg',
    channelLabel: '查看大图',
    tags: ['龙角与长尾', '紫发', '圣诞装'],
    note: '绑着圣诞丝带的黑蓝龙角与紫发双马尾，红白露肩圣诞装搭配礼物袋与竖指轻嘘的神态。',
    aspect: 'portrait',
  },
];

export const SHOWCASE_COMICS: ShowcaseComic[] = [
  {
    id: 'ts-sun-princess',
    title: '兄弟你TS成王女不能白TS了是吧',
    author: '鸢尾属爱丽丝',
    cover: '/images/showcase/comics/ts-sun-princess/p1.jpg',
    pages: [
      '/images/showcase/comics/ts-sun-princess/p1.jpg',
      '/images/showcase/comics/ts-sun-princess/p2.jpg',
      '/images/showcase/comics/ts-sun-princess/p3.jpg',
      '/images/showcase/comics/ts-sun-princess/p4.jpg',
      '/images/showcase/comics/ts-sun-princess/p5.jpg',
      '/images/showcase/comics/ts-sun-princess/p6.jpg',
    ],
    sourceUrl: 'https://www.xiaoheihe.cn/app/bbs/link/199627238',
    sourceLabel: '小黑盒原帖',
    tags: ['骑马与砍杀', '十字军之王', '人设', '脑洞'],
    note: '穿越西幻后觉醒骑砍系统，兄弟血脉返祖成自带「英雄单位」特性的前朝【日轮王女】。把骑砍的不死、越狱刷第纳尔和十字军之王的宣称机制揉进人设里，画风讨喜，反杀收尾也很有意思。',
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
