// 原創像素貓與五級佈景。佈景座標是 160 × 72 的像素格，畫到畫布時放大 SCALE 倍
export const SCENE_WIDTH = 160
export const SCENE_HEIGHT = 72
export const SCALE = 6
export const CAT_WIDTH = 16
const FLOOR = 60 // 貓腳的位置
const INK = '#3a2417'
const FUR = '#f7b267'
const PINK = '#f28ca6'

const CAT = [
  '..#.......#.....',
  '.#.#.....#.#....',
  '.#..#####..#....',
  '.#.........#....',
  '#...........#...',
  '#..##...##..#...',
  '#..##...##..#...',
  '#.....#.....#...',
  '#....#.#....#...',
  '.#.........#..#.',
  '.#.........#...#',
  '.#.........#..#.',
  '.#.........###..',
  '.#..#...#..#....',
  '..##.###.##.....',
]
const CAT_STEP = '...##.###.##....' // 走路時的另一格腳

const HEAD_ROWS = 9 // 低頭吃東西時往下移的部分

// x、y 是畫布像素；unit 是貓的一格像素大小（隨成長變大）
// eating：null 代表沒在吃；'down'／'up' 是咬一口的兩格
export function drawCat(ctx, { x, unit, flip, step, hop, eating = null }) {
  const top = (FLOOR - hop) * SCALE - CAT.length * unit
  const headDrop = eating === 'down' ? 2 : eating === 'up' ? 1 : 0
  const cell = (color, column, row, width = 1) => {
    const left = flip ? CAT_WIDTH - column - width : column
    const px = Math.round(x + left * unit)
    const py = Math.round(top + row * unit)
    ctx.fillStyle = color
    ctx.fillRect(px, py, Math.round(x + (left + width) * unit) - px, Math.round(top + (row + 1) * unit) - py)
  }
  const paint = (line, row, offset) => {
    const body = line.slice(0, 13) // 尾巴不填色
    const first = body.indexOf('#')
    const last = body.lastIndexOf('#')
    if (row > 2 && first >= 0) cell(FUR, first, row + offset, last - first + 1)
    if (row === 1) { cell(PINK, 2, row + offset); cell(PINK, 10, row + offset) } // 耳朵內側
    if (row === 2) {
      cell(PINK, 2, row + offset); cell(FUR, 3, row + offset)
      cell(FUR, 9, row + offset); cell(PINK, 10, row + offset)
    }
    Array.from(line).forEach((pixel, column) => { if (pixel === '#') cell(INK, column, row + offset) })
  }
  const lines = CAT.map((line, row) => (step && row === CAT.length - 1 ? CAT_STEP : line))
  // 先畫身體再畫頭，低頭時頭才會蓋在身體前面
  lines.forEach((line, row) => { if (row >= HEAD_ROWS) paint(line, row, 0) })
  lines.forEach((line, row) => { if (row < HEAD_ROWS) paint(line, row, headDrop) })
}

// 食物放在地板左前方，愛心越多吃得越好
export const FOOD_CENTER = 34
const FOOD_BOTTOM = 71
const FOOD_SCALE = 1.5 // 食物的一格像素大小，放大才看得清楚
const FOOD_COLORS = { k: INK, w: '#fff', g: '#9aa3ab', b: '#8a5a3b', o: '#e8913f', r: '#d9412e', s: '#c9d1d8', y: '#e8b84a' }
const FOODS = [
  // 魚骨頭
  [
    'k....k..k..kkk..',
    'kk...k..k..kwwk.',
    '.kkkkkkkkkkkwkk.',
    'kk...k..k..kwwk.',
    'k....k..k..kkk..',
  ],
  // 缺角舊碗裝乾飼料
  [
    '....bb.bb.......',
    '..bbbbbbbbbb....',
    '.kkkkkkkkkk..kk.',
    '.kggggggggkkggk.',
    '..kggggggggggk..',
    '...kkkkkkkkkk...',
  ],
  // 打開的魚肉罐頭
  [
    '..........kssk..',
    '.........kssk...',
    '...kkkkkkkk.....',
    '..kooooooook....',
    '..kssssssssk....',
    '..krrwwwwrrk....',
    '..krrrrrrrrk....',
    '..kkkkkkkkkk....',
  ],
  // 白盤子上的烤魚
  [
    '....kkkkkk......',
    '..kkooooookk..kk',
    '.kokobobobookkok',
    '..kkooooookk..kk',
    'kkkkkkkkkkkkkkkk',
    'kwwwwwwwwwwwwwwk',
    '.kkkkkkkkkkkkkk.',
  ],
  // 金盤子上的龍蝦
  [
    '..rr.......rr...',
    '.rrrr.k.k.rrrr..',
    '.r..r.rrr.r..r..',
    '..rr.rkrkr.rr...',
    '....rrrrrrr.....',
    'yyyryrrrrryryyy.',
    'yyyyyyrrryyyyyy.',
    '.kkkkkkkkkkkkk..',
  ],
]

// 吃東西時貓站的位置（佈景座標）：身體中央對準食物
export function eatingSpot(unit) {
  return FOOD_CENTER - (CAT_WIDTH * unit) / SCALE / 2 + unit / SCALE
}

export function drawFood(ctx, level) {
  const rows = FOODS[level]
  const left = FOOD_CENTER - (rows[0].length * FOOD_SCALE) / 2
  rows.forEach((line, row) => Array.from(line).forEach((pixel, column) => {
    if (pixel === '.') return
    ctx.fillStyle = FOOD_COLORS[pixel]
    ctx.fillRect(left + column * FOOD_SCALE, FOOD_BOTTOM - (rows.length - row) * FOOD_SCALE, FOOD_SCALE, FOOD_SCALE)
  }))
}

// 依持有的愛心決定佈景：0、1–3、4–7、8–12、13 以上
export function sceneLevel(hearts) {
  if (hearts <= 0) return 0
  if (hearts <= 3) return 1
  if (hearts <= 7) return 2
  if (hearts <= 12) return 3
  return 4
}

const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']

export function drawScene(ctx, level) {
  const rect = (color, x, y, width, height) => { ctx.fillStyle = color; ctx.fillRect(x, y, width, height) }
  const box = (color, x, y, width, height) => { rect(INK, x - 1, y - 1, width + 2, height + 2); rect(color, x, y, width, height) }
  const stamp = (color, x, y, rows) => rows.forEach((line, row) => Array.from(line).forEach((pixel, column) => { if (pixel === '#') rect(color, x + column, y + row, 1, 1) }))
  const sun = (x, y) => { rect('#ffd166', x + 2, y, 6, 10); rect('#ffd166', x, y + 2, 10, 6) }
  const cloud = (x, y) => { rect('#fff', x + 3, y, 10, 3); rect('#fff', x, y + 3, 18, 4) }

  const scenes = [
    // 紙箱空地
    () => {
      rect('#d9d5d0', 0, 0, 160, 72); rect('#b7ada2', 0, 56, 160, 16); rect(INK, 0, 55, 160, 1)
      cloud(18, 8); cloud(112, 14)
      box('#c49a6c', 104, 42, 34, 18); rect('#a87f52', 104, 42, 34, 3); rect(INK, 120, 42, 1, 18)
      stamp(INK, 98, 36, ['#####', '.####', '..###', '...##']); stamp(INK, 138, 36, ['#####', '####.', '###..', '##...'])
      for (const [x, y] of [[8, 62], [70, 68], [52, 63], [88, 67], [148, 63]]) rect('#8a8078', x, y, 4, 2)
      stamp('#7d8a52', 20, 50, ['#..#.#', '.#.##.', '..##..'])
    },
    // 簡陋小屋
    () => {
      rect('#cbb59a', 0, 0, 160, 72)
      for (let x = 0; x < 160; x += 16) rect('#a98f72', x, 0, 1, 55)
      rect('#9c7c5c', 0, 56, 160, 16); rect(INK, 0, 55, 160, 1)
      for (let y = 62; y < 72; y += 6) rect('#7d6148', 0, y, 160, 1)
      box('#8fa3ad', 14, 12, 26, 20); rect(INK, 26, 12, 1, 20)
      stamp(INK, 28, 13, ['#.....', '.#....', '..#...', '..##..', '....#.', '.....#'])
      stamp('#6b5442', 128, 4, ['......#', '.....#.', '....#..', '....##.', '......#', '.....#.'])
      box('#c49a6c', 118, 44, 20, 11); rect(INK, 118, 49, 20, 1)
      box('#8d99a6', 96, 62, 12, 6); rect('#5d86a8', 97, 63, 10, 2); rect('#5d86a8', 101, 8, 2, 3)
    },
    // 溫馨房間
    () => {
      rect('#fbe9db', 0, 0, 160, 72); rect('#e9c9a4', 0, 56, 160, 16); rect(INK, 0, 55, 160, 1)
      box('#bfe0f0', 13, 11, 28, 22); sun(28, 13); rect(INK, 26, 11, 1, 22); rect(INK, 13, 22, 28, 1)
      rect('#b63811', 9, 9, 4, 28); rect('#b63811', 41, 9, 4, 28)
      box('#b63811', 129, 42, 8, 12); rect('#4f8a5b', 130, 32, 6, 9); rect('#4f8a5b', 126, 35, 4, 4); rect('#4f8a5b', 136, 34, 4, 5)
      box('#b63811', 66, 62, 42, 5); rect('#f2a07b', 70, 64, 34, 1)
      box('#fff', 96, 12, 18, 14); stamp('#b63811', 101, 16, HEART)
    },
    // 花園小屋
    () => {
      rect('#bfe0f0', 0, 0, 160, 72); sun(134, 6); cloud(58, 7); rect('#8cbf6a', 0, 52, 160, 20)
      for (let x = 2; x < 160; x += 11) box('#fff', x, 44, 4, 11)
      rect('#fff', 0, 47, 160, 2)
      box('#f7e3c6', 12, 28, 34, 26)
      for (let row = 0; row < 14; row++) rect('#b63811', Math.round(29 - row * 1.5 - 1), 14 + row, row * 3 + 3, 1)
      box('#8a5a3b', 24, 38, 10, 16); box('#bfe0f0', 36, 34, 7, 7)
      box('#8a5a3b', 132, 34, 6, 22); box('#4f8a5b', 122, 16, 26, 20); rect('#4f8a5b', 128, 12, 14, 4)
      rect('#b63811', 127, 22, 3, 3); rect('#b63811', 140, 28, 3, 3)
      for (const [x, y, color] of [[56, 62, '#e4572e'], [68, 67, '#ffd166'], [108, 64, '#fff'], [150, 66, '#e4572e'], [8, 64, '#ffd166'], [48, 68, '#fff']]) {
        rect(color, x, y + 1, 3, 1); rect(color, x + 1, y, 1, 3)
      }
    },
    // 豪華宅邸
    () => {
      rect('#7a2f3f', 0, 0, 160, 72)
      for (let x = 8; x < 160; x += 16) rect('#8d3b4c', x, 0, 4, 55)
      rect('#e8b84a', 0, 52, 160, 3); rect('#efe6da', 0, 56, 160, 16)
      for (let x = 0; x < 160; x += 16) for (let y = 56; y < 72; y += 8) rect('#d3c6b6', x + ((y / 8) % 2) * 8, y, 8, 8)
      rect(INK, 0, 55, 160, 1)
      box('#1f2f5c', 14, 10, 24, 26); rect('#ffd166', 29, 14, 5, 5); rect('#fff', 19, 18, 1, 1); rect('#fff', 32, 28, 1, 1); rect('#fff', 20, 30, 1, 1)
      rect('#e8b84a', 9, 7, 6, 32); rect('#e8b84a', 37, 7, 6, 32); rect('#e8b84a', 9, 7, 34, 3); rect('#e8b84a', 9, 36, 34, 3)
      rect('#e8b84a', 79, 0, 2, 8); rect('#e8b84a', 68, 8, 24, 2)
      for (const x of [68, 79, 90]) rect('#fff3b0', x, 4, 2, 4)
      for (const x of [72, 80, 87]) rect('#bfe0f0', x, 11, 1, 3)
      box('#e8b84a', 112, 16, 26, 18); box('#7a2f3f', 115, 19, 20, 12)
      stamp('#f7b267', 121, 22, ['#.....#', '##...##', '#######', '#.###.#', '#######', '.#####.'])
      box('#5a3d8a', 122, 42, 24, 13); rect('#7658b0', 124, 38, 20, 4); rect('#e8b84a', 122, 55, 3, 2); rect('#e8b84a', 143, 55, 3, 2)
      box('#b01e2e', 54, 61, 56, 8); rect('#e8b84a', 54, 62, 56, 1); rect('#e8b84a', 54, 67, 56, 1)
    },
  ]
  scenes[level]()
}
