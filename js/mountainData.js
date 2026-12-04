// Núi Dinh (Vũng Tàu · 504m) Pixel Art Co-op Mountain Data & Photo Manifest

export const VIEW_W = 480;
export const VIEW_H = 270;
export const WORLD_W = 960;
export const GROUND_Y = 2580;
export const SUMMIT_Y = 198;

export function yToMeters(y) {
  const ratio = (GROUND_Y - y) / (GROUND_Y - SUMMIT_Y);
  return Math.max(0, Math.min(504, Math.round(ratio * 504)));
}

// Photos placed by user in ./images/ folder (revealed ONLY in Outro Suối Đá!)
export const MEMORY_PHOTOS = [
  { file: 'photo-1.jpg', caption: 'Khoảnh khắc đáng nhớ #1' },
  { file: 'photo-2.jpg', caption: 'Khoảnh khắc đáng nhớ #2' },
  { file: 'photo-3.jpg', caption: 'Khoảnh khắc đáng nhớ #3' },
  { file: 'photo-4.jpg', caption: 'Khoảnh khắc đáng nhớ #4' },
  { file: 'photo-5.jpg', caption: 'Khoảnh khắc đáng nhớ #5' },
];

export const DEFAULT_SECRET_LETTER =
  'Ngày thứ 300 bên nhau, anh có nhớ đấy nhá iu bé moah ♥\n\n' +
  'Cảm ơn bé vì đã luôn đi cùng anh qua từng con dốc, từng chặng đường và cả những lúc mệt nhoài. ' +
  'Lên đến đỉnh 504m rồi, giờ ngồi Suối Đá ngâm chân, xem lại ảnh kỷ niệm của tụi mình nhé!\n\n' +
  'Mãi yêu bé thật nhiều ♥';

export const HIKER_PALETTES = [
  { id: 'sky',    name: 'Xanh Biển',  shirt: '#4EA8DE', dark: '#276F9E', hat: '#F4A261', pack: '#E76F51' },
  { id: 'berry',  name: 'Hồng Dâu',   shirt: '#FF758F', dark: '#C94262', hat: '#FFD166', pack: '#B388EB' },
  { id: 'forest', name: 'Xanh Rừng',  shirt: '#52B788', dark: '#2D6A4F', hat: '#E9C46A', pack: '#D97742' },
  { id: 'sunset', name: 'Cam Chiều',  shirt: '#FF9F68', dark: '#C9632B', hat: '#72EFDD', pack: '#5A6FA8' },
  { id: 'lilac',  name: 'Tím Mơ',     shirt: '#B388EB', dark: '#794EC0', hat: '#FFB3C6', pack: '#F4A261' },
  { id: 'sun',    name: 'Vàng Nắng',  shirt: '#F4C95D', dark: '#C29125', hat: '#FF758F', pack: '#43AA8B' },
];

// Intro RPG dialogue (zero "300 days" spoiler!)
export const INTRO_DIALOGUES = [
  {
    speaker: 0,
    text: 'Sáng nay trời Vũng Tàu trong xanh quá! Hôm nay tụi mình chinh phục đỉnh Núi Dinh 504m nha!',
  },
  {
    speaker: 1,
    text: 'Đi thôi! Nghe nói gần đỉnh gió mát lắm, leo xong tụi mình ghé xuống Suối Đá ngâm chân nghỉ ngơi luôn!',
  },
  {
    speaker: 0,
    text: 'Chốt kèo! Khởi động nhanh 4 bước ở chân núi rồi cùng nhau lên đỉnh nhé!',
  },
];

// Mid-mountain wooden rest hut dialogue (260m)
export const HUT_DIALOGUE = 'Chòi gỗ 260m: "Đi được hơn nửa đường rồi! Uống ngụm nước, qua rừng trúc là sắp thấy biển Vũng Tàu đó!"';

/**
 * Platform types:
 * - 'ground': Grass-topped earth/stone trail
 * - 'rock': Solid mountain stone ledge
 * - 'moss': Slightly slippery mossy rock
 * - 'climb': Tall rock block whose left/right sides are climbable with Shift
 * - 'crumble': Crumbles 1.4s after stepping on, respawns after 3.0s
 * - 'spring': Springy forest branch that launches player high
 * - 'summit': 504m Summit platform!
 */
export function buildNuiDinhWorld() {
  const platforms = [
    // =========================================================================
    // KHU 0: CHÂN NÚI & TUTORIAL TƯƠNG TÁC (0m -> 40m, y: 2580 -> 2380)
    // =========================================================================
    // Wide starter trail (0m)
    { id: 'start_ground', x: 20, y: 2580, w: 460, h: 48, type: 'ground' },
    // Trạm 1: Easy stone steps (Jump)
    { id: 'tut_step1', x: 505, y: 2548, w: 92, h: 18, type: 'rock' },
    { id: 'tut_step2', x: 618, y: 2516, w: 120, h: 18, type: 'rock' },
    // Trạm 2: Climbable mossy wall (Shift to climb + Stamina)
    { id: 'tut_wall', x: 755, y: 2436, w: 165, h: 98, type: 'climb' },
    // Trạm 3: High Co-op ledge (Crouch Boost S -> Throw Rope E!)
    // Gap from 2436 to 2370 = 66px (too high for single 50px jump, easy for 88px Boost OR wall climb!)
    { id: 'tut_coop_ledge', x: 520, y: 2370, w: 215, h: 20, type: 'rock' },
    // Trạm 4: Gate platform with pushable trail boulder -> leads to Forest!
    { id: 'tut_gate_ledge', x: 230, y: 2356, w: 270, h: 24, type: 'ground' },

    // =========================================================================
    // KHU 1: RỪNG XANH & KHE SUỐI NHỎ (40m -> 160m, y: 2356 -> 1844)
    // =========================================================================
    { id: 'z1_1', x: 55,  y: 2318, w: 120, h: 18, type: 'rock' },
    { id: 'z1_2', x: 195, y: 2280, w: 105, h: 18, type: 'moss' },
    // Springy branch launch!
    { id: 'z1_spring1', x: 320, y: 2268, w: 68, h: 14, type: 'spring' },
    { id: 'z1_3', x: 395, y: 2186, w: 140, h: 20, type: 'ground' },
    // Seesaw gap (seesaw centered at x=608, y=2178)
    { id: 'z1_4', x: 685, y: 2144, w: 145, h: 22, type: 'ground' }, // CP 1 (~85m)
    { id: 'z1_5', x: 842, y: 2106, w: 100, h: 18, type: 'moss' },
    { id: 'z1_wall1', x: 695, y: 2012, w: 110, h: 90, type: 'climb' },
    { id: 'z1_6', x: 505, y: 1980, w: 150, h: 18, type: 'rock' },
    { id: 'z1_7', x: 315, y: 1942, w: 150, h: 18, type: 'moss' },
    // Co-op high step (60px) — completely open sky above with zero overhang!
    { id: 'z1_8', x: 115, y: 1882, w: 165, h: 20, type: 'rock' },
    { id: 'z1_cp2', x: 295, y: 1844, w: 200, h: 24, type: 'ground' }, // CP 2 (~160m)

    // =========================================================================
    // KHU 2: RỪNG TRÚC & RÒNG RỌC DÂY LEO (160m -> 300m, y: 1844 -> 1150)
    // =========================================================================
    { id: 'z2_1', x: 520, y: 1806, w: 100, h: 16, type: 'crumble' },
    { id: 'z2_2', x: 642, y: 1768, w: 100, h: 16, type: 'crumble' },
    { id: 'z2_3', x: 765, y: 1728, w: 155, h: 20, type: 'rock' },
    // Pulley elevator area! Left platform (x=565) & Right platform (x=670) counterweight
    { id: 'z2_pulley_top', x: 385, y: 1575, w: 155, h: 20, type: 'rock' },
    { id: 'z2_4', x: 225, y: 1540, w: 130, h: 18, type: 'rock' },
    { id: 'z2_spring2', x: 105, y: 1530, w: 72, h: 14, type: 'spring' },
    { id: 'z2_5', x: 195, y: 1446, w: 130, h: 18, type: 'crumble' },
    { id: 'z2_6', x: 350, y: 1408, w: 120, h: 18, type: 'rock' },
    // CHÒI GỖ NGHỈ CHÂN GIỮA NÚI (260m - Big Rest Checkpoint!)
    { id: 'z2_hut', x: 495, y: 1370, w: 250, h: 26, type: 'ground', isHut: true },
    { id: 'z2_7', x: 785, y: 1330, w: 125, h: 18, type: 'rock' },
    { id: 'z2_wall2', x: 645, y: 1226, w: 110, h: 92, type: 'climb' },
    { id: 'z2_8', x: 470, y: 1188, w: 145, h: 18, type: 'crumble' },
    { id: 'z2_cp3', x: 215, y: 1150, w: 215, h: 22, type: 'ground' }, // CP 3 (~300m)

    // =========================================================================
    // KHU 3: HẺM ĐÁ HANG MAI & VÁCH TIẾP SỨC (300m -> 410m, y: 1150 -> 632)
    // =========================================================================
    { id: 'z3_1', x: 45,  y: 1112, w: 110, h: 18, type: 'rock' },
    // Tall relay climb wall flush at y=1112 — zero overhang pinch!
    { id: 'z3_wall_a', x: 165, y: 1004, w: 68, h: 108, type: 'climb' },
    { id: 'z3_mid_rest', x: 248, y: 1004, w: 102, h: 18, type: 'rock' },
    { id: 'z3_wall_b', x: 365, y: 890, w: 72, h: 114, type: 'climb' },
    // Granit slopes with rolling pebbles!
    { id: 'z3_2', x: 458, y: 854, w: 175, h: 20, type: 'rock' },
    { id: 'z3_3', x: 652, y: 814, w: 135, h: 20, type: 'rock' },
    { id: 'z3_4', x: 805, y: 774, w: 115, h: 18, type: 'crumble' },
    { id: 'z3_5', x: 635, y: 734, w: 130, h: 18, type: 'rock' },
    // Spring launch up to CP 4!
    { id: 'z3_spring3', x: 520, y: 722, w: 72, h: 14, type: 'spring' },
    { id: 'z3_cp4', x: 280, y: 634, w: 210, h: 24, type: 'ground' }, // CP 4 (~410m)

    // =========================================================================
    // KHU 4: SỐNG LƯNG GIÓ & ĐỈNH LA BÀN 504M (410m -> 504m, y: 634 -> 198)
    // =========================================================================
    { id: 'z4_1', x: 95,  y: 594, w: 135, h: 18, type: 'rock' },
    { id: 'z4_2', x: 250, y: 554, w: 120, h: 18, type: 'crumble' },
    { id: 'z4_3', x: 395, y: 514, w: 145, h: 18, type: 'rock' },
    { id: 'z4_4', x: 565, y: 476, w: 135, h: 18, type: 'rock' },
    // Co-op boost step in golden sunset wind!
    { id: 'z4_5', x: 725, y: 416, w: 165, h: 20, type: 'rock' },
    { id: 'z4_wall3', x: 585, y: 316, w: 105, h: 98, type: 'climb' },
    { id: 'z4_6', x: 420, y: 280, w: 135, h: 18, type: 'rock' },
    { id: 'z4_7', x: 245, y: 240, w: 130, h: 18, type: 'rock' },
    // ĐỈNH NÚI DINH 504M!
    { id: 'summit', x: 400, y: SUMMIT_Y, w: 265, h: 32, type: 'summit' },
  ];

  // Pushable boulders (requires BOTH players holding E nearby!)
  const boulders = [
    { id: 'boulder_tut', x: 300, y: 2332, w: 30, h: 24, targetX: 245, pushed: false, progress: 0 },
  ];

  // Seesaw bridge in Khu 1
  const seesaws = [
    { id: 'seesaw_1', cx: 602, cy: 2178, halfLen: 68, angle: 0 },
  ];

  // Counterweight Vine Pulley in Khu 2
  const pulleys = [
    {
      id: 'pulley_1',
      ax: 565,
      bx: 670,
      baseY: 1682,
      range: 82,
      offset: 0, // -range .. +range (positive => A lower, B higher)
      platW: 66,
      platH: 12,
    },
  ];

  // Rolling pebble spawners in Khu 3
  const pebbleSpawners = [
    { x: 765, y: 784, dir: -1, interval: 4.0, timer: 1.5, minX: 430 },
  ];

  // Checkpoints (frequent safe flags so nobody ragequits!)
  const checkpoints = [
    { id: 'cp0', x: 270, y: 2356, label: '40m · Cổng Rừng', reached: false },
    { id: 'cp1', x: 755, y: 2144, label: '85m · Khe Suối', reached: false },
    { id: 'cp2', x: 395, y: 1844, label: '160m · Rừng Trúc', reached: false },
    { id: 'cp3', x: 620, y: 1370, label: '260m · Chòi Nghỉ', reached: false, isHut: true },
    { id: 'cp4', x: 345, y: 1150, label: '300m · Hang Mai', reached: false },
    { id: 'cp5', x: 385, y: 634,  label: '410m · Sống Lưng Gió', reached: false },
  ];

  // 3 Trail Keepsakes along the way
  const collectibles = [
    { id: 'water',  x: 445, y: 2164, name: 'Bình Nước Suối', collected: false },
    { id: 'flower', x: 470, y: 1554, name: 'Hoa Dại Rừng Trúc', collected: false },
    { id: 'camera', x: 695, y: 786,  name: 'Máy Ảnh Kỷ Niệm', collected: false },
  ];

  // Wooden signs for Tutorial & Landmarks
  const signs = [
    { x: 180, y: 2580, title: 'NÚI DINH · 504M', sub: 'Trạm 1: A/D đi · Space nhảy' },
    { x: 705, y: 2516, title: 'TRẠM 2: BÁM ĐÁ', sub: 'Giữ Shift bám vách leo lên' },
    { x: 830, y: 2436, title: 'TRẠM 3: ĐỠ & KÉO', sub: 'S cúi đỡ bạn · E thả dây kéo' },
    { x: 425, y: 2356, title: 'TRẠM 4: ĐẨY ĐÁ', sub: 'Cả 2 giữ E đẩy đá · H cụng nước' },
    { x: 635, y: 1370, title: 'CHÒI NGHỈ 260M', sub: 'Bấm H cụng nước hồi sức!' },
  ];

  return {
    platforms,
    boulders,
    seesaws,
    pulleys,
    pebbleSpawners,
    checkpoints,
    collectibles,
    signs,
    spawn1: { x: 115, y: 2556 },
    spawn2: { x: 152, y: 2556 },
    summitFlag: { x: 525, y: SUMMIT_Y },
  };
}
