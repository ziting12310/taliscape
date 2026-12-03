/* build-portraits.mjs —— 烘焙答题面板的像素肖像（四阶段童年的你 + 两位老师）
 * 输出：assets/flashback/{kid_kindergarten,kid_primary,kid_middle,kid_high,teacher_now,teacher_memory}.png
 * 1 AU = 3px，单张 64×76 AU → 192×228 px
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { Raster, encodePNG } from './lib/raster.mjs';

const OUT = 'assets/flashback';
const CELL = { w: 64, h: 76 };
const SCALE = 3;

function r(ctx, x, y, w, h, color) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* 胸像：背景 → 脑后发 → 肩 → 颈 → 头 → 头发/五官 → 光影 */
function bust(ctx, o) {
  r(ctx, 0, 0, CELL.w, CELL.h, o.bg);
  r(ctx, 0, 0, CELL.w, 24, o.bgTop);
  for (let y = 4; y < 24; y += 6) r(ctx, 0, y, CELL.w, 1, 'rgba(255,255,255,0.10)');
  // 背景：中心柔光 + 四边压暗
  r(ctx, 14, 6, 36, 46, 'rgba(255,255,255,0.08)');
  r(ctx, 0, 0, CELL.w, 2, 'rgba(0,0,0,0.16)');
  r(ctx, 0, CELL.h - 2, CELL.w, 2, 'rgba(0,0,0,0.20)');
  r(ctx, 0, 0, 2, CELL.h, 'rgba(0,0,0,0.14)');
  r(ctx, CELL.w - 2, 0, 2, CELL.h, 'rgba(0,0,0,0.14)');

  // 脑后发（必须在头之前画）
  if (o.braid) {
    r(ctx, 15, 27, 4, 10, o.hair);
    r(ctx, 15, 27, 1, 10, o.hairHi);
    r(ctx, 45, 27, 4, 10, o.hair);
    r(ctx, 45, 27, 1, 10, o.hairHi);
    r(ctx, 14, 36, 5, 3, o.ribbon);
    r(ctx, 45, 36, 5, 3, o.ribbon);
    r(ctx, 14, 36, 5, 1, 'rgba(255,255,255,0.35)');
    r(ctx, 45, 36, 5, 1, 'rgba(255,255,255,0.35)');
  }
  if (o.ponytail) {
    r(ctx, 43, 20, 6, 16, o.hair);
    r(ctx, 43, 20, 1, 16, o.hairHi);
    r(ctx, 43, 34, 6, 2, o.ribbon || o.clothesDark);
  }
  if (o.bob) {
    r(ctx, 17, 22, 4, 16, o.hair);
    r(ctx, 43, 22, 4, 16, o.hair);
    r(ctx, 17, 22, 1, 16, o.hairHi);
    r(ctx, 43, 22, 1, 16, o.hairHi);
  }

  // 颈（短颈，收在肩线里）
  r(ctx, 29, 41, 8, 11, o.skinDark);
  r(ctx, 30, 41, 6, 9, o.skin);
  r(ctx, 29, 48, 8, 3, 'rgba(0,0,0,0.16)');

  // 肩：三阶像素阶梯，比方块有肩线
  r(ctx, 12, 48, 40, 26, o.clothesDark);
  r(ctx, 13, 47, 38, 2, o.clothesDark);
  r(ctx, 14, 46, 36, 1, o.clothesDark);
  r(ctx, 13, 48, 38, 24, o.clothes);
  r(ctx, 14, 47, 36, 1, o.clothesHi);
  r(ctx, 13, 48, 2, 24, o.clothesHi);
  r(ctx, 12, 72, 40, 4, 'rgba(0,0,0,0.26)');

  // 领口：一圈浅色领边 + V 字开口
  r(ctx, 24, 46, 16, 3, o.collar);
  r(ctx, 24, 46, 16, 1, o.clothesHi);
  r(ctx, 28, 49, 8, 2, o.clothesDark);
  r(ctx, 29, 51, 6, 1, o.collar);
  r(ctx, 30, 52, 4, 1, o.clothesDark);

  // 头：24×25 at (20,16)，四角切
  r(ctx, 20, 16, 24, 25, o.outline);
  r(ctx, 21, 17, 22, 23, o.skin);
  r(ctx, 21, 17, 22, 1, o.skinHi);
  r(ctx, 21, 17, 1, 23, o.skinHi);
  r(ctx, 42, 18, 1, 22, o.skinDark);
  // 耳朵
  r(ctx, 18, 27, 3, 6, o.skin);
  r(ctx, 18, 27, 1, 6, o.skinDark);
  r(ctx, 43, 27, 3, 6, o.skin);
  r(ctx, 45, 27, 1, 6, o.skinDark);

  // 头发：发顶 + 刘海（压在眉上）
  r(ctx, 19, 13, 26, 11, o.outline);
  r(ctx, 20, 14, 24, 8, o.hair);
  r(ctx, 20, 14, 24, 2, o.hairHi);
  r(ctx, 20, 21, 22, 3, o.hair);
  r(ctx, 20, 21, 22, 1, o.hairHi);
  r(ctx, 22, 24, 6, 1, o.hair);
  r(ctx, 34, 24, 8, 1, o.hair);
  if (o.clip) {
    r(ctx, 23, 20, 5, 2, o.clip);
    r(ctx, 23, 20, 5, 1, 'rgba(255,255,255,0.50)');
  }

  // 眉
  r(ctx, 24, 27, 6, 1, o.brow || o.hair);
  r(ctx, 35, 27, 6, 1, o.brow || o.hair);

  // 眼
  r(ctx, 24, 30, 5, 5, '#20242e');
  r(ctx, 24, 31, 2, 2, 'rgba(255,255,255,0.85)');
  r(ctx, 35, 30, 5, 5, '#20242e');
  r(ctx, 35, 31, 2, 2, 'rgba(255,255,255,0.85)');
  // 眼下淡影
  r(ctx, 24, 36, 5, 1, 'rgba(0,0,0,0.10)');
  r(ctx, 35, 36, 5, 1, 'rgba(0,0,0,0.10)');

  // 腮红
  r(ctx, 22, 34, 4, 2, o.blush);
  r(ctx, 38, 34, 4, 2, o.blush);

  // 嘴
  r(ctx, 30, 37, 4, 1, o.mouth);
  r(ctx, 31, 38, 2, 1, 'rgba(0,0,0,0.10)');

  // 额头高光 / 下巴投影
  r(ctx, 25, 18, 14, 1, 'rgba(255,255,255,0.16)');
  r(ctx, 22, 39, 20, 1, 'rgba(0,0,0,0.10)');
}

/* 老师专属：盘发 + 眼镜 + 手里的粉笔 */
function teacherExtra(ctx, o, memory) {
  r(ctx, 21, 10, 22, 4, o.outline);
  r(ctx, 22, 11, 20, 2, o.hair);
  r(ctx, 22, 11, 20, 1, o.hairHi);
  r(ctx, 17, 15, 4, 11, o.hair);
  r(ctx, 17, 15, 1, 11, o.hairHi);
  r(ctx, 43, 15, 4, 11, o.hair);
  r(ctx, 43, 15, 1, 11, o.hairHi);

  // 眼镜
  r(ctx, 23, 29, 8, 8, '#20242e');
  r(ctx, 24, 30, 6, 6, 'rgba(200,215,225,0.26)');
  r(ctx, 34, 29, 8, 8, '#20242e');
  r(ctx, 35, 30, 6, 6, 'rgba(200,215,225,0.26)');
  r(ctx, 30, 32, 5, 1, '#20242e');
  r(ctx, 25, 31, 2, 2, 'rgba(255,255,255,0.65)');
  r(ctx, 36, 31, 2, 2, 'rgba(255,255,255,0.65)');

  // 手 + 粉笔
  r(ctx, 46, 62, 9, 7, o.skinDark);
  r(ctx, 47, 63, 7, 5, o.skin);
  r(ctx, 50, 55, 2, 9, memory ? '#d8cdb4' : '#f4efe4');
  r(ctx, 50, 55, 2, 2, '#ffffff');

  if (memory) {
    for (let i = 0; i < 3; i++) r(ctx, 0, 0, CELL.w, CELL.h, 'rgba(216,196,150,0.07)');
  }
}

const KID = {
  skin: '#f2cfae', skinHi: '#fbe3c8', skinDark: '#d3a67f', outline: '#2a1d14',
  mouth: '#b0664e', blush: 'rgba(232,126,116,0.45)'
};

const PORTRAITS = {
  kid_kindergarten: {
    ...KID,
    bg: '#efe2c6', bgTop: '#f7ecd4',
    clothes: '#f0a89a', clothesHi: '#ffc4b4', clothesDark: '#bd7a6d',
    collar: '#fbe6d6',
    hair: '#5a3a24', hairHi: '#7d5636',
    braid: true, ribbon: '#e05a76'
  },
  kid_primary: {
    ...KID,
    bg: '#dfe8c8', bgTop: '#eaf1d8',
    clothes: '#8fc4b4', clothesHi: '#b3ddcd', clothesDark: '#5f9184',
    collar: '#f4f8ec',
    hair: '#4a3220', hairHi: '#6c4c30',
    ponytail: true, ribbon: '#3f7a68',
    clip: '#f2c14e'
  },
  kid_middle: {
    ...KID,
    bg: '#d5e2ef', bgTop: '#e2ecf6',
    clothes: '#7d9fc7', clothesHi: '#a8c6e6', clothesDark: '#57779c',
    collar: '#eff4f9',
    hair: '#3b2a1e', hairHi: '#5a4632',
    bob: true, clip: '#9fb6d2'
  },
  kid_high: {
    ...KID,
    bg: '#e3dde9', bgTop: '#eee8f2',
    clothes: '#8b8cae', clothesHi: '#b0b2d0', clothesDark: '#63647f',
    collar: '#eae8f2',
    hair: '#2c1f16', hairHi: '#493629',
    ponytail: true,
    mouth: '#9d5b47'
  },
  teacher_now: {
    skin: '#e9c2a0', skinHi: '#f6dcc0', skinDark: '#c69a77', outline: '#231a13',
    mouth: '#9c4a3e', blush: 'rgba(190,100,90,0.30)',
    bg: '#2b241f', bgTop: '#3a3029',
    clothes: '#40332a', clothesHi: '#5b4a3c', clothesDark: '#2b211b',
    collar: '#e6e0d2',
    hair: '#211812', hairHi: '#42301f',
    brow: '#211812'
  },
  teacher_memory: {
    skin: '#e3c6a6', skinHi: '#f0dcc3', skinDark: '#bda07f', outline: '#33261b',
    mouth: '#96584a', blush: 'rgba(180,120,100,0.26)',
    bg: '#cdbf9f', bgTop: '#d9cdb1',
    clothes: '#6f5c44', clothesHi: '#8f7a5c', clothesDark: '#544430',
    collar: '#efe6d2',
    hair: '#6b5747', hairHi: '#8d735d',
    brow: '#6b5747'
  }
};

mkdirSync(OUT, { recursive: true });

for (const [name, o] of Object.entries(PORTRAITS)) {
  const raster = new Raster(CELL.w, CELL.h, SCALE);
  bust(raster, o);
  if (name.startsWith('teacher')) teacherExtra(raster, o, name === 'teacher_memory');
  const file = `${OUT}/${name}.png`;
  writeFileSync(file, encodePNG(raster));
  console.log(`${file}  ${CELL.w * SCALE}×${CELL.h * SCALE}`);
}

console.log('肖像构建完成');
