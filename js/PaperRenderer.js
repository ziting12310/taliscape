/* js/PaperRenderer.js —— 纸雕（pop-up book / papercraft）渲染层
 *
 * 整个世界是一页摊开的立体书：印刷过的卡纸一片片立在印刷过的纸面上，
 * 相机从 40° 俯角看下去（40° 微透视），切割边是深棕细线 + 受光侧浅唇口，
 * 阴影是这个世界自己的暖赭色，上下有移轴浅景深的模糊带。
 *
 * 布局：
 *   后墙（含黑板 / 两扇窗洞 / 后门洞）立在 z = -16.9，两侧墙与前墙是翻折到纸面上的墙板，
 *   教室地面是印在纸页上的木地板 + 墨绿地毯，课桌/座椅/同学都是立在纸上的卡纸。
 *   墙外是校园：前庭走道、绿篱、长椅、路灯、大树（左右两翼 + 墙后的大树与湖）。
 *
 * 对外 API 与旧的 Renderer 保持一致（构造函数 + draw / updateHud / setHint / lighting.reset）。
 */
import * as P2 from '../papercraft/assets/lib/paperkit-2d.js';
import * as ART from './paper/art.js';
import { MAP, CellType } from './MapData.js';
import { GameState } from './GameState.js';
import { SHAME_MAX } from './ShameTracker.js';

const PAL = ART.PAL;

/* ---------- 画幅与世界 ---------- */
const VW = 1600, VH = 900;
const PITCH = 34, DIST = 70, ACROSS = 58, FOCUS = 0.53;
const sinP = Math.sin(PITCH * Math.PI / 180), cosP = Math.cos(PITCH * Math.PI / 180);
const S = VW / ACROSS;                      // 屏幕像素 / 世界单位（z = 0 处）
const CX = VW / 2;
const CY = VH * FOCUS;
const CK = (z) => DIST / (DIST - z * cosP);
const PX = (x, z) => [CX + x * S * CK(z), CY + z * sinP * S * CK(z)];
const depthK = CK;

/* ---------- 网格 → 世界 ---------- */
const CELL = 2.2;
const GX = (col) => (col - (MAP.cols - 1) / 2) * CELL;
const GZ = (row) => (row - (MAP.rows - 1) / 2) * CELL;

/* ---------- 房间 ---------- */
const ROOM = { x0: -21.4, x1: 21.4, z0: -16.6, z1: 16.6 };
const WALL = { z: -16.9, h: 10.4, x0: -21.5, x1: 21.5 };
const WINS = [{ x0: -19.2, x1: -12.9 }, { x0: -11.1, x1: -4.8 }];
const BOARD = { x0: -3.4, x1: 8.6, y0: 2.0, y1: 6.4 };
const DOOR = { x0: 16.4, x1: 19.4, y0: 0, y1: 6.1 };

/* ---------- 纸页范围 ---------- */
const GX0 = -33, GX1 = 33, GZ0 = -27, GZ1 = 25, GQ = 13;

const TEACHER_LABEL = { board: '板书', pace: '踱步', turn: '回头' };
const STATE_LABEL = { idle: '待机', playing: '上课中', result: '结算' };
const FONT = '"SimSun", "宋体", "NSimSun", monospace';

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class PaperRenderer {
  constructor(canvas, dom = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dom = dom;
    this.hint = '';
    this.hintUntil = 0;
    this.lighting = { reset() {}, level: 0, setShame() {}, update() {}, cssFilter() { return 'none'; }, draw() {} };
    canvas.width = VW;
    canvas.height = VH;
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    this._tface = 1;           // 老师朝向（1 = 背对我们，-1 = 正面）
    this._phasePrev = 'board';
    this._buildSprites();
    this._paintGround();
    this._groundLayer = null;
    this._pool = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, P2.rgba(PAL.shadow, 0.85));
      gr.addColorStop(0.55, P2.rgba(PAL.shadow, 0.4));
      gr.addColorStop(1, P2.rgba(PAL.shadow, 0));
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      return c;
    })();
  }

  setHint(text, ms = 1600) { this.hint = text; this.hintUntil = performance.now() + ms; }

  /* ===================== 零件（每位只印一次） ===================== */
  _buildSprites() {
    const seat = {}, desk = {}, stu = {}, clut = {};
    for (let t = 0; t < 4; t++) {
      seat[`c${t}`] = ART.seatSprite(t, 0);
      seat[`b${t}`] = ART.seatSprite(t, 2);
      seat[`n${t}`] = ART.seatSprite(t, 3);
      seat[`j${t}`] = ART.seatSprite(t, 4);
    }
    for (let k = 0; k < 3; k++) desk[k] = ART.deskSprite(k);
    for (let u = 0; u < 3; u++) for (let h = 0; h < 2; h++) stu[`${u}${h}`] = ART.studentSprite(u, h);
    for (let k = 0; k < 3; k++) clut[k] = ART.clutterSprite(k);
    this.sp = {
      seat, desk, stu, clut,
      seatOpen: ART.seatSprite(0, 1),
      heroBack: ART.heroSprite(false),
      heroFront: ART.heroSprite(true),
      heroLeg: ART.heroLegSprite(),
      teacherBack: ART.teacherSprite(false),
      teacherTurn: ART.teacherSprite(true),
      tree: [ART.treeSprite(0), ART.treeSprite(1), ART.treeSprite(2)],
      far: [ART.farTreeSprite(0), ART.farTreeSprite(1)],
      hedge: [ART.hedgeSprite(0), ART.hedgeSprite(1)],
      lamp: ART.lampSprite(),
      bench: ART.benchSprite(),
      backdrop: ART.backdropSprite({ w: WALL.x1 - WALL.x0 + 0.8, h: 9.4 }),
      podium: ART.podiumSprite(),
      bunting: ART.buntingSprite({ w: 42, h: 1.6 }),
      plant: [ART.plantSprite(0), ART.plantSprite(1)],
      wall: ART.wallSprite({
        w: WALL.x1 - WALL.x0, h: WALL.h,
        windows: [
          { x0: WINS[0].x0, x1: WINS[0].x1, y0: 2.6, y1: 7.3 },
          { x0: WINS[1].x0, x1: WINS[1].x1, y0: 2.6, y1: 7.3 },
        ],
        door: { x0: DOOR.x0, x1: DOOR.x1, y0: 0, y1: DOOR.y1 },
        board: { x0: BOARD.x0, x1: BOARD.x1, y0: BOARD.y0, y1: BOARD.y1 },
      }),
    };
  }

  /* ===================== 纸页（校园 + 教室地面） ===================== */
  _paintGround() {
    const W = (GX1 - GX0) * GQ, H = (GZ1 - GZ0) * GQ;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const X = (wx) => (wx - GX0) * GQ, Z = (wz) => (wz - GZ0) * GQ;
    const rnd = P2.rng(31);
    const band = (xa, xb, za, zb, col) => { x.fillStyle = col; x.fillRect(X(xa), Z(za), (xb - xa) * GQ, (zb - za) * GQ); };

    x.fillStyle = PAL.page; x.fillRect(0, 0, W, H);

    // 校园：整页铺一层草色，再用色斑做出深浅起伏
    x.fillStyle = P2.mix(PAL.pageGreen, PAL.pageWarm, 0.35);
    x.fillRect(0, 0, W, H);
    for (let i = 0; i < 220; i++) {
      const px = rnd() * W, py = rnd() * H, r = (3 + rnd() * 18) * GQ;
      const col = [PAL.pageGreen, '#a6b573', '#c2cb96', PAL.pageWarm][Math.floor(rnd() * 4)];
      const gr = x.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, P2.rgba(col, 0.30));
      gr.addColorStop(0.8, P2.rgba(col, 0.16));
      gr.addColorStop(1, P2.rgba(col, 0));
      x.fillStyle = gr; x.fillRect(px - r, py - r, 2 * r, 2 * r);
    }

    // 墙后的校园（不上湖：湖只出现在窗里的那张景片上）
    band(GX0, GX1, GZ0, -17.2, PAL.pageGreen);
    band(GX0, GX1, -25.5, -19.6, P2.mix(PAL.pageGreen, '#f6efd6', 0.3));
    for (let i = 0; i < 70; i++) {
      const wx = GX0 + rnd() * (GX1 - GX0), wz = -19.4 + rnd() * 2.2;
      x.fillStyle = P2.rgba(PAL.pageWarm, 0.5); x.fillRect(X(wx), Z(wz), 0.3 * GQ, 0.14 * GQ);
    }

    // 教室做成一块"立起来的纸板台"：底座唇边 + 落在草地上的软影
    const SLAB = 0.55;
    { const sd = x.createLinearGradient(0, Z(ROOM.z1 + SLAB), 0, Z(ROOM.z1 + SLAB + 2.8));
      sd.addColorStop(0, 'rgba(64,48,28,0.28)'); sd.addColorStop(1, 'rgba(64,48,28,0)');
      x.fillStyle = sd; x.fillRect(X(ROOM.x0 - SLAB - 1.8), Z(ROOM.z1 + SLAB), ((ROOM.x1 - ROOM.x0) + SLAB * 2 + 3.6) * GQ, 2.8 * GQ); }
    { const sl = x.createLinearGradient(X(ROOM.x0 - SLAB), 0, X(ROOM.x0 - SLAB - 1.8), 0);
      sl.addColorStop(0, 'rgba(64,48,28,0.24)'); sl.addColorStop(1, 'rgba(64,48,28,0)');
      x.fillStyle = sl; x.fillRect(X(ROOM.x0 - SLAB - 1.8), Z(ROOM.z0 - SLAB - 1.2), 1.8 * GQ, (ROOM.z1 - ROOM.z0 + SLAB * 2 + 1.2) * GQ); }
    { const sr = x.createLinearGradient(X(ROOM.x1 + SLAB), 0, X(ROOM.x1 + SLAB + 1.8), 0);
      sr.addColorStop(0, 'rgba(64,48,28,0.24)'); sr.addColorStop(1, 'rgba(64,48,28,0)');
      x.fillStyle = sr; x.fillRect(X(ROOM.x1 + SLAB), Z(ROOM.z0 - SLAB - 1.2), 1.8 * GQ, (ROOM.z1 - ROOM.z0 + SLAB * 2 + 1.2) * GQ); }
    band(ROOM.x0 - SLAB, ROOM.x1 + SLAB, ROOM.z0 - SLAB, ROOM.z1 + SLAB, '#e2d5b6');
    band(ROOM.x0 - SLAB, ROOM.x1 + SLAB, ROOM.z1 + SLAB - 0.3, ROOM.z1 + SLAB, '#a98b60');
    band(ROOM.x0 - SLAB, ROOM.x0, ROOM.z0 - SLAB, ROOM.z1 + SLAB, 'rgba(92,62,32,0.22)');
    band(ROOM.x1, ROOM.x1 + SLAB, ROOM.z0 - SLAB, ROOM.z1 + SLAB, 'rgba(92,62,32,0.22)');

    // 教室木地板
    band(ROOM.x0, ROOM.x1, ROOM.z0, ROOM.z1, PAL.floor);
    const plankCols = ['#c49a6b', '#bc9164', '#cca478', '#b78d5f', '#c69c6d'];
    let row = 0;
    for (let wz = ROOM.z0; wz < ROOM.z1; wz += 1.15, row++) {
      const zb = Math.min(ROOM.z1, wz + 1.15);
      band(ROOM.x0, ROOM.x1, wz, zb, plankCols[row % plankCols.length]);
      // 板缝
      x.strokeStyle = 'rgba(96,60,26,0.38)'; x.lineWidth = 0.055 * GQ;
      x.beginPath(); x.moveTo(X(ROOM.x0), Z(wz)); x.lineTo(X(ROOM.x1), Z(wz)); x.stroke();
      // 竖向接缝（错缝）
      const off = (row % 4) * 2.2;
      for (let wx = ROOM.x0 + off; wx < ROOM.x1; wx += 6.6) {
        x.strokeStyle = 'rgba(96,60,26,0.3)'; x.lineWidth = 0.05 * GQ;
        x.beginPath(); x.moveTo(X(wx), Z(wz)); x.lineTo(X(wx), Z(zb)); x.stroke();
      }
      // 木纹
      for (let i = 0; i < 5; i++) {
        const wx = ROOM.x0 + rnd() * (ROOM.x1 - ROOM.x0), wz2 = wz + 0.15 + rnd() * 0.9;
        x.strokeStyle = 'rgba(120,78,38,0.22)'; x.lineWidth = 0.04 * GQ;
        x.beginPath(); x.moveTo(X(wx), Z(wz2)); x.lineTo(X(wx + 1 + rnd() * 2), Z(wz2 + 0.1)); x.stroke();
      }
    }
    // 后墙投在地板上的那道暗（让墙真的"立"起来）
    { const gsh = x.createLinearGradient(0, Z(ROOM.z0), 0, Z(ROOM.z0 + 2.6));
      gsh.addColorStop(0, 'rgba(58,36,18,0.30)'); gsh.addColorStop(1, 'rgba(58,36,18,0)');
      x.fillStyle = gsh; x.fillRect(X(ROOM.x0), Z(ROOM.z0), (ROOM.x1 - ROOM.x0) * GQ, 2.6 * GQ); }

    // 窗光：两扇窗把光斜着摊在地板上（纸雕里最出气氛的一招）
    for (const [wx0, wx1] of [[WINS[0].x0, WINS[0].x1], [WINS[1].x0, WINS[1].x1]]) {
      const skew = 5.2;
      const path = [[wx0, ROOM.z0 + 0.15], [wx1, ROOM.z0 + 0.15], [wx1 + skew, ROOM.z0 + 9.4], [wx0 + skew, ROOM.z0 + 9.4]];
      const bgr = x.createLinearGradient(X(wx0), Z(ROOM.z0), X(wx1 + skew), Z(ROOM.z0 + 9.4));
      bgr.addColorStop(0, 'rgba(255,246,214,0.30)');
      bgr.addColorStop(0.55, 'rgba(255,242,206,0.16)');
      bgr.addColorStop(1, 'rgba(255,242,206,0)');
      x.fillStyle = bgr;
      x.beginPath();
      path.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz))));
      x.closePath(); x.fill();
      // 窗棂的影：两道光斑之间拉一道细影
      x.strokeStyle = 'rgba(120,80,40,0.10)'; x.lineWidth = 0.5 * GQ;
      x.beginPath(); x.moveTo(X((wx0 + wx1) / 2), Z(ROOM.z0 + 0.2));
      x.lineTo(X((wx0 + wx1) / 2 + skew), Z(ROOM.z0 + 9.4)); x.stroke();
    }

    // 地板上的散落纸张/橡皮屑（细节层）
    for (let i = 0; i < 22; i++) {
      const wx = ROOM.x0 + 2 + rnd() * (ROOM.x1 - ROOM.x0 - 4);
      const wz = ROOM.z0 + 2 + rnd() * (ROOM.z1 - ROOM.z0 - 4);
      x.save();
      x.translate(X(wx), Z(wz));
      x.rotate((rnd() - 0.5) * 0.7);
      x.fillStyle = rnd() < 0.7 ? 'rgba(248,241,220,0.9)' : 'rgba(226,210,176,0.85)';
      x.fillRect(-0.35 * GQ, -0.24 * GQ, 0.7 * GQ, 0.48 * GQ);
      x.strokeStyle = 'rgba(120,90,56,0.25)'; x.lineWidth = 1;
      x.strokeRect(-0.35 * GQ, -0.24 * GQ, 0.7 * GQ, 0.48 * GQ);
      x.restore();
    }

    // 墨绿地毯（往前铺到脚边，把近景那片空地收进"活动区"）
    const rug = { x0: -16.6, x1: 16.6, z0: 4.9, z1: 15.9 };
    band(rug.x0 - 0.35, rug.x1 + 0.35, rug.z0 - 0.35, rug.z1 + 0.35, PAL.rugTrim);
    band(rug.x0, rug.x1, rug.z0, rug.z1, PAL.rug);
    band(rug.x0 + 1.1, rug.x1 - 1.1, rug.z0 + 0.9, rug.z1 - 0.9, P2.mix(PAL.rug, '#ffffff', 0.12));
    x.strokeStyle = P2.rgba(PAL.rugTrim, 0.75); x.lineWidth = 0.12 * GQ;
    for (let wx = rug.x0 + 2.2; wx < rug.x1 - 1.6; wx += 2.6) {
      x.beginPath(); x.moveTo(X(wx), Z(rug.z0 + 1.2)); x.lineTo(X(wx + 1.2), Z(rug.z1 - 1.2)); x.stroke();
      x.beginPath(); x.moveTo(X(wx), Z(rug.z1 - 1.2)); x.lineTo(X(wx + 1.2), Z(rug.z0 + 1.2)); x.stroke();
    }

    // 切边：只留一条浅唇口和一道细线，不做整圈白框（白框会把地面读成卡片）
    x.strokeStyle = '#fbf1d9'; x.lineWidth = 0.14 * GQ;
    x.beginPath(); x.moveTo(X(ROOM.x0 - 0.55), Z(ROOM.z1 + 0.55)); x.lineTo(X(ROOM.x1 + 0.55), Z(ROOM.z1 + 0.55)); x.stroke();
    x.strokeStyle = 'rgba(58,36,18,0.34)'; x.lineWidth = 0.055 * GQ;
    x.strokeRect(X(ROOM.x0), Z(ROOM.z0), (ROOM.x1 - ROOM.x0) * GQ, (ROOM.z1 - ROOM.z0) * GQ);

    // 前墙：翻折到纸面上的那一片。这里只做"折痕 + 投影"，不做墙裙条纹，
    // 否则一条条横线会被看成台阶。
    const fp = { z0: ROOM.z1, z1: ROOM.z1 + 3.5 };
    band(ROOM.x0, ROOM.x1, fp.z0, fp.z1, PAL.page);
    band(ROOM.x0, ROOM.x1, fp.z1 - 1.15, fp.z1, P2.mix(PAL.wain, PAL.page, 0.55));
    // 折痕落在纸上的一道深线
    band(ROOM.x0, ROOM.x1, fp.z0, fp.z0 + 0.12, 'rgba(58,36,18,0.62)');
    // 墙在纸上压出的近浓远淡的影
    { const gsh = x.createLinearGradient(0, Z(fp.z0 + 0.12), 0, Z(fp.z0 + 2.4));
      gsh.addColorStop(0, 'rgba(58,36,18,0.24)'); gsh.addColorStop(1, 'rgba(58,36,18,0)');
      x.fillStyle = gsh; x.fillRect(X(ROOM.x0), Z(fp.z0 + 0.12), (ROOM.x1 - ROOM.x0) * GQ, 2.28 * GQ); }
    // 两扇印刷窗（只留极淡的形，不做窗棂，避免抢戏）
    for (const wg of [[-14, -6.5], [4.5, 12]]) {
      band(wg[0], wg[1], fp.z0 + 1.35, fp.z0 + 3.0, 'rgba(186,198,186,0.5)');
      band(wg[0], wg[1], fp.z0 + 1.35, fp.z0 + 1.45, 'rgba(120,96,64,0.28)');
    }

    // 两侧墙：折在纸上的两块窄墙板。留得太宽会被看成两条"通道"，所以只留 1.1
    for (const [side] of [['l'], ['r']]) {
      const wFar = 0.9, wNear = 1.5;
      const pts = side === 'l'
        ? [[ROOM.x0 - wFar, ROOM.z0], [ROOM.x0, ROOM.z0], [ROOM.x0, ROOM.z1], [ROOM.x0 - wNear, ROOM.z1]]
        : [[ROOM.x1, ROOM.z0], [ROOM.x1 + wFar, ROOM.z0], [ROOM.x1 + wNear, ROOM.z1], [ROOM.x1, ROOM.z1]];
      x.fillStyle = P2.mix(PAL.page, PAL.wain, 0.35);
      x.beginPath();
      pts.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz))));
      x.closePath(); x.fill();
      // 折痕（墙根）
      x.strokeStyle = 'rgba(58,36,18,0.5)'; x.lineWidth = 0.075 * GQ;
      const ex = side === 'l' ? ROOM.x0 : ROOM.x1;
      x.beginPath(); x.moveTo(X(ex), Z(ROOM.z0)); x.lineTo(X(ex), Z(ROOM.z1)); x.stroke();
      // 墙立起来以后，在室内地板上压出的一道影
      const sh = 1.7 * GQ * (side === 'l' ? 1 : -1);
      const gsd = x.createLinearGradient(X(ex), 0, X(ex) + sh, 0);
      gsd.addColorStop(0, 'rgba(58,36,18,0.26)'); gsd.addColorStop(1, 'rgba(58,36,18,0)');
      x.fillStyle = gsd;
      x.fillRect(Math.min(X(ex), X(ex) + sh), Z(ROOM.z0), Math.abs(sh), (ROOM.z1 - ROOM.z0) * GQ);
      // 墙板外侧的浅唇口（纸的厚度）
      x.strokeStyle = 'rgba(255,252,240,0.7)'; x.lineWidth = 0.1 * GQ;
      if (side === 'l') { x.beginPath(); x.moveTo(X(ROOM.x0 - wFar), Z(ROOM.z0)); x.lineTo(X(ROOM.x0 - wNear), Z(ROOM.z1)); x.stroke(); }
      else { x.beginPath(); x.moveTo(X(ROOM.x1 + wFar), Z(ROOM.z0)); x.lineTo(X(ROOM.x1 + wNear), Z(ROOM.z1)); x.stroke(); }
    }

    // 座位排距：每一排在纸面上留一道极浅的横向影，把座位读成"排"而不是散点
    for (let row = 0; row < MAP.rows; row++) {
      const zc = GZ(row) + 1.35;
      const gband = x.createLinearGradient(0, Z(zc), 0, Z(zc + 1.5));
      gband.addColorStop(0, 'rgba(66,40,20,0.10)');
      gband.addColorStop(0.6, 'rgba(66,40,20,0.045)');
      gband.addColorStop(1, 'rgba(66,40,20,0)');
      x.fillStyle = gband;
      x.fillRect(X(ROOM.x0), Z(zc), (ROOM.x1 - ROOM.x0) * GQ, 1.5 * GQ);
    }

    // 前庭走道（横贯 + 一条通往教室的岔路）
    const pathW = 2.5;
    const pathDraw = (za, zb) => {
      band(GX0, GX1, za - 0.2, zb + 0.2, 'rgba(251,243,219,0.9)');
      band(GX0, GX1, za, zb, PAL.path);
      for (let i = 0; i < 60; i++) {
        const wx = GX0 + rnd() * (GX1 - GX0), wz = za + rnd() * (zb - za);
        x.fillStyle = 'rgba(196,178,140,0.55)';
        x.fillRect(X(wx), Z(wz), (0.4 + rnd() * 0.8) * GQ, (0.12 + rnd() * 0.18) * GQ);
      }
    };
    pathDraw(fp.z1 + 2.0, fp.z1 + 2.0 + pathW);
    band(-1.25, 1.25, fp.z1, fp.z1 + 2.05, PAL.path);

    // 草地碎叶与花（只在户外）
    const outdoor = (wx, wz) => wz > fp.z1 + 0.2 || wz < -17.4 || wx < ROOM.x0 - 3.2 || wx > ROOM.x1 + 3.2;
    for (let i = 0; i < 900; i++) {
      const wx = GX0 + rnd() * (GX1 - GX0), wz = GZ0 + rnd() * (GZ1 - GZ0);
      if (!outdoor(wx, wz)) continue;
      if (rnd() < 0.72) {
        x.strokeStyle = rnd() < 0.5 ? 'rgba(108,124,74,0.8)' : 'rgba(140,154,88,0.75)';
        x.lineWidth = 0.045 * GQ;
        x.beginPath(); x.moveTo(X(wx), Z(wz)); x.lineTo(X(wx + (rnd() - 0.5) * 0.2), Z(wz) - (0.22 + rnd() * 0.22) * GQ); x.stroke();
      } else {
        x.fillStyle = rnd() < 0.5 ? '#f5ead0' : PAL.accentRed;
        for (let q = 0; q < 5; q++) {
          const t = q / 5 * 6.283;
          x.beginPath(); x.arc(X(wx) + Math.cos(t) * 0.11 * GQ, Z(wz) + Math.sin(t) * 0.11 * GQ, 0.06 * GQ, 0, 7); x.fill();
        }
      }
    }

    // 树根下的草地小丘：给树一个"站的地方"，否则树冠是浮着的圆片
    for (const [tx, tz, rr] of [[-27, -9, 2.6], [-27.4, 3.6, 2.6], [-25.2, -2, 1.6], [-25.6, 11, 1.6],
      [27.2, -6, 2.6], [27.6, 8.4, 2.6], [25.5, 1, 1.6], [26.4, 13.5, 2.4],
      [-30.5, -20.6, 2.2], [31, -20.4, 2.2]]) {
      const g = x.createRadialGradient(X(tx), Z(tz), 0, X(tx), Z(tz), rr * GQ);
      g.addColorStop(0, 'rgba(86,104,58,0.55)');
      g.addColorStop(0.65, 'rgba(104,120,66,0.34)');
      g.addColorStop(1, 'rgba(120,132,78,0)');
      x.fillStyle = g;
      x.save(); x.translate(X(tx), Z(tz)); x.scale(1, 0.55);
      x.beginPath(); x.arc(0, 0, rr * GQ, 0, 7); x.fill(); x.restore();
    }
    // 纸纤维
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = x.createPattern(this._sheet(), 'repeat');
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';

    this._groundSheet = c;
  }

  _sheet() {
    if (!this._sheetCanvas) this._sheetCanvas = P2.paperSheet({ size: 512, color: '#fbf4e8', seed: 9 });
    return this._sheetCanvas;
  }

  /* 把纸页按深度一条条投影到屏幕（透视不是仿射），再烘一层移轴模糊 */
  _buildGroundLayer() {
    const cv = this.canvas, w = cv.width, h = cv.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = PAL.page; x.fillRect(0, 0, w, h);
    if (this._groundSheet) {
      x.imageSmoothingQuality = 'medium';
      const N = 150, dz = (GZ1 - GZ0) / N;
      for (let i = 0; i < N; i++) {
        const z0 = GZ0 + i * dz, z1 = z0 + dz, zm = (z0 + z1) / 2;
        const k = depthK(zm);
        const y0 = CY + z0 * sinP * S * k, y2 = CY + z1 * sinP * S * k;
        x.drawImage(this._groundSheet, 0, (z0 - GZ0) * GQ, this._groundSheet.width, dz * GQ,
          CX + GX0 * S * k, y0, (GX1 - GX0) * S * k, y2 - y0 + 0.7);
      }
    }
    // 移轴：上下渐进模糊
    const b = document.createElement('canvas'); b.width = w; b.height = h;
    const bx = b.getContext('2d');
    const maxBlur = 6 * Math.min(1, h / 1080) * 0.55;
    bx.filter = `blur(${maxBlur}px)`;
    bx.drawImage(c, 0, 0);
    bx.filter = 'none';
    bx.globalCompositeOperation = 'destination-in';
    const gr = bx.createLinearGradient(0, 0, 0, h);
    const band0 = 0.10, band1 = 0.90, ramp = 0.20;
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const d = f < band0 ? (band0 - f) / ramp : f > band1 ? (f - band1) / ramp : 0;
      gr.addColorStop(f, `rgba(0,0,0,${Math.min(1, d)})`);
    }
    bx.fillStyle = gr; bx.fillRect(0, 0, w, h);
    x.drawImage(b, 0, 0);
    this._groundLayer = c;
  }

  /* ===================== 画一张卡 ===================== */
  _card(sp, wx, wz, o = {}) {
    const ctx = this.ctx;
    const k = depthK(wz);
    const sk = S * k;
    const bx = CX + (o.dx || 0) * sk + wx * S * k;
    const by = CY + (wz * sinP - (o.y || 0) * cosP) * sk;
    const hpx = sp.box.h * sk * cosP * (o.scaleY || 1);
    const wpx = Math.abs(sp.box.w) * sk;
    const flip = o.flip || 1;
    const img = o.soft ? sp.soft : sp.img;
    ctx.save();
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.translate(bx, by);
    ctx.scale(flip, 1);
    ctx.drawImage(img, sp.box.x0 * sk, -hpx, wpx, hpx);
    ctx.restore();
    return { bx, by, hpx };
  }

  _shadow(sp, wx, wz, o = {}) {
    const ctx = this.ctx;
    const k = depthK(wz);
    const sk = S * k;
    const bx = CX + (o.dx || 0) * sk + wx * S * k;
    const by = CY + wz * sinP * sk;
    const flip = o.flip || 1;
    const wpx = Math.abs(sp.box.w) * sk * 1.06;
    const hpx = sp.box.h * sk * cosP * 0.36;
    ctx.save();
    ctx.globalAlpha = (o.alpha == null ? 0.32 : o.alpha);
    ctx.translate(bx + wpx * 0.13 * flip, by + hpx * 0.12);
    ctx.scale(flip, 1);
    ctx.drawImage(sp.shadow, sp.box.x0 * sk, -hpx * 1.02, wpx, hpx);
    ctx.restore();
    // 接触阴影：每张立着的纸都要压住纸面
    const cw = Math.abs(sp.box.w) * sk * 0.62, ch = Math.max(2, 0.42 * sk * sinP);
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.setTransform(cw, 0, 0, ch, bx, by);
    ctx.drawImage(this._pool, -1, -1, 2, 2);
    ctx.restore();
  }

  /* ===================== 主入口 ===================== */
  draw(map, player, sm, teacher, now, shame = null, beatIndex = 0) {
    try {
      this._draw(map, player, sm, teacher, now, shame, beatIndex);
    } catch (err) {
      console.error('[PaperRenderer]', err);
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(255,240,220,0.95)';
      ctx.fillRect(0, 0, this.canvas.width, 90);
      ctx.fillStyle = '#a23a2c';
      ctx.font = `20px ${FONT}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(`paper render error: ${err && err.message}`, 12, 12);
      ctx.fillText(String((err && err.stack) || '').split('\n')[1] || '', 12, 44);
    }
  }

  _draw(map, player, sm, teacher, now, shame = null, beatIndex = 0) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this._groundLayer) this._buildGroundLayer();
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(this._groundLayer, 0, 0);

    const shameValue = shame ? shame.value : 0;

    // 老师朝向翻转
    const target = teacher && teacher.phase === 'turn' ? -1 : 1;
    this._tface += (target - this._tface) * 0.22;
    if (Math.abs(this._tface) < 0.25) this._tface = 0.25 * Math.sign(this._tface || 1);

    /* ---------- 1. 墙后的校园（先画，后墙会遮住一部分，只留窗洞和墙头） ---------- */
    const ops = [];
    // 后门缝里的光
    ops.push({ z: -17.6, kind: 'glow', wx: (DOOR.x0 + DOOR.x1) / 2, y: 1.6, r: 1.9 });
    ops.push({ z: -18.8, kind: 'card', sp: this.sp.backdrop, wx: 0, flip: 1, noShadow: true, soft: true });
    ops.push({ z: -19.8, kind: 'card', sp: this.sp.far[0], wx: -28.4, flip: 1, scaleY: 0.78, soft: true });
    ops.push({ z: -19.6, kind: 'card', sp: this.sp.far[1], wx: 29.0, flip: -1, scaleY: 0.78, soft: true });

    /* ---------- 2. 后墙（含黑板 / 窗洞 / 门洞） ---------- */
    ops.push({ z: WALL.z, kind: 'card', sp: this.sp.wall, wx: (WALL.x0 + WALL.x1) / 2, flip: 1, noShadow: false });

    /* ---------- 2b. 彩旗串 / 讲台 / 盆栽 ---------- */
    ops.push({ z: -16.4, kind: 'card', sp: this.sp.bunting, wx: 0, flip: 1, y: 7.7, alpha: 1 });
    ops.push({ z: -13.9, kind: 'card', sp: this.sp.podium, wx: (BOARD.x0 + BOARD.x1) / 2 + 1.4, flip: 1 });
    ops.push({ z: -15.6, kind: 'card', sp: this.sp.plant[0], wx: 14.2, flip: 1 });
    ops.push({ z: -15.6, kind: 'card', sp: this.sp.plant[1], wx: -17.6, flip: 1 });

    /* ---------- 3. 教室里的桌椅与同学 ---------- */
    const drawnSeat = {};
    for (let row = 0; row < MAP.rows; row++) {
      for (let col = 0; col < MAP.cols; col++) {
        const cell = map.getCell(col, row);
        if (!cell) continue;
        const wx = GX(col), wz = GZ(row);
        const t = cell.type;
        if (t === CellType.DESK) {
          ops.push({ z: wz, kind: 'card', sp: this.sp.desk[(col * 7 + row * 3) % 3], wx, flip: 1 });
        } else if (t === CellType.CLUTTER) {
          ops.push({ z: wz, kind: 'card', sp: this.sp.clut[(col + row) % 3], wx, flip: 1 });
        } else if (t === CellType.SEAT_CLOSED || t === CellType.SEAT_OPEN || t === CellType.SEAT_BROKEN || t === CellType.SEAT_OCCUPIED) {
          const tint = ((Math.floor(col / 5) + Math.floor(row / 2)) % 4);
          // 装饰：部分椅子挂书包 / 搭外套，给整片绿椅添颜色（只挂在没有人的空椅上）
          let skey = `c${tint}`;
          if (t !== CellType.SEAT_OCCUPIED) {
            const h = (col * 5 + row * 7) % 11;
            if (h === 3) skey = `b${tint}`;
            else if (h === 6) skey = `n${tint}`;
            else if (h === 9 && tint === 0) skey = `j${tint}`;
          }
          const ssp = t === CellType.SEAT_OPEN ? this.sp.seatOpen : this.sp.seat[skey];
          // 正在被拉开的座椅：跟着玩家那一下滑出来
          let dx = 0;
          if (player.action && player.action.type === 'pull' && player.action.tx === col && player.action.ty === row) {
            const p = ease(player.action.progress);
            dx = (GX(player.x) - wx) * 0.55 * p;
          }
          ops.push({ z: wz, kind: 'card', sp: ssp, wx, flip: 1, dx });
          if (t === CellType.SEAT_OCCUPIED) {
            const s = this.sp.stu[`${(col * 3 + row) % 3}${(col + row) % 2}`];
            ops.push({ z: wz - 0.2, kind: 'card', sp: s, wx, flip: 1, dx });
          }
          if (t === CellType.SEAT_BROKEN) {
            const s = this.sp.stu[`${(col + row) % 3}${(row * 2) % 2}`];
            ops.push({ z: wz - 0.2, kind: 'card', sp: s, wx, flip: 1, alpha: 0.9 });
            ops.push({ z: wz, kind: 'tag', wx, wz, text: '!', color: PAL.accentRed });
          }
        }
      }
    }

    /* ---------- 4. 老师 ---------- */
    if (sm.state === GameState.PLAYING || sm.state === GameState.IDLE) {
      if (teacher) {
        const tz = -15.4;
        const tx = (teacher.phase === 'pace' ? Math.sin(now / 820) * 3.2 : 0) + (BOARD.x0 + BOARD.x1) / 2 + 1.6;
        const sp = this._tface > 0 ? this.sp.teacherBack : this.sp.teacherTurn;
        ops.push({ z: tz, kind: 'card', sp, wx: tx, flip: Math.sign(this._tface) || 1, scaleY: Math.min(1, Math.abs(this._tface) + 0.02), dx: 0, teacher: true });
      }
    }

    /* ---------- 5. 主角 ---------- */
    if (sm.state === GameState.PLAYING || sm.state === GameState.RESULT) {
      const px = (() => {
        if (!player.action || player.action.type !== 'move') return GX(player.x);
        const p = ease(player.action.progress);
        return GX(player.x) + (GX(player.action.tx) - GX(player.x)) * p;
      })();
      const pz = (() => {
        if (!player.action || player.action.type !== 'move') return GZ(player.y);
        const p = ease(player.action.progress);
        return GZ(player.y) + (GZ(player.action.ty) - GZ(player.y)) * p;
      })();
      const moving = player.action && player.action.type === 'move';
      const seated = typeof player.isSeated === 'function' ? player.isSeated() : false;
      const facing = player.facing;
      const front = facing === 's';
      const flip = facing === 'w' ? -1 : 1;
      const bob = moving ? Math.abs(Math.sin(now / 90)) * 0.05 : Math.sin(now / 900) * 0.02;
      const swing = moving ? Math.sin(now / 90) * 0.28 : 0;
      const sp = front ? this.sp.heroFront : this.sp.heroBack;
      if (seated) {
        // 坐姿：身体压扁下沉，不画腿
        ops.push({ z: pz, kind: 'card', sp, wx: px, flip, y: 0.38, scaleY: 0.6, hero: true });
      } else {
        ops.push({ z: pz, kind: 'card', sp, wx: px, flip, y: bob, hero: true });
        ops.push({ z: pz - 0.01, kind: 'card', sp: this.sp.heroLeg, wx: px, flip, dx: -0.19 + swing, y: 0 });
        ops.push({ z: pz - 0.02, kind: 'card', sp: this.sp.heroLeg, wx: px, flip, dx: 0.19 - swing, y: 0 });
      }
    }

    /* ---------- 6. 校园外围一圈 ---------- */
    // 左右两翼的树 + 绿篱 + 路灯
    const campus = [
      { z: -9.0, sp: this.sp.tree[0], wx: -27.0, flip: 1 },
      { z: 3.6, sp: this.sp.tree[2], wx: -27.4, flip: 1 },
      { z: -2.0, sp: this.sp.hedge[1], wx: -25.2 },
      { z: 11.0, sp: this.sp.hedge[0], wx: -25.6 },
      { z: -6.0, sp: this.sp.tree[1], wx: 27.2, flip: -1 },
      { z: 8.4, sp: this.sp.tree[0], wx: 27.6, flip: -1 },
      { z: 1.0, sp: this.sp.hedge[0], wx: 25.5 },
      { z: 13.5, sp: this.sp.tree[2], wx: 26.4, flip: -1 },
    ];
    for (const c of campus) ops.push({ z: c.z, kind: 'card', sp: c.sp, wx: c.wx, flip: c.flip || 1 });

    // 前庭：走道边的东西全挪到左右两翼，画面最下沿不再堆成一排
    ops.push({ z: 12.4, kind: 'card', sp: this.sp.bench, wx: -24.6, flip: 1 });
    ops.push({ z: 5.2, kind: 'card', sp: this.sp.bench, wx: 25.2, flip: 1 });
    ops.push({ z: 14.8, kind: 'card', sp: this.sp.lamp, wx: -27.8 });
    ops.push({ z: 2.0, kind: 'card', sp: this.sp.lamp, wx: 28.4 });
    ops.push({ z: 17.2, kind: 'card', sp: this.sp.hedge[0], wx: -19.5 });
    ops.push({ z: 17.2, kind: 'card', sp: this.sp.hedge[1], wx: 16.0 });
    ops.push({ z: 16.0, kind: 'card', sp: this.sp.hedge[1], wx: -8.0 });

    /* ---------- 7. 按深度从远到近贴 ---------- */
    ops.sort((a, b) => a.z - b.z);
    this._errs = [];
    for (const o of ops) {
      try {
        if (o.kind === 'glow') { this._glow(o); continue; }
        if (o.kind === 'tag') { this._tag(o); continue; }
        if (o.kind === 'card') {
          const fy = (CY + o.z * sinP * S * CK(o.z)) / this.canvas.height;
          const soft = !!o.soft;
          if (!o.noShadow) this._shadow(o.sp, o.wx, o.z, { flip: o.flip, dx: o.dx, alpha: o.soft ? 0.16 : 0.32 });
          this._card(o.sp, o.wx, o.z, { flip: o.flip, dx: o.dx, soft, y: o.y, scaleY: o.scaleY });
        }
      } catch (e) {
        if (this._errs.length < 3) this._errs.push(`${o.kind}:${e && e.message}`);
      }
    }

    /* ---------- 8. 可交互提示（相邻可拉座椅 / 出口） ---------- */
    this._drawInteractHints(map, player, now);

    /* ---------- 9. 光：暖色 + 羞愧升温 + 回头红边 ---------- */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const warmth = 0.05 + Math.min(1, shameValue / SHAME_MAX) * 0.11;
    ctx.fillStyle = `rgba(232,158,84,${warmth.toFixed(3)})`;
    ctx.fillRect(0, 0, VW, VH);
    const beat = 1 + Math.sin(now / 260) * 0.02;
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.42 * beat, VW / 2, VH / 2, VH * 1.05);
    vg.addColorStop(0, 'rgba(58,32,14,0)');
    vg.addColorStop(1, `rgba(58,32,14,${(0.10 + Math.min(1, shameValue / SHAME_MAX) * 0.12).toFixed(3)})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);

    if (teacher && teacher.phase === 'turn' && sm.state === GameState.PLAYING) {
      ctx.strokeStyle = `rgba(164,58,44,${(0.34 + 0.12 * Math.sin(now / 180)).toFixed(3)})`;
      ctx.lineWidth = 26;
      ctx.strokeRect(-6, -6, VW + 12, VH + 12);
      ctx.fillStyle = 'rgba(164,58,44,0.08)';
      ctx.fillRect(0, 0, VW, VH);
    }

    this._drawPhaseBanner(teacher, sm, now);
    this._drawHint(now);

    if (this._errs && this._errs.length) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(255,242,222,0.96)';
      ctx.fillRect(0, 0, VW, 24 + 22 * this._errs.length);
      ctx.fillStyle = '#a23a2c'; ctx.font = `16px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      this._errs.forEach((m, i) => ctx.fillText(m, 10, 8 + i * 22));
    }
  }

  _glow(o) {
    const ctx = this.ctx;
    const [bx, by] = PX(o.wx, 0);
    const r = o.r * S * CK(-16.9);
    const gr = ctx.createRadialGradient(bx, by - r * 0.5, 0, bx, by - r * 0.5, r);
    gr.addColorStop(0, 'rgba(255,214,140,0.95)');
    gr.addColorStop(0.5, 'rgba(255,196,110,0.45)');
    gr.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(bx - r, by - r * 1.5, r * 2, r * 2);
  }

  _tag(o) {
    const ctx = this.ctx;
    const p = PX(o.wx, o.wz);
    const sk = S * CK(o.wz);
    ctx.save();
    ctx.translate(p[0], p[1] - 3.3 * sk * cosP - Math.sin(performance.now() / 500) * 3);
    ctx.fillStyle = '#f7efd8';
    ctx.beginPath();
    ctx.roundRect(-0.26 * sk, -0.22 * sk, 0.52 * sk, 0.44 * sk, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,36,18,0.55)'; ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = o.color || PAL.accentRed; ctx.font = `bold ${Math.round(0.34 * sk)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(o.text, 0, 0);
    ctx.restore();
  }

  _drawInteractHints(map, player, now) {
    const ctx = this.ctx;
    if (!player || player.isBusy()) return;
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [dx, dy] of dirs) {
      const cx = player.x + dx, cy = player.y + dy;
      if (!map.isInBounds(cx, cy)) continue;
      const cell = map.getCell(cx, cy);
      const canPull = map.isPullable(cx, cy);
      const isExit = cell.type === CellType.EXIT;
      if (!canPull && !isExit) continue;
      const wx = GX(cx), wz = GZ(cy);
      const [bx, by, k] = PX(wx, 0);
      const sk = S * k;
      const bob = Math.sin(now / 300 + wx) * 4;
      const y = by - 2.9 * sk * cosP + bob;
      ctx.save();
      ctx.translate(bx, y);
      ctx.fillStyle = canPull ? 'rgba(240,214,140,0.95)' : 'rgba(178,214,180,0.95)';
      ctx.beginPath();
      ctx.roundRect(-0.55 * sk, -0.42 * sk, 1.1 * sk, 0.84 * sk, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58,36,18,0.65)'; ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#3a2412';
      ctx.font = `${Math.round(0.46 * sk)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(canPull ? '拉' : '门', 0, 0);
      ctx.restore();
    }
  }

  _drawPhaseBanner(teacher, sm, now) {
    if (!teacher || sm.state !== GameState.PLAYING) return;
    if (teacher.phase !== 'turn') return;
    const ctx = this.ctx;
    const w = 420, h = 64;
    const x = VW / 2 - w / 2, y = 26;
    ctx.save();
    ctx.translate(x, y);
    // 撕过的纸横幅
    ctx.fillStyle = '#f7ead0';
    ctx.beginPath();
    ctx.moveTo(0, 4); ctx.lineTo(w * 0.24, 0); ctx.lineTo(w * 0.5, 5); ctx.lineTo(w * 0.76, 0); ctx.lineTo(w, 4);
    ctx.lineTo(w - 3, h); ctx.lineTo(w * 0.7, h - 5); ctx.lineTo(w * 0.4, h); ctx.lineTo(w * 0.15, h - 4); ctx.lineTo(3, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(58,36,18,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(164,58,44,0.92)';
    ctx.font = `bold 34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`老师回头了！别动（剩 ${teacher.beatsLeft} 拍）`, w / 2, h / 2 + 2);
    ctx.restore();
  }

  _drawHint(now) {
    if (now > this.hintUntil || !this.hint) return;
    const ctx = this.ctx;
    const text = this.hint;
    ctx.save();
    ctx.font = `22px ${FONT}`;
    const tw = ctx.measureText(text).width;
    const w = tw + 46, h = 44, x = VW / 2 - w / 2, y = VH - 84;
    ctx.fillStyle = 'rgba(250,240,216,0.96)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(58,36,18,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + w - 2, y + 2); ctx.stroke();
    ctx.fillStyle = '#3a2412'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, VW / 2, y + h / 2 + 1);
    ctx.restore();
  }

  /* ===================== HUD ===================== */
  updateHud({ sm, teacher, player, shame }) {
    const d = this.dom;
    if (!d.phaseText) return;
    if (sm.state === GameState.PLAYING && teacher) {
      const label = TEACHER_LABEL[teacher.phase] || teacher.phase;
      const beats = teacher.beatsLeft > 0 ? ` · 剩 ${teacher.beatsLeft} 拍` : '';
      d.phaseText.textContent = teacher.phase === 'turn' ? `${label}！${beats}` : `${label}${beats}`;
      if (d.phaseText.classList) {
        d.phaseText.classList.toggle('phase-board', teacher.phase === 'board');
        d.phaseText.classList.toggle('phase-pace', teacher.phase === 'pace');
        d.phaseText.classList.toggle('phase-turn', teacher.phase === 'turn');
      }
    } else {
      d.phaseText.textContent = STATE_LABEL[sm.state] || sm.state;
    }
    if (d.statusText) {
      let text = '板书中，可以行动';
      if (player.isBusy()) text = player.action && player.action.type === 'pull' ? '拉开座椅…' : '起身挪动中…';
      else if (teacher && teacher.phase === 'turn') text = `停下！老师回头了（剩 ${teacher.beatsLeft} 拍）`;
      else if (teacher && teacher.phase === 'pace') text = `老师踱步中，抓紧行动（剩 ${teacher.beatsLeft} 拍）`;
      else if (teacher && teacher.phase === 'board' && teacher.beatsLeft <= 1) text = '老师快转身了，先把动作落地';
      d.statusText.textContent = sm.state === GameState.PLAYING ? text : '';
    }
    if (d.shameFill) d.shameFill.style.width = `${((shame ? shame.value : 0) / SHAME_MAX * 100).toFixed(1)}%`;
    if (d.shameText) d.shameText.textContent = `${shame ? shame.value : 0} / ${SHAME_MAX}`;
  }
}

