/* js/paper/art.js —— 纸雕（papercraft）美术零件库
 *
 * 每个零件都是一张「印刷卡纸」：用 paperkit-2d 的 drawnPiece/printCard 画成
 * 带切割边（深棕细线 + 受光侧浅唇口）、分层拼贴（3 层以上色阶 + 对比纹样）的
 * 小纸片，再预生成 阴影剪影 / 轻模糊 版本，交给 PaperRenderer 贴到地面上。
 *
 * 坐标系：每张卡 x 以 0 为中心、y 从 0 向上（单位 = 世界单位）。
 */
import * as P2 from '../../papercraft/assets/lib/paperkit-2d.js';

const D = P2.draw2;
const SHEET = P2.paperSheet({ size: 512, color: '#fbf4e8', seed: 9 });

/* 这套世界自己的色板（不用示例世界的 hex） */
export const PAL = {
  page: '#ded2b4',          // 校园草坪纸（浅燕麦）
  pageWarm: '#d7c49b',
  pageGreen: '#b9bd93',
  path: '#f0e2c0',
  floor: '#c49a68',         // 教室木地板
  floorDark: '#ab7d4c',
  floorLight: '#d3ac79',
  rug: '#5d8577',           // 墨绿地毯
  rugTrim: '#efe0bd',
  wall: '#f2e4c8',          // 米色墙面纸
  wallShade: '#e0cfae',
  wain: '#b0804f',          // 木墙裙
  wainHi: '#c99a63',
  board: '#3d4d46',         // 黑板墨绿
  boardFrame: '#a6703c',
  chalk: '#f7efd8',
  chalkY: '#ecd07a',
  chalkPink: '#e2a3a0',
  ink: '#3a2412',
  shadow: '#6e3010',
  kraft: '#c9a77c',
  uniform: ['#39507a', '#7a3a41', '#2f5245'],
  seat: ['#4a7a68', '#5b8b77', '#6f9d88', '#3f6a5c'],
  seatDark: ['#35604f', '#426e5c', '#507d69', '#2e5346'],
  accentBlue: '#46709e',
  accentRed: '#a2483f',
  wood: '#b8875a',
  woodLight: '#d0a06d',
  woodDark: '#8a5d33',
  leaf: ['#7d9663', '#67804f', '#93a877'],
  leafDark: '#4c6340',
  farLeaf: '#9aa98f',
  water: '#7d9c9b',
  waterDark: '#5f8080',
};

const GRADE = 'saturate(1.16) contrast(1.05)';
const scaleDraw = (fn, k) => (gg, ink) => { gg.save(); gg.scale(k, k); fn(gg, ink); gg.restore(); };

/* 把 printCard 的结果做成可缓存的卡纸 sprite：清晰版 + 轻模糊版 + 阴影剪影 */
function finish(pr, { soft = 2.2 } = {}) {
  const box = pr.box;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const w = pr.canvas.width, h = pr.canvas.height;
  const graded = mk(w, h);
  { const x = graded.getContext('2d'); x.filter = GRADE; x.drawImage(pr.canvas, 0, 0); }
  const softImg = mk(w, h);
  { const x = softImg.getContext('2d'); x.filter = `blur(2.4px) ${GRADE}`; x.drawImage(pr.canvas, 0, 0); }
  // 阴影：半分辨率剪影，染成这个世界自己的暖赭色
  const sh = mk(w / 2, h / 2);
  {
    const x = sh.getContext('2d');
    x.filter = 'blur(2px)';
    x.drawImage(pr.canvas, 0, 0, w / 2, h / 2);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = PAL.shadow;
    x.fillRect(0, 0, sh.width, sh.height);
  }
  const warn = pr.canvas.width > 1900 ? 2 : 1;
  return { box, img: graded, soft: softImg, shadow: sh, q: pr.pxPerUnit * warn, mean: pr.mean };
}

/** 一张按「画出来」的方式做的卡纸零件（坐标：x 居中、y 从 0 向上；单位=世界单位） */
export function piece(draw, { w, h, ppu = 34, res = 64, layer = {}, name = '' } = {}) {
  const [pts, paint] = P2.drawnPiece((gg, ink) => draw(gg, ink), { w, h, res, layer, name });
  return finish(P2.printCard(pts, { pxPerUnit: ppu, sheet: SHEET, seed: Math.round(w * 97 + h * 31), paint }));
}

/* ---------------------------------------------------------------------------------------------
 * 1. 教室里的东西
 * ------------------------------------------------------------------------------------------- */

/** 座椅：tint 索引取同族青绿四档；variant 2 = 椅背挂书包 */
export function seatSprite(tint = 0, variant = 0) {
  const panel = PAL.seat[tint], dark = PAL.seatDark[tint];
  return piece(scaleDraw((gg, ink) => {
    // —— 椅腿（后两条宽、前两条窄，木色，和椅面拉出对比）
    gg.fillStyle = ink(PAL.woodDark);
    D.rect(gg, -0.76, 0, 0.17, 0.9, 0.04);
    D.rect(gg, 0.59, 0, 0.17, 0.9, 0.04);
    gg.fillStyle = ink(P2.shade(PAL.woodDark, -0.2));
    D.rect(gg, -0.76, 0.32, 1.52, 0.1, 0.03);
    // —— 椅面下的横板（挡住腿间空当，也做出厚度）
    gg.fillStyle = ink(P2.shade(panel, -0.34));
    D.rect(gg, -0.9, 0.5, 1.8, 0.6, 0.05);
    // —— 椅面正面（把它当成一块厚纸板：正面深、顶面浅、前沿有切口）
    gg.fillStyle = ink(P2.mix(panel, '#2a1608', 0.28));
    D.rect(gg, -0.98, 0.92, 1.96, 0.24, 0.05);
    gg.fillStyle = ink(P2.mix(panel, '#fff6df', 0.26));
    D.poly(gg, [[-1.0, 1.16], [-0.86, 1.66], [0.86, 1.66], [1.0, 1.16]]);
    // 顶面前沿的浅唇口 + 两侧的板缝
    gg.fillStyle = ink(P2.mix(panel, '#fffdf2', 0.55), 'print');
    D.rect(gg, -0.98, 1.16, 1.96, 0.07);
    gg.fillStyle = ink(P2.rgba(P2.shade(panel, -0.5), 0.5), 'print');
    for (let i = 0; i < 4; i++) D.rect(gg, -0.78 + i * 0.5, 1.2, 0.05, 0.4);
    // —— 靠背（比椅面窄一档，才不像柜子）
    gg.fillStyle = ink(P2.mix(panel, '#2a1608', 0.08));
    D.rect(gg, -0.78, 1.5, 1.56, 0.84, 0.1);
    gg.fillStyle = ink(P2.mix(panel, '#fff6df', 0.34));
    for (let i = -1; i <= 1; i++) D.rect(gg, i * 0.46 - 0.06, 1.62, 0.12, 0.6, 0.04);
    // 靠背顶边的受光（纸的切口）
    gg.fillStyle = ink(P2.mix(panel, '#fffdf2', 0.6));
    D.rect(gg, -0.78, 2.32, 1.56, 0.07, 0.03);
    gg.fillStyle = ink(P2.rgba(P2.shade(panel, -0.55), 0.45), 'print');
    D.rect(gg, -0.78, 2.26, 1.56, 0.06);
    // —— 右下角蓝标记（这一格是可交互座椅）
    gg.fillStyle = ink(PAL.accentBlue, 'print');
    D.rect(gg, 0.58, 1.2, 0.24, 0.15, 0.04);
    if (variant === 2) { // 椅背挂书包（红）
      gg.fillStyle = ink(PAL.accentRed);
      D.rect(gg, 0.52, 1.62, 0.44, 0.54, 0.09);
      gg.fillStyle = ink(P2.shade(PAL.accentRed, -0.22));
      D.rect(gg, 0.57, 1.72, 0.34, 0.16, 0.04);
      gg.fillStyle = ink(PAL.chalkY, 'print');
      D.rect(gg, 0.6, 1.94, 0.24, 0.06);
    } else if (variant === 3) { // 椅背挂书包（蓝）
      gg.fillStyle = ink(PAL.accentBlue);
      D.rect(gg, -0.96, 1.62, 0.44, 0.54, 0.09);
      gg.fillStyle = ink(P2.shade(PAL.accentBlue, -0.22));
      D.rect(gg, -0.91, 1.72, 0.34, 0.16, 0.04);
    } else if (variant === 4) { // 椅背搭一件外套（藏青，垂到椅面）
      gg.fillStyle = ink('#41598a');
      D.rect(gg, -0.62, 1.24, 1.24, 0.66, 0.1);
      gg.fillStyle = ink(P2.shade('#41598a', -0.3), 'print');
      D.rect(gg, -0.62, 1.28, 1.24, 0.1);
      gg.fillStyle = ink('#efe6cd', 'print');
      D.rect(gg, -0.16, 1.34, 0.32, 0.5);
      gg.fillStyle = ink(P2.shade('#41598a', 0.25), 'print');
      D.rect(gg, -0.5, 1.62, 0.24, 0.12);
    }
  }, 1.16), { w: 2.4, h: 2.75, ppu: 38, name: 'seat', layer: { lip: 0.5, shade: 0.8 } });
}

/** 课桌：厚桌面 + 抽屉挡板 + 四条腿；kind 变化桌面小物 */
export function deskSprite(kind = 0) {
  return piece(scaleDraw((gg, ink) => {
    // 四条腿（前后错开，露一点桌面下的空）
    gg.fillStyle = ink(PAL.woodDark);
    D.rect(gg, -0.94, 0, 0.17, 0.72, 0.04);
    D.rect(gg, 0.77, 0, 0.17, 0.72, 0.04);
    gg.fillStyle = ink(P2.shade(PAL.woodDark, -0.3));
    D.rect(gg, -0.62, 0, 0.14, 0.6, 0.03);
    D.rect(gg, 0.48, 0, 0.14, 0.6, 0.03);
    // 抽屉挡板
    gg.fillStyle = ink(PAL.wood);
    D.rect(gg, -1.02, 0.56, 2.04, 0.62, 0.06);
    gg.fillStyle = ink(P2.mix(PAL.wood, '#30180c', 0.22));
    D.rect(gg, -0.46, 0.66, 0.92, 0.4, 0.05);
    gg.fillStyle = ink(P2.mix(PAL.woodLight, '#fff6e0', 0.4));
    D.rect(gg, -0.34, 0.72, 0.68, 0.08, 0.03);
    // 厚桌面：立面深、顶面浅、前沿切口
    gg.fillStyle = ink(P2.mix(PAL.wood, '#2a1608', 0.3));
    D.rect(gg, -1.1, 1.16, 2.2, 0.16, 0.04);
    gg.fillStyle = ink(PAL.woodLight);
    D.poly(gg, [[-1.14, 1.32], [-1.0, 1.62], [1.0, 1.62], [1.14, 1.32]]);
    gg.fillStyle = ink(P2.mix(PAL.woodLight, '#fffdf2', 0.5), 'print');
    D.rect(gg, -1.1, 1.32, 2.2, 0.06);
    // 木纹
    gg.fillStyle = ink(P2.rgba(PAL.woodDark, 0.45), 'print');
    for (let i = 0; i < 3; i++) D.rect(gg, -0.94, 1.4 + i * 0.08, 1.88, 0.02);
    // 桌面小物（换色换形，给教室添颜色）
    if (kind === 0) {
      gg.fillStyle = ink('#f4ecd6'); D.rect(gg, -0.62, 1.66, 0.8, 0.18, 0.03);
      gg.fillStyle = ink(PAL.accentBlue, 'print'); D.rect(gg, -0.12, 1.7, 0.28, 0.1, 0.02);
      gg.fillStyle = ink(PAL.accentRed); D.rect(gg, 0.34, 1.64, 0.16, 0.22, 0.04);
    }
    if (kind === 1) {
      gg.fillStyle = ink(PAL.accentRed); D.rect(gg, -0.78, 1.64, 0.5, 0.24, 0.04);
      gg.fillStyle = ink('#f7efd8', 'print'); D.rect(gg, -0.72, 1.71, 0.44, 0.1);
      gg.fillStyle = ink('#7a9463'); D.rect(gg, -0.14, 1.66, 0.34, 0.2, 0.04);
    }
    if (kind === 2) {
      gg.fillStyle = ink('#37543f'); D.rect(gg, -0.2, 1.66, 0.4, 0.26, 0.05);
      gg.fillStyle = ink('#e6d6a8', 'print'); D.rect(gg, -0.16, 1.76, 0.32, 0.1);
      gg.fillStyle = ink(PAL.chalkY); D.rect(gg, 0.34, 1.66, 0.3, 0.14, 0.03);
    }
  }, 1.34), { w: 2.85, h: 2.2, ppu: 38, name: 'desk' });
}

/** 坐着的同学：后脑 + 肩 + 校服（三色）+ 领口 + 头顶高光 */
export function studentSprite(uniform = 0, hair = 0) {
  const U = PAL.uniform[uniform];
  const hairCol = ['#5b3a26', '#2f2620', '#7a512f'][hair];
  return piece(scaleDraw((gg, ink) => {
    // 椅背之后露出的肩背
    gg.fillStyle = ink(P2.mix(U, '#2a1608', 0.1));
    D.rect(gg, -0.62, 0.12, 1.24, 0.86, 0.16);
    gg.fillStyle = ink(U);
    D.rect(gg, -0.58, 0.2, 1.16, 0.7, 0.14);
    // 白领口
    gg.fillStyle = ink('#e6ecf4');
    D.poly(gg, [[-0.3, 0.9], [-0.1, 1.02], [0.1, 1.02], [0.3, 0.9], [0.22, 0.84], [-0.22, 0.84]]);
    // 脖子（要咬进后脑与肩背里，否则会被切开）
    gg.fillStyle = ink('#e3bb92');
    D.rect(gg, -0.18, 0.92, 0.36, 0.5, 0.05);
    // 后脑（下缘咬进脖子）
    gg.fillStyle = ink(hairCol);
    D.ell(gg, 0, 1.62, 0.42, 0.4);
    gg.fillStyle = ink(P2.mix(hairCol, '#ffffff', 0.4));
    D.ell(gg, 0, 1.9, 0.24, 0.12);          // 头顶高光
    gg.fillStyle = ink(P2.shade(hairCol, -0.18), 'print');
    D.ell(gg, 0, 1.44, 0.34, 0.14);          // 发尾
    gg.fillStyle = ink(P2.mix('#e6ecf4', '#3a2412', 0.25), 'print');
    D.rect(gg, -0.42, 1.62, 0.8, 0.05);      // 校服领的浅线
    if (hair === 0) { gg.fillStyle = ink(hairCol); D.ell(gg, 0, 0.98, 0.16, 0.28); } // 马尾
    if (hair === 2) { // 发箍
      gg.fillStyle = ink(PAL.accentBlue, 'print');
      D.rect(gg, -0.4, 1.86, 0.8, 0.06);
    }
    // 耳
    gg.fillStyle = ink('#dcb28b');
    D.ell(gg, -0.4, 1.64, 0.08, 0.12); D.ell(gg, 0.4, 1.64, 0.08, 0.12);
  }, 1.42), { w: 2.2, h: 3.1, ppu: 38, name: 'student' });
}

/** 过道上的书堆 / 书包 */
export function clutterSprite(kind = 0) {
  return piece((gg, ink) => {
    if (kind === 0) {
      gg.fillStyle = ink('#e7d9b4'); D.rect(gg, -0.6, 0, 1.2, 0.26, 0.03);
      gg.fillStyle = ink(PAL.accentRed); D.rect(gg, -0.52, 0.26, 1.04, 0.24, 0.03);
      gg.fillStyle = ink('#3f6a8e'); D.rect(gg, -0.46, 0.5, 0.92, 0.22, 0.03);
    } else if (kind === 1) {
      gg.fillStyle = ink(PAL.accentBlue); D.rect(gg, -0.42, 0, 0.84, 0.94, 0.16);
      gg.fillStyle = ink(P2.mix(PAL.accentBlue, '#2a1608', 0.22)); D.rect(gg, -0.34, 0.2, 0.68, 0.36, 0.06);
      gg.fillStyle = ink('#d8c79f'); D.rect(gg, -0.1, 0.52, 0.2, 0.36, 0.04);
    } else {
      gg.fillStyle = ink('#8a6a42'); D.rect(gg, -0.5, 0, 1.0, 0.34, 0.05);
      gg.fillStyle = ink('#e2d3ab'); D.rect(gg, -0.44, 0.34, 0.88, 0.3, 0.04);
    }
  }, { w: 1.4, h: 1.1, ppu: 38, name: 'clutter' });
}

/* ---------------------------------------------------------------------------------------------
 * 2. 人物
 * ------------------------------------------------------------------------------------------- */

/** 主角：背对（朝黑板走）/ 正面（朝我们走）两种卡纸 */
export function heroSprite(front = false) {
  return piece(scaleDraw((gg, ink) => {
    // 腿（本体卡里的短腿，摆动的那两条是独立卡）
    gg.fillStyle = ink('#2a3346');
    D.rect(gg, -0.22, 0, 0.2, 0.72, 0.05);
    D.rect(gg, 0.02, 0, 0.2, 0.72, 0.05);
    // 校服
    gg.fillStyle = ink('#39507a');
    D.rect(gg, -0.44, 0.62, 0.88, 1.08, 0.16);
    gg.fillStyle = ink('#e6ecf4');
    D.poly(gg, [[-0.3, 1.62], [-0.1, 1.76], [0.1, 1.76], [0.3, 1.62], [0.22, 1.5], [-0.22, 1.5]]);
    gg.fillStyle = ink('#2c3f60', 'print');
    D.rect(gg, 0, 0.72, 0.04, 0.86);
    // 手臂
    gg.fillStyle = ink('#39507a');
    D.rect(gg, -0.56, 0.78, 0.18, 0.66, 0.06);
    D.rect(gg, 0.38, 0.78, 0.18, 0.66, 0.06);
    gg.fillStyle = ink('#e3bb92');
    D.ell(gg, -0.47, 0.72, 0.1, 0.1); D.ell(gg, 0.47, 0.72, 0.1, 0.1);
    // 头
    gg.fillStyle = ink('#e9c6a0');
    D.ell(gg, 0, 2.06, 0.4, 0.42);
    if (front) {
      gg.fillStyle = ink('#5b3a26');
      D.rect(gg, -0.42, 1.94, 0.84, 0.2, 0.08);         // 刘海
      gg.fillStyle = ink('#2a1608', 'print');
      D.ell(gg, -0.15, 2.0, 0.05, 0.06); D.ell(gg, 0.15, 2.0, 0.05, 0.06);
      gg.fillStyle = ink(PAL.accentRed, 'print');
      D.rect(gg, -0.07, 1.84, 0.14, 0.04);
    } else {
      gg.fillStyle = ink('#5b3a26');
      D.ell(gg, 0, 2.1, 0.42, 0.4);
      gg.fillStyle = ink(P2.mix('#5b3a26', '#ffffff', 0.3));
      D.ell(gg, 0, 2.32, 0.26, 0.12);
      // 书包
      gg.fillStyle = ink(PAL.accentBlue);
      D.rect(gg, -0.34, 0.7, 0.68, 0.8, 0.14);
      gg.fillStyle = ink(P2.shade(PAL.accentBlue, -0.18));
      D.rect(gg, -0.26, 0.86, 0.52, 0.3, 0.06);
    }
  }, 1.52), { w: 1.9, h: 3.8, ppu: 44, name: front ? 'hero front' : 'hero back' });
}

/** 主角的摆动腿卡 */
export function heroLegSprite() {
  return piece(scaleDraw((gg, ink) => {
    gg.fillStyle = ink('#2a3346');
    D.rect(gg, -0.1, 0.24, 0.2, 0.62, 0.05);
    gg.fillStyle = ink('#241d17');
    D.rect(gg, -0.13, 0, 0.28, 0.24, 0.06);
  }, 1.34), { w: 0.52, h: 1.2, ppu: 44, name: 'hero leg' });
}

/** 老师：板书背对 / 回头正面 */
export function teacherSprite(turned = false) {
  return piece(scaleDraw((gg, ink) => {
    // 裤 / 腿
    gg.fillStyle = ink('#3f4654');
    D.rect(gg, -0.44, 0, 0.36, 1.5, 0.06);
    D.rect(gg, 0.08, 0, 0.36, 1.5, 0.06);
    // 西服上衣
    gg.fillStyle = ink('#7a3a41');
    D.rect(gg, -0.62, 1.32, 1.24, 1.34, 0.2);
    gg.fillStyle = ink(P2.mix('#7a3a41', '#ffffff', 0.28));
    D.rect(gg, -0.62, 2.5, 1.24, 0.14, 0.06);
    // 手臂
    gg.fillStyle = ink('#7a3a41');
    if (turned) {
      D.rect(gg, 0.48, 1.4, 0.2, 1.0, 0.07);
      D.rect(gg, -0.7, 1.4, 0.2, 1.0, 0.07);
    } else {
      D.rect(gg, 0.44, 1.44, 0.2, 0.94, 0.07);
      D.rect(gg, 0.2, 2.16, 0.5, 0.18, 0.06); // 抬起的右臂
    }
    // 手
    gg.fillStyle = ink('#e8c6a0');
    if (turned) { D.ell(gg, 0.58, 1.32, 0.1, 0.1); D.ell(gg, -0.6, 1.32, 0.1, 0.1); }
    else { D.ell(gg, 0.7, 2.2, 0.11, 0.1); }
    // 粉笔
    gg.fillStyle = ink('#f7efd8', 'print');
    if (!turned) D.rect(gg, 0.74, 2.24, 0.16, 0.05);
    // 脖子
    gg.fillStyle = ink('#e8c6a0');
    D.rect(gg, -0.13, 2.6, 0.26, 0.2, 0.05);
    // 头
    gg.fillStyle = ink('#e9c6a0');
    D.ell(gg, 0, 2.94, 0.38, 0.42);
    // 头发 + 盘发
    gg.fillStyle = ink('#4a2f1e');
    D.ell(gg, 0, 3.1, 0.4, 0.36);
    if (!turned) { gg.fillStyle = ink('#4a2f1e'); D.ell(gg, 0, 3.34, 0.22, 0.2); }
    else {
      gg.fillStyle = ink('#4a2f1e');
      D.rect(gg, -0.4, 3.08, 0.8, 0.18, 0.08);
      gg.fillStyle = ink('#2a1608', 'print');
      D.ell(gg, -0.14, 2.98, 0.05, 0.06); D.ell(gg, 0.14, 2.98, 0.05, 0.06);
      D.rect(gg, -0.1, 2.78, 0.2, 0.04);     // 嘴
      gg.fillStyle = ink('#e8c6a0', 'print');
      D.rect(gg, -0.06, 2.56, 0.12, 0.1);     // 下巴
    }
  }, 1.56), { w: 2.6, h: 5.75, ppu: 40, name: turned ? 'teacher turned' : 'teacher board' });
}

/* ---------------------------------------------------------------------------------------------
 * 3. 校园（教室外围一圈）
 * ------------------------------------------------------------------------------------------- */

/** 校园大树：树干 + 三阶树冠 + 叶片纹样（32 位造型，不做成「条纹柱子」） */
export function treeSprite(seed = 0) {
  const leaf = PAL.leaf[seed % 3], leafD = P2.shade(leaf, -0.16), leafL = P2.mix(leaf, '#fff6dd', 0.3);
  return piece((gg, ink) => {
    // 树干
    gg.fillStyle = ink('#7a5232');
    D.poly(gg, [[-0.3, 0], [0.3, 0], [0.2, 2.1], [-0.2, 2.1]]);
    gg.fillStyle = ink('#8f623c', 'print');
    D.rect(gg, -0.12, 0.3, 0.1, 1.6);
    // 三阶树冠
    gg.fillStyle = ink(leafD);
    D.poly(gg, [[-1.7, 2.0], [-1.05, 3.3], [0, 3.9], [1.05, 3.3], [1.7, 2.0], [0, 2.3]]);
    gg.fillStyle = ink(leaf);
    D.poly(gg, [[-1.5, 2.3], [-0.95, 3.4], [0, 3.95], [0.95, 3.4], [1.5, 2.3], [0, 2.6]]);
    gg.fillStyle = ink(leafL);
    D.poly(gg, [[-0.9, 3.1], [-0.3, 3.7], [0.35, 3.35], [0, 2.9]]);
    // 叶片（可数的大块纹样）
    gg.fillStyle = ink(P2.shade(leaf, -0.3), 'print');
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.28;
      D.ell(gg, Math.cos(a) * 0.95, 2.85 + Math.sin(a) * 0.55, 0.16, 0.1);
    }
  }, { w: 3.8, h: 4.2, ppu: 40, name: 'tree' });
}

/** 灌木/绿篱（低矮卡纸，平底） */
export function hedgeSprite(seed = 0) {
  const w = 3.4, h = 1.5;
  const r = P2.rng(seed + 3);
  const pts = P2.roughen(P2.shape.mound(r, { w, h, lobes: 9, depth: 0.14 }), r);
  return finish(P2.printCard(pts, {
    pxPerUnit: 38, sheet: SHEET, seed: seed + 11,
    paint: (P) => {
      const leaf = PAL.leaf[seed % 3];
      P.parts((gg, ink) => {
        gg.fillStyle = ink(P2.shade(leaf, -0.12));
        D.rect(gg, -w / 2, 0, w, h * 0.72, 0.2);
        gg.fillStyle = ink(leaf);
        D.ell(gg, -0.6, h * 0.62, 1.0, 0.62);
        gg.fillStyle = ink(P2.mix(leaf, '#f7f2d8', 0.22));
        D.ell(gg, 0.75, h * 0.6, 0.85, 0.52);
        gg.fillStyle = ink(P2.shade(leaf, -0.3), 'print');
        for (let i = 0; i < 12; i++) D.ell(gg, -1.5 + (i / 12) * 3 + 0.1, 0.35 + (i % 3) * 0.3, 0.1, 0.13);
      });
      P.rim({ width: 0.06, skip: (x0, y0, x1, y1) => Math.abs(y0) < 1e-6 && Math.abs(y1) < 1e-6 });
    },
  }));
}

/** 路灯（细柱 + 锥形灯罩 + 暖光晕） */
export function lampSprite() {
  return piece((gg, ink) => {
    gg.fillStyle = ink('#4a4038');
    D.rect(gg, -0.09, 0, 0.18, 3.1, 0.05);
    gg.fillStyle = ink('#5d5248');
    D.rect(gg, -0.3, 0, 0.6, 0.16, 0.05);
    gg.fillStyle = ink('#3c342c');
    D.poly(gg, [[-0.42, 2.9], [0.42, 2.9], [0.26, 3.3], [-0.26, 3.3]]);
    gg.fillStyle = ink('#f3d79a');
    D.ell(gg, 0, 2.98, 0.17, 0.14);
    gg.fillStyle = ink(PAL.accentRed, 'print');
    D.rect(gg, -0.1, 3.32, 0.2, 0.08);
  }, { w: 1.0, h: 3.5, ppu: 40, name: 'lamp' });
}

/** 长椅 */
export function benchSprite() {
  return piece((gg, ink) => {
    gg.fillStyle = ink('#7a5232');
    D.rect(gg, -1.2, 0, 0.16, 0.7, 0.04); D.rect(gg, 1.04, 0, 0.16, 0.7, 0.04);
    gg.fillStyle = ink(PAL.woodLight);
    D.rect(gg, -1.34, 0.66, 2.68, 0.2, 0.04);
    gg.fillStyle = ink(PAL.wood);
    D.rect(gg, -1.3, 0.86, 2.6, 0.34, 0.05);
    gg.fillStyle = ink(P2.shade(PAL.wood, -0.2), 'print');
    for (let i = 0; i < 6; i++) D.rect(gg, -1.3 + i * 0.44, 0.9, 0.03, 0.3);
  }, { w: 2.8, h: 1.3, ppu: 40, name: 'bench' });
}

/** 远处大树（窗外/墙头，尺寸大、允许模糊） */
export function farTreeSprite(seed = 0) {
  const leaf = PAL.farLeaf, r = P2.rng(seed + 5);
  return piece((gg, ink) => {
    gg.fillStyle = ink('#8a7350');
    D.rect(gg, -0.4, 0, 0.8, 4.6, 0.1);
    gg.fillStyle = ink(P2.shade(leaf, -0.1));
    D.ell(gg, 0, 7.0, 3.2, 2.6);
    gg.fillStyle = ink(leaf);
    D.ell(gg, -0.4, 7.4, 2.9, 2.4);
    gg.fillStyle = ink(P2.mix(leaf, '#faf5e2', 0.35));
    D.ell(gg, 0.8, 7.9, 2.0, 1.5);
    gg.fillStyle = ink(P2.shade(leaf, -0.26), 'print');
    for (let i = 0; i < 14; i++) D.ell(gg, -2.6 + r() * 5.2, 6.0 + r() * 2.6, 0.3, 0.2);
  }, { w: 7.5, h: 9.6, ppu: 26, name: 'far tree' });
}

/** 窗外景：一整张印着「天空-远山-湖-草坡-看书同学」的卡纸，立在墙后，透过窗洞看到它 */
export function backdropSprite({ w = 45, h = 8.6 } = {}) {
  const r = P2.rng(77);
  const pts = P2.shape.rect(w, h);
  return finish(P2.printCard(pts, {
    pxPerUnit: 24, sheet: SHEET, seed: 33,
    paint: (P) => {
      const { box } = P;
      P.parts((gg, ink) => {
        // 天空（分色阶）
        gg.fillStyle = ink('#e7efee');
        D.rect(gg, box.x0, 6.1, box.w, h - 6.1);
        gg.fillStyle = ink('#d6e2e1');
        D.rect(gg, box.x0, 6.1, box.w, 0.8);
        // 云
        gg.fillStyle = ink('#f7f6ec');
        for (let i = 0; i < 5; i++) D.ell(gg, box.x0 + 4 + i * 9.4 + r() * 2, 7.1 + r() * 0.8, 2.1, 0.5);
        // 远山（两层）
        gg.fillStyle = ink('#c3c6a6');
        D.ell(gg, box.x0 + 8, 6.0, 9.0, 1.5);
        D.ell(gg, box.x0 + 27, 5.9, 10.0, 1.3);
        gg.fillStyle = ink('#aeb78f');
        D.ell(gg, box.x0 + 1, 5.9, 8.0, 1.1);
        D.ell(gg, box.x0 + 38, 5.95, 8.5, 1.2);
        // 湖
        gg.fillStyle = ink('#9fb4b0');
        D.rect(gg, box.x0, 3.15, box.w, 2.8);
        gg.fillStyle = ink('#829d99');
        D.rect(gg, box.x0, 3.15, box.w, 0.3);
        gg.fillStyle = ink(P2.rgba('#f2f4e8', 0.6), 'print');
        for (let i = 0; i < 64; i++) D.rect(gg, box.x0 + r() * box.w, 3.4 + r() * 2.3, 0.5 + r() * 1.1, 0.06);
        // 草坡
        gg.fillStyle = ink('#b8bb91');
        D.rect(gg, box.x0, 0, box.w, 3.2);
        gg.fillStyle = ink('#a8ad82', 'print');
        D.ell(gg, box.x0 + 12, 3.1, 12, 0.7);
        D.ell(gg, box.x0 + 33, 3.1, 10, 0.6);
        // 岸边芦苇
        gg.fillStyle = ink('#7d8a5c', 'print');
        for (let i = 0; i < 26; i++) {
          const x = box.x0 + 1 + r() * (box.w - 2);
          D.rect(gg, x, 2.9 + r() * 0.5, 0.07, 0.9 + r() * 0.5);
        }
        // 草坡上的小树
        for (const [tx, ts] of [[6, 1], [22, 1.2], [37, 0.9]]) {
          gg.fillStyle = ink('#8a7350');
          D.rect(gg, box.x0 + tx - 0.08 * ts, 2.2, 0.16 * ts, 1.5 * ts);
          gg.fillStyle = ink('#8fa36f');
          D.ell(gg, box.x0 + tx, 4.0 * ts, 1.35 * ts, 1.1 * ts);
          gg.fillStyle = ink('#a3b585');
          D.ell(gg, box.x0 + tx + 0.3 * ts, 4.25 * ts, 0.7 * ts, 0.55 * ts);
        }
        // 湖上的鸭子
        for (const [dx, dy] of [[13, 3.9], [15.2, 4.2]]) {
          gg.fillStyle = ink('#f5efdd');
          D.ell(gg, box.x0 + dx, dy, 0.34, 0.2);
          gg.fillStyle = ink('#e8b44a');
          D.rect(gg, box.x0 + dx + 0.3, dy - 0.02, 0.18, 0.09);
        }
        // 长椅上看书的人
        gg.fillStyle = ink('#8a7350');
        D.rect(gg, box.x0 + 30.5, 1.55, 2.3, 0.12);
        D.rect(gg, box.x0 + 30.7, 1.0, 0.1, 0.6); D.rect(gg, box.x0 + 32.5, 1.0, 0.1, 0.6);
        gg.fillStyle = ink('#3f5d7a');
        D.rect(gg, box.x0 + 31.2, 1.68, 0.62, 0.7, 0.14);
        gg.fillStyle = ink('#e9c6a0');
        D.ell(gg, box.x0 + 31.5, 2.55, 0.28, 0.3);
        gg.fillStyle = ink('#5b3a26');
        D.ell(gg, box.x0 + 31.5, 2.72, 0.29, 0.2);
        gg.fillStyle = ink('#f4ecd6');
        D.rect(gg, box.x0 + 31.6, 1.9, 0.56, 0.32);
      });
      P.rim({ width: 0.08, skip: (x0, y0, x1, y1) => Math.abs(y0) < 1e-6 || Math.abs(y1) < 1e-6 });
    },
  }));
}

/** 讲台（面对同学的讲桌，纸雕三层：箱体 + 台面 + 摊开的书） */
export function podiumSprite() {
  return piece((gg, ink) => {
    gg.fillStyle = ink(PAL.woodDark);
    D.rect(gg, -1.34, 0, 0.2, 0.5, 0.04);
    D.rect(gg, 1.14, 0, 0.2, 0.5, 0.04);
    gg.fillStyle = ink(PAL.wood);
    D.rect(gg, -1.5, 0.44, 3.0, 0.92, 0.06);
    gg.fillStyle = ink(P2.shade(PAL.wood, -0.24), 'print');
    D.rect(gg, -1.5, 1.06, 3.0, 0.2);
    gg.fillStyle = ink(PAL.wainHi);
    D.poly(gg, [[-1.58, 1.28], [-1.42, 1.58], [1.42, 1.58], [1.58, 1.28]]);
    gg.fillStyle = ink(P2.mix(PAL.woodLight, '#fffbea', 0.3), 'print');
    D.rect(gg, -1.42, 1.54, 2.84, 0.08);
    // 摊开的书 + 粉笔盒
    gg.fillStyle = ink('#f4ecd6');
    D.poly(gg, [[-0.72, 1.62], [-0.06, 1.78], [-0.66, 1.9]]);
    D.poly(gg, [[0.72, 1.62], [0.06, 1.78], [0.66, 1.9]]);
    gg.fillStyle = ink(P2.rgba('#8a5d33', 0.5), 'print');
    D.rect(gg, -0.5, 1.74, 0.4, 0.03); D.rect(gg, 0.1, 1.74, 0.4, 0.03);
    gg.fillStyle = ink(PAL.accentRed);
    D.rect(gg, 0.86, 1.6, 0.42, 0.24, 0.05);
    gg.fillStyle = ink('#f7efd8', 'print');
    D.rect(gg, 0.9, 1.72, 0.34, 0.05);
  }, { w: 3.3, h: 2.0, ppu: 38, name: 'podium' });
}

/** 盆栽（纸雕：陶盆 + 三层叶子），放在门口/讲台旁 */
export function plantSprite(seed = 0) {
  const r = P2.rng(seed + 31);
  return piece((gg, ink) => {
    gg.fillStyle = ink('#b06a44');
    D.poly(gg, [[-0.46, 0], [-0.52, 0.5], [0.52, 0.5], [0.46, 0]]);
    gg.fillStyle = ink(P2.shade('#b06a44', -0.25), 'print');
    D.rect(gg, -0.5, 0.42, 1.0, 0.1);
    const leaf = ['#7d9663', '#67804f', '#93a877'][seed % 3];
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + i * 0.3 + r() * 0.1;
      gg.fillStyle = ink(i % 2 ? leaf : P2.shade(leaf, -0.18));
      D.ell(gg, Math.cos(a) * 0.42, 0.9 + Math.sin(a * 1.4) * 0.42 + 0.3, 0.26, 0.34, a);
    }
    gg.fillStyle = ink(P2.mix(leaf, '#f7f2d8', 0.3), 'print');
    D.ell(gg, 0.1, 1.24, 0.16, 0.2);
  }, { w: 1.2, h: 1.6, ppu: 38, name: 'plant' });
}

/** 彩旗串（横挂在墙前，纸雕里最好用的那点颜色） */
export function buntingSprite({ w = 40, h = 2.6 } = {}) {
  const cols = [PAL.accentRed, PAL.accentBlue, '#d9a441', '#6f9d88', '#c98a5a', '#f4ecd6'];
  const pts = P2.shape.rect(w, h);
  return finish(P2.printCard(pts, {
    pxPerUnit: 20, sheet: SHEET, seed: 41,
    paint: (P) => {
      P.parts((gg, ink) => {
        // 绳
        gg.fillStyle = ink('#8a6a42');
        D.rect(gg, -w / 2, h - 0.2, w, 0.18, 0.06);
        // 三角旗
        const n = 15;
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + (i + 0.5) * (w / n);
          const sway = Math.sin(i * 1.7) * 0.14;
          const c = cols[i % cols.length];
          gg.fillStyle = ink(c);
          D.poly(gg, [[x - 0.88, h - 0.24], [x + 0.88, h - 0.24], [x + sway, 0.12]]);
          gg.fillStyle = ink(P2.rgba(P2.shade(c, -0.45), 0.4), 'print');
          D.poly(gg, [[x - 0.16, h - 0.26], [x + 0.26, h - 0.26], [x + sway, 0.12]]);
        }
      });
      P.rim({ width: 0.08, skip: (x0, y0, x1, y1) => Math.abs(y0) < 1e-6 || Math.abs(y1) < 1e-6 });
    },
  }));
}

/* ---------------------------------------------------------------------------------------------
 * 4. 后墙（含窗洞 / 门洞 / 黑板）
 * ------------------------------------------------------------------------------------------- */export function wallSprite({ w = 44.8, h = 8.0, windows = [], door = null, board = null } = {}) {
  const pts = P2.shape.rect(w, h);
  const holes = [];
  const panes = [];
  for (const win of windows) {
    const mid = (win.x0 + win.x1) / 2;
    const gap = 0.3;
    panes.push({ x0: win.x0, x1: mid - gap, y0: win.y0, y1: win.y1 });
    panes.push({ x0: mid + gap, x1: win.x1, y0: win.y0, y1: win.y1 });
  }
  for (const p of panes) holes.push([[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]]);
  if (door) holes.push([[door.x0, door.y0], [door.x1, door.y0], [door.x1, door.y1], [door.x0, door.y1]]);
  return finish(P2.printCard(pts, {
    pxPerUnit: 30, sheet: SHEET, seed: 21, holes,
    paint: (P) => {
      const { box } = P;
      P.parts((gg, ink) => {
        // 墙面纸
        gg.fillStyle = ink(PAL.wall);
        D.rect(gg, box.x0, 0, box.w, h);
        // 墙面很淡的竖向纸纹（印刷层，不许做成栅栏）
        gg.fillStyle = ink(P2.mix(PAL.wall, '#ffffff', 0.1));
        for (let x = box.x0 + 2.2; x < box.x1 - 1; x += 5.5) D.rect(gg, x, 1.4, 0.34, h - 1.7, 0.05);
        gc_tone: {
          gg.fillStyle = ink(P2.mix(PAL.wall, PAL.wallShade, 0.5));
          D.rect(gg, box.x0, h - 1.5, box.w, 1.0, 0.05);
        }
        // 木墙裙
        gg.fillStyle = ink(PAL.wain);
        D.rect(gg, box.x0, 0, box.w, 1.16);
        gg.fillStyle = ink(PAL.wainHi);
        D.rect(gg, box.x0, 1.06, box.w, 0.14, 0.03);
        gg.fillStyle = ink(P2.shade(PAL.wain, -0.22), 'print');
        for (let x = box.x0 + 1.4; x < box.x1; x += 2.8) D.rect(gg, x, 0.1, 0.06, 0.9);
        // 顶沿
        gg.fillStyle = ink(P2.shade(PAL.wall, -0.14));
        D.rect(gg, box.x0, h - 0.2, box.w, 0.2);
        // 窗框（画在洞外侧，洞把窗芯切空）
        for (const win of windows) {
          const fw = 0.28;
          gg.fillStyle = ink(PAL.boardFrame);
          D.rect(gg, win.x0 - fw, win.y0 - fw, (win.x1 - win.x0) + fw * 2, (win.y1 - win.y0) + fw * 2, 0.05);
          // 窗台
          gg.fillStyle = ink(PAL.wainHi);
          D.rect(gg, win.x0 - fw - 0.16, win.y0 - fw - 0.22, (win.x1 - win.x0) + fw * 2 + 0.32, 0.3, 0.05);
          gg.fillStyle = ink(P2.shade(PAL.boardFrame, -0.3), 'print');
          D.rect(gg, win.x0 - fw - 0.16, win.y0 - fw - 0.24, (win.x1 - win.x0) + fw * 2 + 0.32, 0.07);
        }
        // 门框
        if (door) {
          gg.fillStyle = ink(PAL.boardFrame);
          D.rect(gg, door.x0 - 0.26, door.y0, 0.26, door.y1 + 0.3);
          D.rect(gg, door.x1, door.y0, 0.26, door.y1 + 0.3);
          D.rect(gg, door.x0 - 0.26, door.y1, (door.x1 - door.x0) + 0.52, 0.3, 0.04);
        }
        // 黑板
        if (board) {
          gg.fillStyle = ink(PAL.boardFrame);
          D.rect(gg, board.x0, board.y0, board.x1 - board.x0, board.y1 - board.y0, 0.08);
          gg.fillStyle = ink(PAL.board);
          D.rect(gg, board.x0 + 0.22, board.y0 + 0.22, board.x1 - board.x0 - 0.44, board.y1 - board.y0 - 0.44, 0.04);
          // 板面纸感：中间浅一点
          gg.fillStyle = ink(P2.mix(PAL.board, '#ffffff', 0.14));
          D.rect(gg, board.x0 + 0.5, board.y0 + 1.4, board.x1 - board.x0 - 1.0, 1.6, 0.04);
          // 粉笔字：三色，成行
          const cols = [PAL.chalk, PAL.chalkY, PAL.chalkPink];
          for (let l = 0; l < 5; l++) {
            gg.fillStyle = ink(cols[l % 3], 'print');
            const y0 = board.y1 - 0.7 - l * 0.68;
            let x = board.x0 + 0.8 + (l % 2) * 0.5;
            for (let k = 0; k < 7 && x < board.x1 - 1.2; k++) {
              const len = 0.5 + ((l * 7 + k) % 4) * 0.28;
              D.rect(gg, x, y0, len, 0.15);
              x += len + 0.45;
            }
          }
          // 粉笔槽 + 彩色粉笔头
          gg.fillStyle = ink(P2.shade(PAL.boardFrame, -0.2));
          D.rect(gg, board.x0 + 0.1, board.y0 - 0.16, board.x1 - board.x0 - 0.2, 0.18, 0.04);
          gg.fillStyle = ink(PAL.chalk);
          D.rect(gg, board.x0 + 0.6, board.y0 - 0.1, 0.34, 0.09, 0.03);
          gg.fillStyle = ink(PAL.chalkY);
          D.rect(gg, board.x0 + 1.1, board.y0 - 0.1, 0.3, 0.09, 0.03);
          gg.fillStyle = ink(PAL.chalkPink);
          D.rect(gg, board.x0 + 1.6, board.y0 - 0.1, 0.32, 0.09, 0.03);
        }
        // 挂钟（黑板右上）
        {
          const cx = 11.0, cy = 6.15, rr = 0.62;
          gg.fillStyle = ink(P2.shade(PAL.wain, -0.2), 'print');
          D.ell(gg, cx, cy, rr + 0.09, rr + 0.09);
          gg.fillStyle = ink('#f8f1de', 'print');
          D.ell(gg, cx, cy, rr, rr);
          gg.strokeStyle = ink('#5a3a1c', 'print'); gg.lineWidth = 0.07;
          gg.beginPath(); gg.moveTo(cx, cy); gg.lineTo(cx + 0.28, cy + 0.22); gg.stroke();
          gg.beginPath(); gg.moveTo(cx, cy); gg.lineTo(cx, cy - 0.36); gg.stroke();
          gg.fillStyle = ink('#5a3a1c', 'print');
          D.ell(gg, cx, cy, 0.07, 0.07);
        }
        // 读书月海报（黑板与门之间）
        {
          const px = 13.2, py = 2.6, pw = 2.9, ph = 2.5;
          gg.fillStyle = ink('#e9dcc0', 'print');
          D.rect(gg, px, py, pw, ph);
          gg.fillStyle = ink('#4f6f8d', 'print');
          D.rect(gg, px + 0.18, py + ph - 0.72, pw - 0.36, 0.52);
          gg.fillStyle = ink('#a2483f', 'print');
          D.rect(gg, px + 0.18, py + 0.24, pw - 0.36, 1.4);
          gg.fillStyle = ink('#f5ecd2', 'print');
          D.rect(gg, px + 0.52, py + 1.16, pw - 1.04, 0.16);
          D.rect(gg, px + 0.72, py + 0.82, pw - 1.44, 0.12);
          D.rect(gg, px + 0.4, py + 0.5, pw - 0.8, 0.12);
          gg.fillStyle = ink('#f5ecd2', 'print');
          D.rect(gg, px + 0.5, py + ph - 0.56, pw - 1.0, 0.18);
        }
        // 两扇窗之间的窄条海报
        {
          const px = -13.3, pw = 1.5, py = 3.0, ph = 2.1;
          gg.fillStyle = ink('#efe5c8', 'print'); D.rect(gg, px, py, pw, ph);
          gg.fillStyle = ink('#7a9463', 'print'); D.rect(gg, px + 0.2, py + 1.2, pw - 0.4, 0.6);
          gg.fillStyle = ink(P2.rgba('#5a3a1c', 0.5), 'print');
          D.rect(gg, px + 0.28, py + 0.7, pw - 0.56, 0.1); D.rect(gg, px + 0.38, py + 0.42, pw - 0.76, 0.1);
        }
      });
      P.rim({ width: 0.1, skip: (x0, y0, x1, y1) => Math.abs(y0) < 1e-6 && Math.abs(y1) < 1e-6 });
    },
  }));
}
