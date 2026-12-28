// Modern Visual-Novel / Detailed Anime HD Renderer for Hina (Polished Edition)
// Normalized local coordinate space: W = 400, H = 840, bottom-center anchor at (200, 822).
// Proportions: ~6.2 heads tall curvy adult hourglass anime figure.

const ANCHOR_X = 200;
const ANCHOR_Y = 822;

const LINE_SKIN = '#7D4840';
const LINE_HAIR = '#4A241A';
const SKIN_HI = '#FFF6EE';
const SKIN_BASE = '#FDE3CE';
const SKIN_MID = '#F5C4AC';
const SKIN_SH = '#DF9C86';

const HAIR_DARK = '#472219';
const HAIR_SH = '#6D3828';
const HAIR_BASE = '#94513A';
const HAIR_MID = '#BC7250';
const HAIR_HI = '#EAB28C';

export function getHinaHitboxHD(anchorX, feetY, height) {
  const s = height / ANCHOR_Y;
  const w = 220 * s;
  return {
    x: anchorX - w / 2,
    y: feetY - height,
    w,
    h: height,
  };
}

function makeLinearGrad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  return g;
}

function makeRadialGrad(ctx, cx, cy, r0, r1, stops) {
  const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  return g;
}

// ---------- Curvy Hourglass Silhouette Helpers ----------

function traceTorsoAndLegs(ctx) {
  ctx.beginPath();
  // Neck left -> graceful shoulder slope
  ctx.moveTo(187, 162);
  ctx.bezierCurveTo(186, 180, 183, 195, 173, 201);
  ctx.bezierCurveTo(154, 204, 140, 212, 138, 228);
  // Armpit & bust side left (curvy full bust!)
  ctx.bezierCurveTo(137, 254, 142, 286, 152, 308);
  // Slim tapered hourglass waist left
  ctx.bezierCurveTo(161, 326, 162, 344, 158, 362);
  // Lush curvy rounded hip flare left
  ctx.bezierCurveTo(148, 386, 128, 416, 128, 456);
  // Shapely outer left thigh
  ctx.bezierCurveTo(128, 506, 140, 558, 150, 608);
  // Knee outer left
  ctx.bezierCurveTo(152, 624, 151, 638, 149, 650);
  // Curved shapely calf left
  ctx.bezierCurveTo(144, 682, 149, 722, 158, 766);
  // Delicate ankle -> slender foot left
  ctx.bezierCurveTo(159, 780, 153, 797, 152, 811);
  ctx.bezierCurveTo(152, 821, 163, 824, 176, 822);
  ctx.bezierCurveTo(187, 820, 190, 810, 186, 798);
  ctx.bezierCurveTo(183, 784, 182, 774, 183, 762);
  // Inner calf -> knee left
  ctx.bezierCurveTo(189, 726, 194, 682, 192, 644);
  ctx.bezierCurveTo(191, 628, 190, 614, 191, 600);
  // Full soft inner thigh -> pelvis junction
  ctx.bezierCurveTo(196, 560, 199, 514, 199, 478);
  ctx.bezierCurveTo(200, 475, 202, 475, 203, 478);
  // Right inner thigh
  ctx.bezierCurveTo(205, 514, 209, 560, 214, 600);
  ctx.bezierCurveTo(216, 614, 215, 628, 215, 644);
  // Right inner calf -> ankle
  ctx.bezierCurveTo(213, 682, 220, 726, 226, 762);
  ctx.bezierCurveTo(228, 776, 226, 788, 223, 801);
  // Right foot
  ctx.bezierCurveTo(220, 813, 227, 822, 240, 822);
  ctx.bezierCurveTo(254, 822, 261, 816, 259, 806);
  ctx.bezierCurveTo(257, 793, 250, 778, 249, 766);
  // Right outer calf
  ctx.bezierCurveTo(258, 722, 263, 680, 256, 646);
  // Right outer knee
  ctx.bezierCurveTo(254, 632, 254, 618, 256, 604);
  // Shapely outer right thigh -> lush hip flare
  ctx.bezierCurveTo(265, 554, 274, 502, 272, 454);
  ctx.bezierCurveTo(271, 416, 252, 386, 242, 362);
  // Slim tapered hourglass waist right
  ctx.bezierCurveTo(238, 344, 239, 326, 248, 308);
  // Full bust side & underarm right
  ctx.bezierCurveTo(258, 286, 263, 254, 262, 228);
  // Graceful shoulder slope right
  ctx.bezierCurveTo(260, 212, 246, 204, 227, 201);
  // Neck right
  ctx.bezierCurveTo(217, 195, 214, 180, 213, 162);
  ctx.closePath();
}

// Graceful relaxed feminine arms (no stiff T-pose, soft slender hands!)
function traceArmLeft(ctx) {
  ctx.beginPath();
  ctx.moveTo(156, 209);
  ctx.bezierCurveTo(136, 212, 126, 230, 121, 268);
  ctx.bezierCurveTo(116, 304, 114, 330, 108, 362);
  ctx.bezierCurveTo(102, 394, 98, 418, 96, 440);
  // Delicate hand (thumb tucked gently, soft relaxed fingers)
  ctx.bezierCurveTo(95, 452, 91, 464, 91, 471);
  ctx.bezierCurveTo(92, 475, 96, 474, 98, 468);
  ctx.bezierCurveTo(97, 480, 95, 492, 96, 498);
  ctx.bezierCurveTo(98, 502, 102, 500, 104, 491);
  ctx.bezierCurveTo(105, 497, 107, 501, 110, 498);
  ctx.bezierCurveTo(112, 494, 113, 484, 113, 476);
  ctx.bezierCurveTo(115, 483, 117, 486, 119, 483);
  ctx.bezierCurveTo(121, 478, 120, 462, 115, 444);
  // Forearm inner
  ctx.bezierCurveTo(121, 420, 129, 390, 134, 360);
  ctx.bezierCurveTo(139, 330, 142, 302, 146, 272);
  ctx.bezierCurveTo(149, 252, 152, 234, 158, 222);
  ctx.closePath();
}

function traceArmRight(ctx) {
  ctx.beginPath();
  ctx.moveTo(244, 209);
  ctx.bezierCurveTo(264, 212, 274, 230, 279, 268);
  ctx.bezierCurveTo(284, 304, 286, 330, 292, 362);
  ctx.bezierCurveTo(298, 394, 302, 418, 304, 440);
  // Delicate relaxed hand
  ctx.bezierCurveTo(305, 452, 309, 464, 309, 471);
  ctx.bezierCurveTo(308, 475, 304, 474, 302, 468);
  ctx.bezierCurveTo(303, 480, 305, 492, 304, 498);
  ctx.bezierCurveTo(302, 502, 298, 500, 296, 491);
  ctx.bezierCurveTo(295, 497, 293, 501, 290, 498);
  ctx.bezierCurveTo(288, 494, 287, 484, 287, 476);
  ctx.bezierCurveTo(285, 483, 283, 486, 281, 483);
  ctx.bezierCurveTo(279, 478, 280, 462, 285, 444);
  // Forearm inner
  ctx.bezierCurveTo(279, 420, 271, 390, 266, 360);
  ctx.bezierCurveTo(261, 330, 258, 302, 254, 272);
  ctx.bezierCurveTo(251, 252, 248, 234, 242, 222);
  ctx.closePath();
}

// ---------- Sleek Layered Chestnut Hair ----------

function drawBackHair(ctx, t, isKigurumi) {
  if (isKigurumi) return;
  const sway = Math.sin(t * 1.45) * 3.5;
  ctx.save();
  ctx.beginPath();
  // Graceful rounded head crown — NOT a giant wide tent!
  ctx.moveTo(200, 40);
  ctx.bezierCurveTo(152, 40, 128, 76, 126, 126);
  ctx.bezierCurveTo(124, 166, 114, 204, 110, 246);
  ctx.bezierCurveTo(106, 284, 114, 318, 108, 344 + sway * 0.3);
  // Delicate wispy curling tips
  ctx.bezierCurveTo(118, 356, 130, 346, 134, 330);
  ctx.bezierCurveTo(138, 350, 150, 360, 162, 348);
  ctx.bezierCurveTo(176, 366, 224, 366, 238, 348);
  ctx.bezierCurveTo(250, 360, 262, 350, 266, 330);
  ctx.bezierCurveTo(270, 346, 282, 356, 292, 344 - sway * 0.3);
  ctx.bezierCurveTo(286, 318, 294, 284, 290, 246);
  ctx.bezierCurveTo(286, 204, 276, 166, 274, 126);
  ctx.bezierCurveTo(272, 76, 248, 40, 200, 40);
  ctx.closePath();

  const grad = makeLinearGrad(ctx, 120, 40, 280, 360, [
    [0, HAIR_BASE],
    [0.35, HAIR_SH],
    [0.82, HAIR_DARK],
    [1, '#321611'],
  ]);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = LINE_HAIR;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Flowing inner strand shadows
  ctx.strokeStyle = 'rgba(48, 18, 12, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(138, 148);
  ctx.bezierCurveTo(128, 208, 126, 266, 134, 326);
  ctx.moveTo(262, 148);
  ctx.bezierCurveTo(272, 208, 274, 266, 266, 326);
  ctx.stroke();
  ctx.restore();
}

function drawFrontHairAndLocks(ctx, t, isKigurumi) {
  const sway = Math.sin(t * 1.6) * 1.8;
  ctx.save();

  const lockGrad = makeLinearGrad(ctx, 135, 42, 265, 250, [
    [0, HAIR_MID],
    [0.32, HAIR_BASE],
    [0.75, HAIR_SH],
    [1, HAIR_DARK],
  ]);

  // --- Graceful slender framing locks draping softly onto collarbones (leaving shoulders & bust clearly visible!) ---
  if (!isKigurumi) {
    // Viewer left slender S-wave lock
    ctx.beginPath();
    ctx.moveTo(150, 92);
    ctx.bezierCurveTo(140, 128, 138, 168, 146, 208);
    ctx.bezierCurveTo(150, 228, 146, 248, 140, 266 + sway * 0.4);
    ctx.bezierCurveTo(150, 258, 158, 242, 160, 220);
    ctx.bezierCurveTo(162, 198, 166, 174, 160, 134);
    ctx.closePath();
    ctx.fillStyle = lockGrad;
    ctx.fill();
    ctx.strokeStyle = LINE_HAIR;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Viewer right slender S-wave lock
    ctx.beginPath();
    ctx.moveTo(250, 92);
    ctx.bezierCurveTo(260, 128, 262, 168, 254, 208);
    ctx.bezierCurveTo(250, 228, 254, 248, 260, 266 - sway * 0.4);
    ctx.bezierCurveTo(250, 258, 242, 242, 240, 220);
    ctx.bezierCurveTo(238, 198, 234, 174, 240, 134);
    ctx.closePath();
    ctx.fillStyle = lockGrad;
    ctx.fill();
    ctx.strokeStyle = LINE_HAIR;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Soft brow shadow under bangs
  ctx.fillStyle = 'rgba(130, 62, 52, 0.14)';
  ctx.beginPath();
  ctx.ellipse(200, 108, 38, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- Feathery modern anime bangs (pointed wispy strands, NOT round scallops!) ---
  ctx.beginPath();
  ctx.moveTo(148, 118);
  ctx.bezierCurveTo(144, 68, 166, 42, 200, 42);
  ctx.bezierCurveTo(234, 42, 256, 68, 252, 118);
  // Wispy pointed locks across forehead
  ctx.quadraticCurveTo(244, 96, 236, 114);
  ctx.quadraticCurveTo(232, 92, 222, 110);
  ctx.quadraticCurveTo(214, 88, 207, 114);
  ctx.quadraticCurveTo(202, 90, 196, 115);
  ctx.quadraticCurveTo(190, 88, 182, 111);
  ctx.quadraticCurveTo(174, 92, 166, 114);
  ctx.quadraticCurveTo(156, 96, 148, 118);
  ctx.closePath();
  ctx.fillStyle = makeLinearGrad(ctx, 152, 44, 244, 120, [
    [0, HAIR_MID],
    [0.45, HAIR_BASE],
    [1, HAIR_SH],
  ]);
  ctx.fill();
  ctx.strokeStyle = LINE_HAIR;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // Soft silky hair shine halo
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = HAIR_HI;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(200, 120, 42, Math.PI * 1.22, Math.PI * 1.44);
  ctx.stroke();
  ctx.lineWidth = 5.2;
  ctx.beginPath();
  ctx.arc(200, 120, 42, Math.PI * 1.54, Math.PI * 1.76);
  ctx.stroke();
  ctx.strokeStyle = '#FFE9D6';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(200, 120, 41, Math.PI * 1.26, Math.PI * 1.38);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(200, 120, 41, Math.PI * 1.58, Math.PI * 1.68);
  ctx.stroke();
  ctx.restore();

  // Delicate ahoge curl
  if (!isKigurumi) {
    ctx.beginPath();
    ctx.moveTo(200, 42);
    ctx.bezierCurveTo(194, 27, 212, 22, 219, 34);
    ctx.bezierCurveTo(211, 30, 203, 35, 202, 42);
    ctx.closePath();
    ctx.fillStyle = HAIR_MID;
    ctx.fill();
    ctx.strokeStyle = LINE_HAIR;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  ctx.restore();
}

// ---------- Seamless Painterly Skin Base ----------

function drawSkinBody(ctx) {
  ctx.save();

  const skinGrad = makeLinearGrad(ctx, 128, 180, 274, 820, [
    [0, SKIN_HI],
    [0.24, SKIN_BASE],
    [0.60, SKIN_BASE],
    [0.84, SKIN_MID],
    [1, SKIN_SH],
  ]);

  // Step A: Draw outer arm fills + outlines FIRST
  for (const traceFn of [traceArmLeft, traceArmRight]) {
    traceFn(ctx);
    ctx.fillStyle = makeLinearGrad(ctx, 90, 210, 310, 490, [
      [0, SKIN_HI],
      [0.34, SKIN_BASE],
      [0.75, SKIN_MID],
      [1, SKIN_SH],
    ]);
    ctx.fill();
    ctx.strokeStyle = LINE_SKIN;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Step B: Main curvy torso + legs fill & shading
  traceTorsoAndLegs(ctx);
  ctx.fillStyle = skinGrad;
  ctx.fill();

  ctx.save();
  traceTorsoAndLegs(ctx);
  ctx.clip();

  // Right-side ambient shading
  ctx.fillStyle = makeLinearGrad(ctx, 210, 200, 276, 200, [
    [0, 'rgba(222, 155, 132, 0)'],
    [1, 'rgba(214, 138, 116, 0.32)'],
  ]);
  ctx.fillRect(210, 180, 80, 650);

  // Soft chin shadow under jaw
  ctx.fillStyle = makeRadialGrad(ctx, 200, 166, 4, 28, [
    [0, 'rgba(197, 123, 107, 0.52)'],
    [1, 'rgba(197, 123, 107, 0)'],
  ]);
  ctx.beginPath();
  ctx.ellipse(200, 173, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Delicate curved collarbones
  ctx.strokeStyle = 'rgba(186, 118, 104, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(193, 215);
  ctx.quadraticCurveTo(175, 213, 156, 208);
  ctx.moveTo(207, 215);
  ctx.quadraticCurveTo(225, 213, 244, 208);
  ctx.stroke();

  // Sculpted curvy anime bust shading & soft cleavage
  for (const [bx, rot] of [[173, -0.22], [227, 0.22]]) {
    ctx.fillStyle = makeRadialGrad(ctx, bx, 294, 6, 36, [
      [0, 'rgba(208, 132, 114, 0.44)'],
      [1, 'rgba(208, 132, 114, 0)'],
    ]);
    ctx.beginPath();
    ctx.ellipse(bx, 296, 34, 22, rot, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 249, 242, 0.44)';
    ctx.beginPath();
    ctx.ellipse(bx, 258, 21, 15, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(180, 108, 95, 0.46)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(200, 252);
  ctx.bezierCurveTo(199, 270, 199, 286, 200, 298);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(176, 108, 95, 0.40)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(173, 278, 30, Math.PI * 0.20, Math.PI * 0.80);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(227, 278, 30, Math.PI * 0.20, Math.PI * 0.80);
  ctx.stroke();

  // Soft waist & cute navel
  ctx.strokeStyle = 'rgba(180, 110, 98, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(200, 386, 2.2, 4.2, 0, 0.2, Math.PI * 0.9);
  ctx.stroke();

  // Inner thigh soft depth
  ctx.fillStyle = makeRadialGrad(ctx, 201, 476, 4, 48, [
    [0, 'rgba(202, 128, 112, 0.34)'],
    [1, 'rgba(202, 128, 112, 0)'],
  ]);
  ctx.beginPath();
  ctx.ellipse(201, 492, 44, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy VN vertical leg highlights
  for (const [hx, hy, rx, ry, rot] of [
    [162, 535, 10, 56, 0.08],
    [234, 535, 9, 54, -0.09],
    [168, 706, 6.5, 44, 0.04],
    [241, 706, 6.0, 44, -0.06],
  ]) {
    ctx.fillStyle = 'rgba(255, 249, 242, 0.42)';
    ctx.beginPath();
    ctx.ellipse(hx, hy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft rosy knees
  for (const [kx, ky] of [[171, 624], [235, 624]]) {
    ctx.fillStyle = makeRadialGrad(ctx, kx, ky, 3, 24, [
      [0, 'rgba(232, 148, 134, 0.36)'],
      [1, 'rgba(232, 148, 134, 0)'],
    ]);
    ctx.beginPath();
    ctx.ellipse(kx, ky, 18, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 244, 234, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(kx, ky - 2, 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // Delicate bare toes
  ctx.strokeStyle = 'rgba(176, 110, 98, 0.45)';
  ctx.lineWidth = 1.2;
  for (const tx of [159, 165, 171, 176]) {
    ctx.beginPath(); ctx.moveTo(tx, 815); ctx.lineTo(tx, 821); ctx.stroke();
  }
  for (const tx of [234, 240, 246, 252]) {
    ctx.beginPath(); ctx.moveTo(tx, 815); ctx.lineTo(tx, 821); ctx.stroke();
  }
  ctx.restore();

  // Outer lineart of torso/legs
  traceTorsoAndLegs(ctx);
  ctx.strokeStyle = LINE_SKIN;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  // Smoothly paint over shoulder-to-arm seam slightly inside shoulders so long-sleeve tops cover it cleanly
  ctx.fillStyle = SKIN_BASE;
  ctx.beginPath();
  ctx.ellipse(149, 228, 12, 13, 0.25, 0, Math.PI * 2);
  ctx.ellipse(251, 228, 12, 13, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(182, 112, 98, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(148, 242);
  ctx.quadraticCurveTo(149, 254, 145, 266);
  ctx.moveTo(252, 242);
  ctx.quadraticCurveTo(251, 254, 255, 266);
  ctx.stroke();

  ctx.restore();
}

// ---------- Luminous Modern Visual-Novel Face ----------

function drawHeadAndFace(ctx, exp, isBlinking, blushing, t) {
  ctx.save();

  for (const side of [-1, 1]) {
    ctx.fillStyle = SKIN_MID;
    ctx.strokeStyle = LINE_SKIN;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(200 + side * 44, 128, 7, 12, side * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Soft youthful adult anime face contour
  ctx.beginPath();
  ctx.moveTo(156, 114);
  ctx.bezierCurveTo(155, 76, 174, 62, 200, 62);
  ctx.bezierCurveTo(226, 62, 245, 76, 244, 114);
  ctx.bezierCurveTo(243, 138, 234, 152, 217, 161);
  ctx.bezierCurveTo(207, 167, 193, 167, 183, 161);
  ctx.bezierCurveTo(166, 152, 157, 138, 156, 114);
  ctx.closePath();

  ctx.fillStyle = makeRadialGrad(ctx, 195, 112, 12, 60, [
    [0, '#FFF7EF'],
    [0.6, SKIN_BASE],
    [1, SKIN_MID],
  ]);
  ctx.fill();
  ctx.strokeStyle = LINE_SKIN;
  ctx.lineWidth = 1.55;
  ctx.stroke();

  // Warm rosy cheeks
  const blushAlpha = exp === 'shy' ? 0.54 : blushing ? 0.36 : exp === 'happy' ? 0.36 : 0.24;
  for (const side of [-1, 1]) {
    const chx = 200 + side * 27;
    const chy = 139;
    ctx.fillStyle = makeRadialGrad(ctx, chx, chy, 1, 18, [
      [0, `rgba(255, 122, 150, ${blushAlpha})`],
      [1, 'rgba(255, 122, 150, 0)'],
    ]);
    ctx.beginPath();
    ctx.ellipse(chx, chy, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (exp === 'shy') {
      ctx.strokeStyle = 'rgba(235, 92, 126, 0.68)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      for (const dx of [-5.5, 0, 5.5]) {
        ctx.beginPath();
        ctx.moveTo(chx + dx - 2.2, chy + 4);
        ctx.lineTo(chx + dx + 2.2, chy - 3.2);
        ctx.stroke();
      }
    }
  }

  // Luminous big emerald anime eyes
  const lx = 177;
  const rx = 223;
  const ey = 123;

  if (exp === 'happy') {
    for (const ex of [lx, rx]) {
      ctx.strokeStyle = '#47251D';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 5, 12, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      const dir = ex < 200 ? -1 : 1;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex + dir * 10, ey);
      ctx.lineTo(ex + dir * 15, ey - 3.5);
      ctx.stroke();
    }
  } else if (isBlinking) {
    for (const ex of [lx, rx]) {
      ctx.strokeStyle = '#47251D';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey - 2, 12, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
    }
  } else {
    for (const [ex, side] of [[lx, -1], [rx, 1]]) {
      const halfLid = exp === 'cozy_sleepy';
      ctx.save();
      ctx.beginPath();
      if (halfLid) {
        ctx.moveTo(ex - 13.5, ey + 2);
        ctx.quadraticCurveTo(ex, ey - 4, ex + 13.5, ey + 2);
        ctx.quadraticCurveTo(ex, ey + 14, ex - 13.5, ey + 2);
      } else {
        ctx.ellipse(ex, ey, 12.8, 13.8, 0, 0, Math.PI * 2);
      }
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(116, 124, 162, 0.22)';
      ctx.fillRect(ex - 16, ey - 17, 32, 11);

      const irisY = halfLid ? ey + 3.5 : ey + 0.5;
      ctx.fillStyle = makeLinearGrad(ctx, ex, irisY - 12, ex, irisY + 12, [
        [0, '#0E3323'],
        [0.42, '#1E734C'],
        [0.78, '#3DC982'],
        [1, '#A6F7C6'],
      ]);
      ctx.beginPath();
      ctx.ellipse(ex + side * -0.5, irisY, 9.6, 11.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0D291E';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(190, 255, 214, 0.7)';
      ctx.beginPath();
      ctx.ellipse(ex + side * -0.5, irisY + 6.4, 6.4, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0C241A';
      ctx.beginPath();
      ctx.ellipse(ex + side * -0.5, irisY - 0.5, 4.2, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex - 3.6, irisY - 4.6, 3.6, 3.2, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 3.6, irisY + 4.2, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#381B15';
      ctx.lineWidth = halfLid ? 3.2 : 3.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (halfLid) {
        ctx.moveTo(ex - 14, ey + 1.5);
        ctx.quadraticCurveTo(ex, ey - 3.5, ex + 14, ey + 1.5);
      } else {
        ctx.moveTo(ex - 13.2 * side, ey - 1.5);
        ctx.bezierCurveTo(ex - 6 * side, ey - 14.5, ex + 8 * side, ey - 13.5, ex + 14 * side, ey - 2);
      }
      ctx.stroke();

      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(ex + 12.8 * side, ey - 2.5);
      ctx.lineTo(ex + 16.5 * side, ey - 5.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(72, 36, 28, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, ey + 1.8, 11.8, Math.PI * 0.25, Math.PI * 0.75);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Delicate expressive eyebrows
  ctx.strokeStyle = '#6E382A';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  if (exp === 'shy') {
    ctx.beginPath();
    ctx.moveTo(lx - 10, 102); ctx.quadraticCurveTo(lx - 1, 98, lx + 9, 95);
    ctx.moveTo(rx + 10, 102); ctx.quadraticCurveTo(rx + 1, 98, rx - 9, 95);
    ctx.stroke();
  } else if (exp === 'happy') {
    ctx.beginPath();
    ctx.moveTo(lx - 10, 100); ctx.quadraticCurveTo(lx, 93, lx + 9, 98);
    ctx.moveTo(rx - 9, 98); ctx.quadraticCurveTo(rx, 93, rx + 10, 100);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(lx - 10, 102); ctx.quadraticCurveTo(lx, 98, lx + 9, 101);
    ctx.moveTo(rx - 9, 101); ctx.quadraticCurveTo(rx, 98, rx + 10, 102);
    ctx.stroke();
  }

  // Tiny anime nose
  ctx.fillStyle = 'rgba(196, 128, 112, 0.62)';
  ctx.beginPath(); ctx.ellipse(200, 142, 1.2, 2.0, 0, 0, Math.PI * 2); ctx.fill();

  // Mouth
  if (exp === 'happy') {
    ctx.fillStyle = '#E06B7D';
    ctx.strokeStyle = '#9E4050';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(190, 150);
    ctx.quadraticCurveTo(200, 152, 210, 150);
    ctx.quadraticCurveTo(208, 162, 200, 162);
    ctx.quadraticCurveTo(192, 162, 190, 150);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFB6C2';
    ctx.beginPath(); ctx.ellipse(200, 158, 5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.stroke();
  } else if (exp === 'shy') {
    ctx.strokeStyle = '#B05864';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(193, 154);
    ctx.bezierCurveTo(196, 151.5, 200, 156, 204, 152.5);
    ctx.quadraticCurveTo(206, 151.5, 207, 153);
    ctx.stroke();
  } else if (exp === 'cozy_sleepy') {
    ctx.fillStyle = '#C96E7B';
    ctx.strokeStyle = '#9C4856';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(200, 154, 4.0, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.strokeStyle = '#AD5C66';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(192, 152);
    ctx.quadraticCurveTo(200, 157.5, 208, 152);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 196, 204, 0.58)';
    ctx.beginPath(); ctx.ellipse(200, 157.5, 4.2, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (exp === 'cozy_sleepy') {
    const zOff = (t * 24) % 48;
    ctx.save();
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.fillStyle = `rgba(224, 236, 255, ${(1 - zOff / 48).toFixed(2)})`;
    ctx.fillText('z', 258 + Math.sin(t * 2) * 5, 102 - zOff);
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.fillText('Z', 274 + Math.cos(t * 2) * 5, 78 - ((zOff + 20) % 48));
    ctx.restore();
  }

  ctx.restore();
}

// ---------- Outfit Helpers ----------

function drawLaceEdge(ctx, x0, x1, y, amp, step, fillCol, strokeCol) {
  ctx.save();
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  for (let x = x0; x < x1; x += step) {
    const nx = Math.min(x1, x + step);
    ctx.quadraticCurveTo((x + nx) / 2, y + amp, nx, y);
  }
  ctx.lineTo(x1, y - 3);
  ctx.lineTo(x0, y - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSheerStockings(ctx, topY, botY, topTint = 'rgba(26, 24, 38, 0.72)', bodyTint = 'rgba(30, 26, 40, 0.56)', laceBand = true) {
  ctx.save();
  traceTorsoAndLegs(ctx);
  ctx.clip();
  ctx.fillStyle = makeLinearGrad(ctx, 128, topY, 272, topY, [
    [0, 'rgba(18, 16, 28, 0.78)'],
    [0.18, bodyTint],
    [0.42, 'rgba(54, 48, 68, 0.34)'],
    [0.58, bodyTint],
    [0.84, 'rgba(54, 48, 68, 0.32)'],
    [1, 'rgba(18, 16, 28, 0.78)'],
  ]);
  ctx.fillRect(120, topY, 170, botY - topY);
  ctx.fillStyle = topTint;
  ctx.fillRect(120, topY, 170, 11);
  if (laceBand) {
    ctx.strokeStyle = '#141220';
    ctx.lineWidth = 1.4;
    for (let x = 132; x < 268; x += 9) {
      ctx.beginPath(); ctx.arc(x, topY + 11, 4.5, 0, Math.PI); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(188, 118, 106, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(136, topY - 1); ctx.quadraticCurveTo(166, topY + 4, 198, topY - 1);
  ctx.moveTo(204, topY - 1); ctx.quadraticCurveTo(234, topY + 4, 266, topY - 1);
  ctx.stroke();
  ctx.restore();
}

function drawWhiteThighHighs(ctx, topY) {
  ctx.save();
  traceTorsoAndLegs(ctx);
  ctx.clip();
  ctx.fillStyle = makeLinearGrad(ctx, 134, topY, 266, topY, [
    [0, '#C7D3E3'],
    [0.18, '#F2F6FC'],
    [0.34, '#FFFFFF'],
    [0.52, '#D7E2EF'],
    [0.72, '#FFFFFF'],
    [1, '#BFD0E3'],
  ]);
  ctx.fillRect(125, topY, 160, 825 - topY);
  ctx.strokeStyle = '#8FA1B8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(130, topY + 1); ctx.lineTo(270, topY + 1);
  ctx.moveTo(130, topY + 15); ctx.lineTo(270, topY + 15);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(143, 161, 184, 0.52)';
  ctx.lineWidth = 1.2;
  for (let x = 138; x < 268; x += 6) {
    ctx.beginPath(); ctx.moveTo(x, topY + 2); ctx.lineTo(x, topY + 15); ctx.stroke();
  }
  ctx.restore();
}

function drawDarkHeels(ctx) {
  ctx.save();
  for (const [x0, x1, bx] of [[156, 185, 166], [224, 254, 244]]) {
    ctx.strokeStyle = '#151722';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(x0, 774); ctx.quadraticCurveTo((x0 + x1) / 2, 779, x1, 774); ctx.stroke();
    ctx.fillStyle = '#E8CE8C';
    ctx.fillRect(bx - 2, 772, 4, 4);
  }
  for (const [cx, rx] of [[168, 18], [242, 19]]) {
    ctx.fillStyle = makeLinearGrad(ctx, cx - rx, 794, cx + rx, 822, [
      [0, '#14151E'],
      [0.45, '#343850'],
      [1, '#0F1017'],
    ]);
    ctx.strokeStyle = '#0B0C12';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(cx, 811, rx, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(170, 182, 218, 0.55)';
    ctx.beginPath(); ctx.ellipse(cx - 5, 807, 7, 3.2, -0.35, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawSneakers(ctx, mainCol, accentCol, soleCol) {
  ctx.save();
  for (const [cx, rx] of [[168, 20], [242, 21]]) {
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#2B3242';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - rx + 2, 786);
    ctx.bezierCurveTo(cx - rx, 776, cx + rx, 776, cx + rx - 2, 786);
    ctx.lineTo(cx + rx + 1, 814);
    ctx.quadraticCurveTo(cx, 826, cx - rx - 1, 814);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = soleCol;
    ctx.beginPath(); ctx.ellipse(cx, 817, rx - 1, 5.5, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = accentCol; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx - 12, 805); ctx.quadraticCurveTo(cx, 811, cx + 12, 805); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6;
    for (const ly of [788, 794, 800]) { ctx.beginPath(); ctx.moveTo(cx - 6, ly); ctx.lineTo(cx + 6, ly); ctx.stroke(); }
  }
  ctx.restore();
}

function drawSlippers(ctx, col, shadeCol) {
  ctx.save();
  for (const cx of [168, 242]) {
    ctx.fillStyle = makeRadialGrad(ctx, cx - 4, 802, 4, 24, [[0, col], [1, shadeCol]]);
    ctx.strokeStyle = '#5E4648';
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.ellipse(cx, 807, 22, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, 808, 15, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }
  ctx.restore();
}

// ---------- All 11 Outfits ----------

function drawOutfit(ctx, outfit) {
  ctx.save();

  if (outfit === 'silk_slip') {
    // Thin spaghetti straps
    ctx.strokeStyle = '#360C1B'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(166, 203); ctx.quadraticCurveTo(162, 226, 158, 248);
    ctx.moveTo(234, 203); ctx.quadraticCurveTo(238, 226, 242, 248);
    ctx.stroke();
    ctx.strokeStyle = '#B02A57'; ctx.lineWidth = 1.3; ctx.stroke();

    const dressPath = () => {
      ctx.beginPath();
      ctx.moveTo(145, 248);
      ctx.quadraticCurveTo(169, 226, 200, 270);
      ctx.quadraticCurveTo(231, 226, 255, 248);
      ctx.bezierCurveTo(259, 280, 249, 308, 241, 338);
      ctx.bezierCurveTo(237, 360, 260, 404, 276, 464);
      ctx.bezierCurveTo(281, 486, 284, 502, 282, 514);
      ctx.quadraticCurveTo(200, 526, 118, 514);
      ctx.bezierCurveTo(116, 502, 119, 486, 124, 464);
      ctx.bezierCurveTo(140, 404, 163, 360, 159, 338);
      ctx.bezierCurveTo(151, 308, 141, 280, 145, 248);
      ctx.closePath();
    };
    dressPath();
    ctx.fillStyle = makeLinearGrad(ctx, 118, 240, 282, 518, [
      [0, '#4A1024'],
      [0.24, '#A32750'],
      [0.40, '#D44A79'],
      [0.58, '#8A1E42'],
      [0.80, '#661530'],
      [1, '#3B0A1B'],
    ]);
    ctx.fill();

    ctx.save();
    dressPath();
    ctx.clip();
    for (const [bx, rot, alpha] of [[173, -0.25, 0.58], [227, 0.25, 0.44]]) {
      ctx.fillStyle = makeRadialGrad(ctx, bx, 268, 4, 34, [
        [0, `rgba(255, 172, 202, ${alpha})`],
        [1, 'rgba(255, 172, 202, 0)'],
      ]);
      ctx.beginPath(); ctx.ellipse(bx, 266, 30, 22, rot, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(54, 10, 26, 0.56)'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.arc(173, 280, 29, Math.PI * 0.2, Math.PI * 0.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(227, 280, 29, Math.PI * 0.15, Math.PI * 0.8); ctx.stroke();

    ctx.fillStyle = makeLinearGrad(ctx, 144, 320, 178, 514, [
      [0, 'rgba(255, 180, 208, 0)'],
      [0.45, 'rgba(255, 180, 208, 0.48)'],
      [1, 'rgba(255, 180, 208, 0.12)'],
    ]);
    ctx.beginPath();
    ctx.moveTo(164, 328); ctx.bezierCurveTo(152, 390, 140, 448, 136, 514);
    ctx.lineTo(162, 514); ctx.bezierCurveTo(166, 452, 174, 392, 178, 328);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(46, 8, 22, 0.40)'; ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(186, 370); ctx.bezierCurveTo(182, 422, 176, 468, 172, 514);
    ctx.moveTo(222, 370); ctx.bezierCurveTo(228, 422, 238, 468, 244, 514);
    ctx.stroke();
    ctx.restore();

    dressPath();
    ctx.strokeStyle = '#310918'; ctx.lineWidth = 2.0; ctx.stroke();

    // Symmetrical delicate dark lace edge on BOTH sides of sweetheart neckline
    ctx.strokeStyle = '#240612'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(145, 248); ctx.quadraticCurveTo(169, 226, 200, 270); ctx.quadraticCurveTo(231, 226, 255, 248);
    ctx.stroke();
    ctx.strokeStyle = '#3D0F21'; ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const u = i / 4;
        const lx = 200 + side * (10 + u * 38);
        const ly = 258 - Math.sin(u * Math.PI) * 14 - u * 10;
        ctx.beginPath(); ctx.arc(lx, ly - 3, 4.0, Math.PI, 0); ctx.stroke();
      }
    }
    drawLaceEdge(ctx, 119, 281, 516, 12, 11, 'rgba(38, 8, 20, 0.85)', '#210510');

    // Tiny satin ribbon bow at center neckline
    ctx.fillStyle = '#E87FA2'; ctx.strokeStyle = '#3B0C1E'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(193, 271, 7, 4, -0.35, 0, Math.PI * 2);
    ctx.ellipse(207, 271, 7, 4, 0.35, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(200, 272, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  else if (outfit === 'boyfriend_shirt') {
    drawWhiteThighHighs(ctx, 562);

    const shirtPath = () => {
      ctx.beginPath();
      // Slipping smoothly off viewer's left shoulder showing bare collarbone
      ctx.moveTo(126, 236);
      ctx.bezierCurveTo(150, 242, 172, 266, 200, 288);
      ctx.bezierCurveTo(212, 248, 224, 212, 235, 200);
      ctx.bezierCurveTo(256, 204, 278, 224, 294, 300);
      ctx.lineTo(304, 344);
      ctx.quadraticCurveTo(286, 356, 268, 344);
      ctx.bezierCurveTo(274, 398, 284, 456, 282, 496);
      ctx.quadraticCurveTo(242, 516, 200, 502);
      ctx.quadraticCurveTo(158, 516, 118, 496);
      ctx.bezierCurveTo(116, 456, 126, 398, 132, 344);
      ctx.quadraticCurveTo(112, 356, 96, 342);
      ctx.lineTo(106, 296);
      ctx.bezierCurveTo(112, 264, 116, 242, 126, 236);
      ctx.closePath();
    };
    shirtPath();
    ctx.fillStyle = makeLinearGrad(ctx, 110, 200, 290, 510, [
      [0, '#FFFFFF'],
      [0.32, '#F0F5FC'],
      [0.68, '#D7E3F2'],
      [1, '#B8CBE0'],
    ]);
    ctx.fill();

    ctx.save();
    shirtPath();
    ctx.clip();
    // Soft collar fold on right shoulder
    ctx.fillStyle = '#E1ECF8'; ctx.strokeStyle = '#6A7E99'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(234, 200); ctx.lineTo(248, 232); ctx.lineTo(208, 276);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Billowing drape folds
    ctx.strokeStyle = 'rgba(130, 152, 180, 0.38)'; ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(150, 326); ctx.bezierCurveTo(146, 384, 140, 444, 136, 498);
    ctx.moveTo(250, 326); ctx.bezierCurveTo(254, 384, 260, 444, 264, 498);
    ctx.stroke();
    // Placket & buttons
    ctx.fillStyle = 'rgba(220, 232, 246, 0.85)';
    ctx.fillRect(194, 288, 12, 218);
    ctx.strokeStyle = '#8FA4BE'; ctx.lineWidth = 1.3;
    ctx.strokeRect(194, 288, 12, 218);
    for (const by of [320, 362, 404, 446, 482]) {
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#6A7E99'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(200, by, 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = '#7388A3'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(98, 328); ctx.quadraticCurveTo(116, 338, 132, 328);
    ctx.moveTo(268, 328); ctx.quadraticCurveTo(286, 338, 302, 328);
    ctx.stroke();
    ctx.restore();

    shirtPath();
    ctx.strokeStyle = '#5D708A'; ctx.lineWidth = 2.0; ctx.stroke();
  }

  else if (outfit === 'crop_shorts') {
    const topPath = () => {
      ctx.beginPath();
      ctx.moveTo(119, 244);
      ctx.quadraticCurveTo(200, 226, 281, 244);
      ctx.bezierCurveTo(286, 262, 283, 282, 276, 294);
      ctx.lineTo(254, 286);
      ctx.bezierCurveTo(252, 300, 247, 314, 242, 322);
      // Curved bust-hugging hem
      ctx.quadraticCurveTo(222, 332, 200, 320);
      ctx.quadraticCurveTo(178, 332, 158, 322);
      ctx.bezierCurveTo(153, 314, 148, 300, 146, 286);
      ctx.lineTo(124, 294);
      ctx.bezierCurveTo(117, 282, 114, 262, 119, 244);
      ctx.closePath();
    };
    topPath();
    ctx.fillStyle = makeLinearGrad(ctx, 120, 232, 280, 326, [
      [0, '#1D2130'],
      [0.28, '#3D4460'],
      [0.50, '#2B3147'],
      [0.76, '#3B425E'],
      [1, '#191C28'],
    ]);
    ctx.fill();

    ctx.save();
    topPath();
    ctx.clip();
    for (const [bx, rot] of [[173, -0.2], [227, 0.2]]) {
      ctx.fillStyle = makeRadialGrad(ctx, bx, 268, 4, 34, [
        [0, 'rgba(138, 150, 194, 0.48)'],
        [1, 'rgba(138, 150, 194, 0)'],
      ]);
      ctx.beginPath(); ctx.ellipse(bx, 268, 30, 22, rot, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20, 22, 34, 0.30)'; ctx.lineWidth = 1.4;
    for (let x = 148; x <= 252; x += 8) { ctx.beginPath(); ctx.moveTo(x, 232); ctx.lineTo(x, 328); ctx.stroke(); }
    ctx.restore();

    topPath();
    ctx.strokeStyle = '#12141E'; ctx.lineWidth = 2.0; ctx.stroke();

    // Soft under-top shadow on bare midriff
    ctx.fillStyle = 'rgba(186, 112, 98, 0.24)';
    ctx.beginPath(); ctx.ellipse(200, 326, 44, 6, 0, 0, Math.PI * 2); ctx.fill();

    // High-cut curved denim micro-shorts
    const shortsPath = () => {
      ctx.beginPath();
      ctx.moveTo(143, 404);
      ctx.quadraticCurveTo(200, 412, 257, 404);
      ctx.bezierCurveTo(269, 424, 276, 450, 272, 472);
      ctx.quadraticCurveTo(234, 482, 204, 472);
      ctx.lineTo(200, 458);
      ctx.lineTo(196, 472);
      ctx.quadraticCurveTo(166, 482, 128, 472);
      ctx.bezierCurveTo(124, 450, 131, 424, 143, 404);
      ctx.closePath();
    };
    shortsPath();
    ctx.fillStyle = makeLinearGrad(ctx, 126, 404, 274, 476, [
      [0, '#446A9E'],
      [0.26, '#77A4DF'],
      [0.52, '#5E8AC4'],
      [0.78, '#7CA8E0'],
      [1, '#3D5F91'],
    ]);
    ctx.fill();

    ctx.save();
    shortsPath();
    ctx.clip();
    ctx.strokeStyle = '#2B466E'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(136, 418); ctx.quadraticCurveTo(200, 426, 264, 418); ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 224, 180, 0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(144, 424); ctx.quadraticCurveTo(160, 442, 178, 444);
    ctx.moveTo(256, 424); ctx.quadraticCurveTo(240, 442, 222, 444);
    ctx.stroke();
    ctx.strokeStyle = '#2B466E';
    ctx.beginPath(); ctx.moveTo(200, 418); ctx.lineTo(200, 456); ctx.stroke();
    ctx.fillStyle = '#E0BA6E'; ctx.strokeStyle = '#735728'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(200, 413, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (const bx of [156, 178, 222, 244]) { ctx.fillStyle = '#537DB8'; ctx.fillRect(bx - 2.5, 405, 5, 16); }
    ctx.strokeStyle = '#E5F0FF'; ctx.lineWidth = 3.2; ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(128, 470); ctx.quadraticCurveTo(166, 480, 196, 470);
    ctx.moveTo(204, 470); ctx.quadraticCurveTo(234, 480, 272, 470);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    shortsPath();
    ctx.strokeStyle = '#233A5C'; ctx.lineWidth = 2.0; ctx.stroke();
  }

  else if (outfit === 'swimsuit') {
    // Halter straps
    ctx.strokeStyle = '#122244'; ctx.lineWidth = 5.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(170, 238); ctx.bezierCurveTo(176, 212, 184, 194, 188, 178);
    ctx.moveTo(230, 238); ctx.bezierCurveTo(224, 212, 216, 194, 212, 178);
    ctx.stroke();
    ctx.strokeStyle = '#F2F6FF'; ctx.lineWidth = 1.6; ctx.stroke();

    // Sculpted navy bikini cups with crisp white trim
    for (const [dir, cx] of [[-1, 173], [1, 227]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * -4, 238);
      ctx.bezierCurveTo(cx + dir * 26, 250, cx + dir * 34, 282, cx + dir * 28, 300);
      ctx.quadraticCurveTo(cx, 314, cx - dir * 27, 298);
      ctx.bezierCurveTo(cx - dir * 27, 274, cx - dir * 18, 248, cx + dir * -4, 238);
      ctx.closePath();
      ctx.fillStyle = makeRadialGrad(ctx, cx - 6, 266, 4, 34, [
        [0, '#5185DE'],
        [0.55, '#2A4F96'],
        [1, '#162C5B'],
      ]);
      ctx.fill();
      ctx.strokeStyle = '#F4F8FF'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.strokeStyle = '#0D1A36'; ctx.lineWidth = 1.6; ctx.stroke();
    }

    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#0E1C38'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(194, 296, 6.5, 3.6, -0.3, 0, Math.PI * 2);
    ctx.ellipse(206, 296, 6.5, 3.6, 0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#F4F8FF'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(198, 298); ctx.quadraticCurveTo(192, 314, 188, 326);
    ctx.moveTo(202, 298); ctx.quadraticCurveTo(208, 314, 212, 326);
    ctx.stroke();

    // Low-rise curvy hip bikini bottoms
    ctx.beginPath();
    ctx.moveTo(132, 424);
    ctx.quadraticCurveTo(200, 444, 268, 424);
    ctx.bezierCurveTo(236, 452, 222, 474, 216, 492);
    ctx.quadraticCurveTo(200, 498, 184, 492);
    ctx.bezierCurveTo(178, 474, 164, 452, 132, 424);
    ctx.closePath();
    ctx.fillStyle = makeLinearGrad(ctx, 136, 424, 264, 494, [
      [0, '#193163'],
      [0.36, '#3F70C4'],
      [0.64, '#2A4F96'],
      [1, '#14264D'],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#F4F8FF'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.strokeStyle = '#0D1A36'; ctx.lineWidth = 1.6; ctx.stroke();

    for (const [hx, side] of [[131, -1], [269, 1]]) {
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#0E1C38'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(hx + side * 6, 421, 7, 3.8, side * -0.4, 0, Math.PI * 2);
      ctx.ellipse(hx + side * 5, 428, 6.5, 3.4, side * 0.4, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(hx + side * 4, 428); ctx.quadraticCurveTo(hx + side * 12, 444, hx + side * 10, 460); ctx.stroke();
    }
  }

  else if (outfit === 'evening_dress') {
    drawSheerStockings(ctx, 560, 822, 'rgba(20, 18, 30, 0.78)', 'rgba(28, 25, 38, 0.56)', true);
    drawDarkHeels(ctx);

    ctx.strokeStyle = '#12131C'; ctx.lineWidth = 7.0;
    ctx.beginPath(); ctx.moveTo(183, 185); ctx.quadraticCurveTo(200, 192, 217, 185); ctx.stroke();
    ctx.fillStyle = '#F2D68A'; ctx.strokeStyle = '#6E5520'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(200, 190); ctx.lineTo(204, 196); ctx.lineTo(200, 202); ctx.lineTo(196, 196); ctx.closePath(); ctx.fill(); ctx.stroke();

    for (const [x0, y0, x1, y1] of [[117, 240, 150, 248], [250, 248, 283, 240]]) {
      ctx.fillStyle = makeLinearGrad(ctx, x0, y0, x1, y1 + 26, [[0, '#1A1C28'], [0.5, '#383E5C'], [1, '#12141E']]);
      ctx.strokeStyle = '#0B0C12'; ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 - 8, x1, y1);
      ctx.lineTo(x1 - 2, y1 + 22); ctx.quadraticCurveTo((x0 + x1) / 2, y1 + 30, x0 + 2, y0 + 22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    const drPath = () => {
      ctx.beginPath();
      ctx.moveTo(144, 246);
      ctx.quadraticCurveTo(169, 224, 200, 268);
      ctx.quadraticCurveTo(231, 224, 256, 246);
      ctx.bezierCurveTo(260, 280, 250, 308, 240, 342);
      ctx.bezierCurveTo(238, 362, 266, 404, 276, 460);
      ctx.lineTo(280, 520);
      ctx.lineTo(252, 522);
      ctx.bezierCurveTo(248, 488, 240, 460, 232, 444);
      ctx.bezierCurveTo(230, 464, 226, 492, 222, 522);
      ctx.quadraticCurveTo(170, 530, 122, 520);
      ctx.bezierCurveTo(122, 460, 132, 404, 160, 342);
      ctx.bezierCurveTo(150, 308, 140, 280, 144, 246);
      ctx.closePath();
    };
    drPath();
    ctx.fillStyle = makeLinearGrad(ctx, 122, 240, 278, 526, [
      [0, '#131520'],
      [0.24, '#39405E'],
      [0.36, '#525C85'],
      [0.56, '#242738'],
      [0.82, '#1D202E'],
      [1, '#0F111A'],
    ]);
    ctx.fill();

    ctx.save();
    drPath();
    ctx.clip();
    ctx.fillStyle = makeRadialGrad(ctx, 173, 266, 4, 34, [
      [0, 'rgba(154, 168, 220, 0.46)'],
      [1, 'rgba(154, 168, 220, 0)'],
    ]);
    ctx.beginPath(); ctx.ellipse(173, 266, 28, 22, -0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = makeLinearGrad(ctx, 146, 320, 180, 522, [
      [0, 'rgba(144, 158, 212, 0)'],
      [0.5, 'rgba(144, 158, 212, 0.36)'],
      [1, 'rgba(144, 158, 212, 0.08)'],
    ]);
    ctx.beginPath();
    ctx.moveTo(168, 328); ctx.bezierCurveTo(154, 392, 146, 456, 144, 522);
    ctx.lineTo(166, 522); ctx.bezierCurveTo(168, 458, 176, 392, 182, 328);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(10, 11, 18, 0.55)'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(173, 280, 29, Math.PI * 0.2, Math.PI * 0.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(227, 280, 29, Math.PI * 0.15, Math.PI * 0.8); ctx.stroke();
    ctx.restore();

    drPath();
    ctx.strokeStyle = '#0B0C14'; ctx.lineWidth = 2.0; ctx.stroke();
  }

  else if (outfit === 'blue_shirt_jeans') {
    ctx.save();
    traceTorsoAndLegs(ctx);
    ctx.clip();
    ctx.fillStyle = makeLinearGrad(ctx, 126, 360, 274, 770, [
      [0, '#2B4A7A'],
      [0.26, '#4F7AB5'],
      [0.44, '#3B639C'],
      [0.72, '#5480BC'],
      [1, '#253F69'],
    ]);
    ctx.fillRect(118, 362, 172, 412);
    ctx.strokeStyle = '#1E3457'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(200, 366); ctx.lineTo(200, 456);
    ctx.moveTo(132, 392); ctx.quadraticCurveTo(160, 408, 178, 392);
    ctx.moveTo(268, 392); ctx.quadraticCurveTo(240, 408, 222, 392);
    ctx.stroke();
    ctx.fillStyle = 'rgba(182, 214, 255, 0.26)';
    ctx.beginPath();
    ctx.ellipse(166, 520, 15, 64, 0.08, 0, Math.PI * 2);
    ctx.ellipse(234, 520, 14, 62, -0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const shPath = () => {
      ctx.beginPath();
      ctx.moveTo(182, 198); ctx.quadraticCurveTo(200, 228, 218, 198);
      ctx.bezierCurveTo(256, 202, 274, 218, 288, 294);
      ctx.lineTo(298, 336); ctx.quadraticCurveTo(280, 344, 264, 334);
      ctx.lineTo(250, 268); ctx.bezierCurveTo(246, 304, 240, 342, 246, 366);
      ctx.quadraticCurveTo(200, 376, 154, 366);
      ctx.bezierCurveTo(160, 342, 154, 304, 150, 268);
      ctx.lineTo(136, 334); ctx.quadraticCurveTo(120, 344, 102, 336);
      ctx.lineTo(112, 294); ctx.bezierCurveTo(126, 218, 144, 202, 182, 198);
      ctx.closePath();
    };
    shPath();
    ctx.fillStyle = makeLinearGrad(ctx, 110, 200, 290, 372, [
      [0, '#D2EBFF'], [0.32, '#A8D4F5'], [0.68, '#85B8E3'], [1, '#689AC7'],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#3C628A'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = '#4B749E'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(200, 224); ctx.lineTo(200, 368); ctx.stroke();
    for (const by of [258, 290, 322, 352]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(200, by, 3.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    drawSneakers(ctx, '#F2F5FA', '#7DA3CC', '#D0DAE8');
  }

  else if (outfit === 'oversize_hoodie') {
    ctx.save();
    traceTorsoAndLegs(ctx);
    ctx.clip();
    ctx.fillStyle = '#2A2D3D';
    ctx.fillRect(124, 442, 156, 42);
    ctx.restore();
    drawSheerStockings(ctx, 560, 816, '#232634', 'rgba(42, 46, 62, 0.96)', false);
    drawSlippers(ctx, '#A88A92', '#7D636A');

    const hdPath = () => {
      ctx.beginPath();
      ctx.moveTo(164, 198); ctx.quadraticCurveTo(200, 226, 236, 198);
      ctx.bezierCurveTo(266, 208, 292, 240, 304, 326);
      ctx.lineTo(312, 404); ctx.quadraticCurveTo(294, 412, 276, 404);
      ctx.lineTo(268, 344); ctx.bezierCurveTo(274, 394, 278, 434, 274, 456);
      ctx.quadraticCurveTo(200, 468, 126, 456);
      ctx.bezierCurveTo(122, 434, 126, 394, 132, 344);
      ctx.lineTo(124, 404); ctx.quadraticCurveTo(106, 412, 88, 404);
      ctx.lineTo(96, 326); ctx.bezierCurveTo(108, 240, 134, 208, 164, 198);
      ctx.closePath();
    };
    hdPath();
    ctx.fillStyle = makeLinearGrad(ctx, 100, 200, 300, 464, [
      [0, '#85A2C4'], [0.36, '#6581A3'], [0.78, '#4B6280'], [1, '#3B4E66'],
    ]);
    ctx.fill();
    ctx.strokeStyle = '#2B3A4D'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.fillStyle = 'rgba(42, 58, 78, 0.25)'; ctx.strokeStyle = '#364A61'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(156, 376); ctx.lineTo(244, 376); ctx.lineTo(256, 428); ctx.lineTo(144, 428); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#E8F0FA'; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(186, 226); ctx.quadraticCurveTo(184, 266, 182, 294);
    ctx.moveTo(214, 226); ctx.quadraticCurveTo(216, 266, 218, 294);
    ctx.stroke();
  }

  else if (outfit === 'cozy_sweater') {
    drawWhiteThighHighs(ctx, 646);
    drawDarkHeels(ctx);
    ctx.beginPath();
    ctx.moveTo(142, 386); ctx.lineTo(258, 386); ctx.lineTo(288, 502);
    ctx.quadraticCurveTo(200, 518, 112, 502); ctx.closePath();
    ctx.fillStyle = makeLinearGrad(ctx, 120, 386, 280, 512, [[0, '#4A3C38'], [0.45, '#594843'], [1, '#362A27']]);
    ctx.fill(); ctx.strokeStyle = '#261D1B'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(28, 18, 16, 0.55)'; ctx.lineWidth = 1.8;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath(); ctx.moveTo(142 + (i / 6) * 116, 386); ctx.lineTo(112 + (i / 6) * 176, 508); ctx.stroke();
    }
    const swPath = () => {
      ctx.beginPath();
      ctx.moveTo(170, 198); ctx.quadraticCurveTo(200, 218, 230, 198);
      ctx.bezierCurveTo(266, 204, 288, 238, 298, 326);
      ctx.lineTo(306, 398); ctx.quadraticCurveTo(288, 404, 272, 396);
      ctx.lineTo(256, 316); ctx.bezierCurveTo(250, 348, 248, 378, 256, 394);
      ctx.quadraticCurveTo(200, 404, 144, 394);
      ctx.bezierCurveTo(152, 378, 150, 348, 144, 316);
      ctx.lineTo(128, 396); ctx.quadraticCurveTo(112, 404, 94, 398);
      ctx.lineTo(102, 326); ctx.bezierCurveTo(112, 238, 134, 204, 170, 198);
      ctx.closePath();
    };
    swPath();
    ctx.fillStyle = makeLinearGrad(ctx, 110, 200, 290, 400, [[0, '#F5DDD4'], [0.35, '#E3C2B6'], [0.8, '#C9A295'], [1, '#B38B7E']]);
    ctx.fill(); ctx.strokeStyle = '#755348'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(138, 98, 86, 0.35)'; ctx.lineWidth = 2.0;
    for (const kx of [172, 200, 228]) {
      ctx.beginPath();
      for (let ky = 224; ky < 382; ky += 18) { ctx.moveTo(kx - 5, ky); ctx.quadraticCurveTo(kx + 5, ky + 9, kx - 5, ky + 18); }
      ctx.stroke();
    }
  }

  else if (outfit === 'pajamas') {
    drawSlippers(ctx, '#F7EFE4', '#D9CBB8');
    ctx.save();
    traceTorsoAndLegs(ctx);
    ctx.clip();
    ctx.fillStyle = makeLinearGrad(ctx, 126, 380, 274, 770, [[0, '#CBE6FA'], [0.45, '#A7D0F0'], [1, '#84B4DC']]);
    ctx.fillRect(118, 382, 172, 392);
    ctx.fillStyle = '#FFF7D6';
    for (let y = 418; y < 760; y += 44) {
      for (let x = 148; x < 260; x += 36) {
        ctx.beginPath(); ctx.arc(x + ((y / 44) % 2) * 14, y, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    const pjPath = () => {
      ctx.beginPath();
      ctx.moveTo(178, 198); ctx.quadraticCurveTo(200, 226, 222, 198);
      ctx.bezierCurveTo(264, 204, 284, 238, 294, 326);
      ctx.lineTo(304, 396); ctx.quadraticCurveTo(286, 404, 268, 396);
      ctx.lineTo(254, 314); ctx.bezierCurveTo(252, 356, 256, 396, 258, 418);
      ctx.quadraticCurveTo(200, 428, 142, 418);
      ctx.bezierCurveTo(144, 396, 148, 356, 146, 314);
      ctx.lineTo(132, 396); ctx.quadraticCurveTo(114, 404, 96, 396);
      ctx.lineTo(106, 326); ctx.bezierCurveTo(116, 238, 136, 204, 178, 198);
      ctx.closePath();
    };
    pjPath();
    ctx.fillStyle = makeLinearGrad(ctx, 110, 200, 290, 422, [[0, '#D4ECFF'], [0.4, '#AED6F5'], [1, '#87B8E0']]);
    ctx.fill(); ctx.strokeStyle = '#537BA1'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(200, 226); ctx.lineTo(200, 420); ctx.stroke();
    for (const by of [258, 298, 338, 378]) { ctx.fillStyle = '#FFFDF5'; ctx.beginPath(); ctx.arc(200, by, 3.6, 0, Math.PI * 2); ctx.fill(); }
  }

  else if (outfit === 'street_cyber') {
    drawSneakers(ctx, '#262B38', '#4CE6F2', '#171A24');
    ctx.save();
    traceTorsoAndLegs(ctx);
    ctx.clip();
    ctx.fillStyle = '#252936'; ctx.fillRect(140, 740, 124, 52);
    ctx.fillStyle = makeLinearGrad(ctx, 150, 220, 250, 380, [[0, '#FFFFFF'], [1, '#D8E0EB']]);
    ctx.fillRect(146, 210, 108, 178);
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(140, 380); ctx.lineTo(260, 380); ctx.lineTo(288, 496);
    ctx.quadraticCurveTo(200, 512, 112, 496); ctx.closePath();
    ctx.fillStyle = '#232836'; ctx.fill(); ctx.strokeStyle = '#12151E'; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.strokeStyle = '#4CE6F2'; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.moveTo(116, 488); ctx.quadraticCurveTo(200, 504, 284, 488); ctx.stroke();

    for (const side of [-1, 1]) {
      const ix = 200 + side * 24;
      const sx = 200 + side * 44;
      const ox = 200 + side * 98;
      ctx.beginPath();
      ctx.moveTo(sx, 200);
      ctx.bezierCurveTo(200 + side * 72, 208, 200 + side * 92, 240, ox, 324);
      ctx.lineTo(200 + side * 104, 386); ctx.lineTo(200 + side * 76, 386);
      ctx.lineTo(200 + side * 62, 304); ctx.lineTo(200 + side * 56, 378);
      ctx.lineTo(ix, 378); ctx.lineTo(ix + side * 4, 224);
      ctx.closePath();
      ctx.fillStyle = makeLinearGrad(ctx, 110, 200, 290, 386, [[0, '#363E52'], [0.5, '#252A38'], [1, '#1A1E29']]);
      ctx.fill(); ctx.strokeStyle = '#11141C'; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.strokeStyle = '#4CE6F2'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(ix + side * 4, 224); ctx.lineTo(ix, 376); ctx.stroke();
    }
  }

  else if (outfit === 'kigurumi') {
    ctx.save();
    traceTorsoAndLegs(ctx);
    ctx.clip();
    ctx.fillStyle = makeLinearGrad(ctx, 120, 190, 280, 810, [[0, '#C78F61'], [0.45, '#B0784E'], [1, '#8C5B38']]);
    ctx.fillRect(100, 180, 200, 640);
    ctx.fillStyle = '#F5E4CC';
    ctx.beginPath(); ctx.ellipse(200, 344, 38, 92, 0, 0, Math.PI * 2); ctx.fill();
    for (const by of [282, 322, 362, 402]) {
      ctx.fillStyle = '#6E4226';
      ctx.beginPath(); ctx.arc(200, by, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    for (const traceFn of [traceArmLeft, traceArmRight]) {
      traceFn(ctx);
      ctx.fillStyle = '#B0784E'; ctx.fill();
      ctx.strokeStyle = '#5E3A21'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    // Rounded kigurumi shoulder caps covering body-arm join seamlessly
    ctx.fillStyle = '#B0784E';
    ctx.beginPath();
    ctx.ellipse(151, 224, 18, 20, 0.25, 0, Math.PI * 2);
    ctx.ellipse(249, 224, 18, 20, -0.25, 0, Math.PI * 2);
    ctx.fill();
    drawSlippers(ctx, '#A66F46', '#7A4D2D');
  }

  ctx.restore();
}

function drawKigurumiHood(ctx) {
  ctx.save();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#59331B'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(200 + side * 34, 62); ctx.quadraticCurveTo(200 + side * 44, 32, 200 + side * 52, 16);
    ctx.moveTo(200 + side * 44, 38); ctx.lineTo(200 + side * 66, 26);
    ctx.stroke();
    ctx.strokeStyle = '#7D4927'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = '#B0784E'; ctx.strokeStyle = '#59331B'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.ellipse(200 + side * 66, 78, 22, 11, side * -0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F2C9B2';
    ctx.beginPath(); ctx.ellipse(200 + side * 66, 79, 13, 5.5, side * -0.45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#B0784E'; ctx.lineWidth = 24;
  ctx.beginPath(); ctx.arc(200, 116, 62, Math.PI * 0.72, Math.PI * 2.28); ctx.stroke();
  ctx.strokeStyle = '#59331B'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(200, 116, 74, Math.PI * 0.72, Math.PI * 2.28); ctx.stroke();
  ctx.restore();
}

// ---------- Accessories ----------

function drawAccessoryHD(ctx, acc, isKigurumi, t) {
  if (!acc || acc === 'none') return;
  ctx.save();
  if (acc === 'glasses') {
    for (const ex of [177, 223]) {
      ctx.fillStyle = 'rgba(220, 244, 255, 0.22)';
      ctx.beginPath(); ctx.ellipse(ex, 124, 17, 13.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(ex - 9, 119); ctx.lineTo(ex - 3, 114); ctx.stroke();
      ctx.strokeStyle = '#4A342E'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(ex, 124, 17, 13.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#4A342E'; ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(194, 123); ctx.quadraticCurveTo(200, 118, 206, 123);
    ctx.moveTo(160, 122); ctx.lineTo(146, 118);
    ctx.moveTo(240, 122); ctx.lineTo(254, 118);
    ctx.stroke();
  } else if (acc === 'headphones') {
    if (isKigurumi) {
      ctx.strokeStyle = '#252C40'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(200, 186, 32, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#2F3A54';
        ctx.beginPath(); ctx.ellipse(200 + side * 30, 198, 12, 17, side * -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5ED6FF'; ctx.lineWidth = 2.4; ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#252C40'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(200, 116, 55, 72, 0, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
      ctx.strokeStyle = '#E6ECF7'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(200, 116, 54, 71, 0, Math.PI * 1.24, Math.PI * 1.76); ctx.stroke();
      for (const side of [-1, 1]) {
        const cx = 200 + side * 55;
        ctx.fillStyle = '#1F2536'; ctx.beginPath(); ctx.ellipse(cx - side * 4, 124, 9, 23, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#EDF2FA'; ctx.beginPath(); ctx.ellipse(cx + side * 4, 124, 7, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5ED6FF'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(cx + side * 4, 124, 4.5, 11, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  } else if (acc === 'cat_ears') {
    const oy = isKigurumi ? -4 : 0;
    for (const side of [-1, 1]) {
      const bx = 200 + side * 31;
      const by = 52 + oy;
      ctx.fillStyle = '#63382C'; ctx.strokeStyle = '#3B1E17'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx - side * 14, by + 10);
      ctx.quadraticCurveTo(bx + side * 12, by - 42, bx + side * 22, by - 34);
      ctx.quadraticCurveTo(bx + side * 24, by - 8, bx + side * 16, by + 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F7A8BC';
      ctx.beginPath();
      ctx.moveTo(bx - side * 7, by + 8);
      ctx.quadraticCurveTo(bx + side * 9, by - 25, bx + side * 15, by - 21);
      ctx.quadraticCurveTo(bx + side * 15, by - 4, bx + side * 9, by + 11);
      ctx.closePath(); ctx.fill();
    }
  } else if (acc === 'ribbon') {
    const bx = isKigurumi ? 248 : 238;
    const by = isKigurumi ? 74 : 66;
    const sway = Math.sin(t * 2.2) * 3.5;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(0.24);
    ctx.fillStyle = '#B83956';
    ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-16 + sway, 34); ctx.lineTo(-4 + sway, 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#EB5E7F';
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(18 + sway, 36); ctx.lineTo(6 + sway, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#EB5E7F'; ctx.strokeStyle = '#7A2036'; ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(s * 16, 0, 17, 10, s * -0.22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFA3B8';
      ctx.beginPath(); ctx.ellipse(s * 14, -3, 8, 3.2, s * -0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#EB5E7F';
    }
    ctx.fillStyle = '#B83956';
    ctx.beginPath(); ctx.roundRect(-7, -7, 14, 14, 5); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ---------- Main Exported Renderer ----------

export function drawHinaHD(ctx, opts) {
  const {
    anchorX,
    feetY,
    height,
    outfit = 'blue_shirt_jeans',
    expression = 'soft_smile',
    hairAccessory = 'none',
    isBlinking = false,
    blushing = false,
    timeSec = 0,
    bounceY = 0,
    hdOverrideImg = null,
  } = opts;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const breathe = Math.sin(timeSec * 2.1);
  const scaleBase = height / ANCHOR_Y;
  const scaleX = scaleBase * (1 - breathe * 0.004);
  const scaleY = scaleBase * (1 + breathe * 0.007);
  const swayX = expression === 'shy' ? Math.sin(timeSec * 1.9) * 2.5 : 0;

  ctx.fillStyle = 'rgba(10, 12, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(anchorX, feetY - 2, 74 * scaleBase, 14 * scaleBase, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hdOverrideImg && hdOverrideImg.complete && hdOverrideImg.naturalWidth > 0) {
    const drawW = (hdOverrideImg.naturalWidth * height) / hdOverrideImg.naturalHeight;
    ctx.drawImage(hdOverrideImg, anchorX - drawW / 2 + swayX, feetY - height + bounceY, drawW, height);
    ctx.restore();
    return;
  }

  ctx.translate(anchorX + swayX, feetY + bounceY);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-ANCHOR_X, -ANCHOR_Y);

  const isKigurumi = outfit === 'kigurumi';

  drawBackHair(ctx, timeSec, isKigurumi);
  drawSkinBody(ctx);
  drawOutfit(ctx, outfit);
  if (isKigurumi) drawKigurumiHood(ctx);
  drawHeadAndFace(ctx, expression, isBlinking, blushing, timeSec);
  drawFrontHairAndLocks(ctx, timeSec, isKigurumi);
  drawAccessoryHD(ctx, hairAccessory, isKigurumi, timeSec);

  ctx.restore();
}
