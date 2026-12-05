'use strict';
// Облачные асы — данные: пилоты, враги, пули, уровни, звуки.

const PILOTS = {
  tosha: {
    name: 'Бадди', plane: 'Ред Робин', color: '#e2432a',
    about: 'Щенок-бигль. Веер заклёпок: чем сильнее пушки, тем шире веер.',
    super: 'Звёздная карусель', superAbout: 'Звёзды кружат вокруг и бьют во все стороны.',
    fly: 'tosha_fly', moves: 'tosha_moves', portrait: 0, engine: 'engine_a',
    speed: 1.0, stats: { fire: 4, power: 3, speed: 4 }
  },
  murka: {
    name: 'Китти Мэй', plane: 'Свифти', color: '#2aa198',
    about: 'Кошка-штурман. Самонаводящиеся ракеты с огнём сами находят цель.',
    super: 'Ракетный ливень', superAbout: 'Ракета-задира и рой ракет на всех врагов.',
    fly: 'murka_fly', moves: 'murka_moves', portrait: 1, engine: 'engine_b',
    speed: 1.1, stats: { fire: 3, power: 4, speed: 5 }
  },
  kvak: {
    name: 'Хоппер', plane: 'Бабблер', color: '#d9a21b',
    about: 'Лягушонок-изобретатель. Пружинный луч бьёт без остановки всё, что над ним.',
    super: 'Шаровая молния', superAbout: 'Электрический шар катится вверх и жжёт всех.',
    fly: 'kvak_fly', moves: 'kvak_moves', portrait: 2, engine: 'engine_c',
    speed: 0.92, stats: { fire: 5, power: 5, speed: 3 }
  }
};
const PILOT_ORDER = ['tosha', 'murka', 'kvak'];

// Враги. size — высота на экране; r — радиус попадания; hp — здоровье.
// Кадры листа: 0-3 полёт, 4 замах, 5 атака, 6 попадание, 7 сбит.
const ENEMIES = {
  cloudlet: { key: 'en_cloudlet', name: 'Гримбл', size: 84, r: 34, hp: 4, score: 100, drop: 0.18 },
  bee: { key: 'en_bee', name: 'Бзинки', size: 74, r: 28, hp: 3, score: 120, drop: 0.15 },
  crow: { key: 'en_crow', name: 'Кроули', size: 92, r: 30, hp: 5, score: 180, drop: 0.2 },
  balloon: { key: 'en_balloon', name: 'Бум-Бэлун', size: 126, r: 50, hp: 26, score: 500, drop: 0.7 },
  umbrella: { key: 'en_umbrella', name: 'Мистер Амбрелло', size: 112, r: 42, hp: 12, score: 350, drop: 0.4, shield: true },
  bomb: { key: 'en_bomb', name: 'Кабумчик', size: 68, r: 27, hp: 3, score: 150, drop: 0.1 },
  gramophone: { key: 'en_gramophone', name: 'Граммо', size: 108, r: 42, hp: 20, score: 450, drop: 0.6 }
};

// Пули врагов: кадры в листе shots_enemy (по 2 на вид)
const EBUL = {
  drop: { f: 0, size: 30, r: 9 },
  shoe: { f: 2, size: 34, r: 11, spin: 7 },
  note: { f: 4, size: 34, r: 11 },
  can: { f: 6, size: 34, r: 11, spin: 5 },
  honey: { f: 8, size: 30, r: 10 },
  star: { f: 10, size: 32, r: 10, spin: 4 },
  bubble: { f: 12, size: 44, r: 15 },
  egg: { f: 14, size: 40, r: 14, spin: 3 },
  // лист shots_boss (1 кадр)
  ball: { sheet: 'shots_boss', f: 0, size: 52, r: 18 },
  duck: { sheet: 'shots_boss', f: 1, size: 56, r: 18 },
  feather: { sheet: 'shots_boss', f: 3, size: 46, r: 9 },
  hail: { sheet: 'shots_boss', f: 6, size: 40, r: 13, spin: 3 },
  chick: { sheet: 'shots_boss', f: 7, size: 46, r: 15 },
  tornado: { sheet: 'shots_boss', f: 5, size: 120, r: 34 }
};

const LEVELS = [
  {
    id: 1, name: 'Пушистые острова', sub: 'Утро над облаками',
    bg: 'bg1', obj: 'obj1', clouds: 'clouds_near', tint: null, music: 'mus_level',
    speed: 70, boss: null,
    intro: 'Барон спрятал Солнышко! Начнём с его облачной шайки.',
    waves: [
      [{ fn: 'row', type: 'cloudlet', n: 4, y: 230 }],
      [{ fn: 'row', type: 'cloudlet', n: 5, y: 200 }, { fn: 'row', type: 'cloudlet', n: 4, y: 330, at: 1.5 }],
      [{ fn: 'snake', type: 'bee', n: 6, side: -1 }],
      [{ fn: 'snake', type: 'bee', n: 6, side: 1 }, { fn: 'row', type: 'cloudlet', n: 3, y: 250, at: 2 }],
      [{ fn: 'vee', type: 'cloudlet', n: 7, y: 260 }],
      [{ fn: 'dive', type: 'crow', n: 3 }, { fn: 'row', type: 'cloudlet', n: 4, y: 220, at: 1 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.5], y: 260, drop: 'power' }, { fn: 'snake', type: 'bee', n: 5, side: -1, at: 2 }],
      [{ fn: 'snake', type: 'bee', n: 7, side: 1 }, { fn: 'snake', type: 'bee', n: 7, side: -1, at: 1.2 }],
      [{ fn: 'dive', type: 'crow', n: 5 }],
      [{ fn: 'vee', type: 'cloudlet', n: 9, y: 280 }, { fn: 'dive', type: 'crow', n: 2, at: 2.5 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.25, 0.75], y: 240, drop: 'shield' }],
      [{ fn: 'row', type: 'cloudlet', n: 6, y: 200 }, { fn: 'snake', type: 'bee', n: 6, side: 1, at: 1 }, { fn: 'dive', type: 'crow', n: 3, at: 3 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.5], y: 300, drop: 'power' }, { fn: 'dive', type: 'crow', n: 4, at: 1.5 }],
      [{ fn: 'snake', type: 'bee', n: 8, side: -1 }, { fn: 'vee', type: 'cloudlet', n: 7, y: 230, at: 2 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.2, 0.8], y: 220 }, { fn: 'row', type: 'cloudlet', n: 5, y: 360, at: 1 }, { fn: 'dive', type: 'crow', n: 4, at: 4, drop: 'heart' }]
    ]
  },
  {
    id: 2, name: 'Грозовой фронт', sub: 'Мини-босс: гусь Хонкинс',
    bg: 'bg2', obj: 'obj2', clouds: 'clouds_storm', tint: null, music: 'mus_level2',
    speed: 85, boss: 'goose', rain: true,
    intro: 'Гроза Барона! Берегитесь зонтиков и бомб.',
    waves: [
      [{ fn: 'row', type: 'cloudlet', n: 5, y: 220 }, { fn: 'snake', type: 'bee', n: 5, side: 1, at: 1.5 }],
      [{ fn: 'shield', type: 'umbrella', xs: [0.3, 0.7] }],
      [{ fn: 'kamikaze', type: 'bomb', n: 4 }, { fn: 'row', type: 'cloudlet', n: 4, y: 250, at: 1.5 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.5], y: 260, drop: 'power' }],
      [{ fn: 'snake', type: 'bee', n: 7, side: -1 }, { fn: 'kamikaze', type: 'bomb', n: 3, at: 2 }],
      [{ fn: 'shield', type: 'umbrella', xs: [0.2, 0.5, 0.8] }, { fn: 'dive', type: 'crow', n: 3, at: 2.5 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.25, 0.75], y: 230 }, { fn: 'kamikaze', type: 'bomb', n: 4, at: 2 }],
      [{ fn: 'vee', type: 'cloudlet', n: 9, y: 260 }, { fn: 'dive', type: 'crow', n: 4, at: 2 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.25, 0.75], y: 250, drop: 'shield' }, { fn: 'snake', type: 'bee', n: 6, side: 1, at: 2 }],
      [{ fn: 'kamikaze', type: 'bomb', n: 7 }],
      [{ fn: 'shield', type: 'umbrella', xs: [0.35, 0.65] }, { fn: 'turret', type: 'balloon', xs: [0.5], y: 200, at: 1.5, drop: 'power' }],
      [{ fn: 'snake', type: 'bee', n: 8, side: -1 }, { fn: 'snake', type: 'bee', n: 8, side: 1, at: 0.8 }, { fn: 'kamikaze', type: 'bomb', n: 3, at: 3 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.5], y: 230 }, { fn: 'shield', type: 'umbrella', xs: [0.2, 0.8], at: 1 }, { fn: 'dive', type: 'crow', n: 3, at: 4, drop: 'heart' }]
    ]
  },
  {
    id: 3, name: 'Закатный Небоград', sub: 'Финал: Барон фон Тандербальд',
    bg: 'bg3', obj: 'obj3', clouds: 'clouds_near', tint: 'rgba(255,170,90,0.10)', music: 'mus_level3',
    speed: 95, boss: 'baron',
    intro: 'Небоград! Дирижабль Барона уже близко.',
    waves: [
      [{ fn: 'vee', type: 'cloudlet', n: 7, y: 230 }, { fn: 'dive', type: 'crow', n: 3, at: 1.5 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.3, 0.7], y: 250 }, { fn: 'snake', type: 'bee', n: 6, side: 1, at: 1.5 }],
      [{ fn: 'shield', type: 'umbrella', xs: [0.2, 0.5, 0.8] }, { fn: 'kamikaze', type: 'bomb', n: 4, at: 1.5 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.2, 0.5, 0.8], y: 230, drop: 'power' }],
      [{ fn: 'snake', type: 'bee', n: 8, side: 1 }, { fn: 'snake', type: 'bee', n: 8, side: -1, at: 0.6 }, { fn: 'dive', type: 'crow', n: 4, at: 2.5 }],
      [{ fn: 'kamikaze', type: 'bomb', n: 6 }, { fn: 'row', type: 'cloudlet', n: 6, y: 220, at: 1 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.5], y: 220, drop: 'shield' }, { fn: 'shield', type: 'umbrella', xs: [0.25, 0.75], at: 1 }],
      [{ fn: 'dive', type: 'crow', n: 7 }, { fn: 'vee', type: 'cloudlet', n: 7, y: 280, at: 2 }],
      [{ fn: 'turret', type: 'balloon', xs: [0.25, 0.75], y: 210 }, { fn: 'turret', type: 'gramophone', xs: [0.5], y: 330, at: 1.5, drop: 'power' }],
      [{ fn: 'kamikaze', type: 'bomb', n: 8 }, { fn: 'snake', type: 'bee', n: 6, side: 1, at: 2 }],
      [{ fn: 'shield', type: 'umbrella', xs: [0.15, 0.38, 0.62, 0.85] }, { fn: 'dive', type: 'crow', n: 4, at: 2.5 }],
      [{ fn: 'turret', type: 'gramophone', xs: [0.25, 0.75], y: 240 }, { fn: 'row', type: 'cloudlet', n: 6, y: 380, at: 1 }, { fn: 'kamikaze', type: 'bomb', n: 4, at: 3, drop: 'heart' }]
    ]
  }
];

const BOSSES = {
  goose: {
    name: 'Гусь Хонкинс', title: 'Мини-босс',
    phases: [{ hp: 1500, key: 'goose_fly', moves: 'goose_moves', size: 270 }]
  },
  baron: {
    name: 'Барон фон Тандербальд', title: 'Главный злодей',
    phases: [
      { hp: 1300, key: 'boss_p1', size: 330, name: 'Дирижабль' },
      { hp: 1200, key: 'boss_p2', size: 300, name: 'Летучая ванна' },
      { hp: 1600, key: 'boss_p3', size: 380, name: 'Грозовой Барон' }
    ]
  }
};

// Звуки: имя → файл(ы) в web/sounds/ (заполняется сборкой: sounds/manifest.json)
let SOUND_LIST = {};

// Тексты комикса
const STORY = [
  { img: 'story1', caps: [
    'Пушистые острова. Здесь всегда светит весёлое Солнышко.',
    'Но злой Барон фон Тандербальд поймал Солнышко сетью!',
    'Небо затянула гроза, а Барон открыл лавку зонтиков. Хитрец!'
  ] },
  { img: 'story2', caps: [
    'На облачном аэродроме три друга-аса увидели тучи.',
    'Бадди, Китти и Хоппер — по самолётам!',
    'Вперёд, Облачные асы! Вернём Солнышко!'
  ] }
];

// Дополнительные волны: уровень 2–4 минуты, нарастание к концу
(function () {
  const ins = (li, at, waves) => LEVELS[li].waves.splice(at, 0, ...waves);
  ins(0, 4, [
    [{ fn: 'row', type: 'cloudlet', n: 6, y: 210 }, { fn: 'row', type: 'cloudlet', n: 5, y: 330, at: 1.2 }, { fn: 'snake', type: 'bee', n: 5, side: 1, at: 3 }]
  ]);
  ins(0, 9, [
    [{ fn: 'vee', type: 'cloudlet', n: 7, y: 250 }, { fn: 'dive', type: 'crow', n: 3, at: 1.5 }, { fn: 'snake', type: 'bee', n: 6, side: -1, at: 3.5 }],
    [{ fn: 'turret', type: 'balloon', xs: [0.3, 0.7], y: 250 }, { fn: 'row', type: 'cloudlet', n: 5, y: 380, at: 2 }]
  ]);
  ins(0, 14, [
    [{ fn: 'snake', type: 'bee', n: 8, side: 1 }, { fn: 'snake', type: 'bee', n: 8, side: -1, at: 1 }, { fn: 'dive', type: 'crow', n: 4, at: 3 }],
    [{ fn: 'turret', type: 'balloon', xs: [0.2, 0.5, 0.8], y: 240, drop: 'battery' }, { fn: 'vee', type: 'cloudlet', n: 7, y: 400, at: 2 }]
  ]);
  ins(1, 3, [
    [{ fn: 'vee', type: 'cloudlet', n: 7, y: 250 }, { fn: 'kamikaze', type: 'bomb', n: 3, at: 2 }]
  ]);
  ins(1, 8, [
    [{ fn: 'shield', type: 'umbrella', xs: [0.25, 0.75] }, { fn: 'snake', type: 'bee', n: 7, side: 1, at: 1.5 }, { fn: 'kamikaze', type: 'bomb', n: 3, at: 4 }],
    [{ fn: 'turret', type: 'gramophone', xs: [0.3, 0.7], y: 230 }, { fn: 'dive', type: 'crow', n: 4, at: 2, drop: 'battery' }]
  ]);
  ins(1, 13, [
    [{ fn: 'turret', type: 'balloon', xs: [0.2, 0.8], y: 210 }, { fn: 'turret', type: 'gramophone', xs: [0.5], y: 330, at: 1 }, { fn: 'kamikaze', type: 'bomb', n: 4, at: 3 }]
  ]);
  ins(2, 4, [
    [{ fn: 'turret', type: 'gramophone', xs: [0.2, 0.8], y: 220 }, { fn: 'kamikaze', type: 'bomb', n: 5, at: 1.5 }, { fn: 'dive', type: 'crow', n: 3, at: 4 }]
  ]);
  ins(2, 9, [
    [{ fn: 'shield', type: 'umbrella', xs: [0.2, 0.5, 0.8] }, { fn: 'turret', type: 'balloon', xs: [0.35, 0.65], y: 200, at: 2, drop: 'battery' }],
    [{ fn: 'snake', type: 'bee', n: 9, side: -1 }, { fn: 'snake', type: 'bee', n: 9, side: 1, at: 0.8 }, { fn: 'kamikaze', type: 'bomb', n: 5, at: 2.5 }]
  ]);
  // сердечки в середине 2-го и 3-го уровней
  LEVELS[1].waves[8][0].drop = 'heart';
  LEVELS[2].waves[8][0].drop = 'heart';
  LEVELS[2].waves[12][0].drop = 'shield';
  ins(2, 14, [
    [{ fn: 'turret', type: 'gramophone', xs: [0.2, 0.5, 0.8], y: 230 }, { fn: 'dive', type: 'crow', n: 5, at: 2 }],
    [{ fn: 'shield', type: 'umbrella', xs: [0.3, 0.7] }, { fn: 'turret', type: 'balloon', xs: [0.15, 0.85], y: 260, at: 1 }, { fn: 'kamikaze', type: 'bomb', n: 6, at: 3, drop: 'power' }]
  ]);
})();
