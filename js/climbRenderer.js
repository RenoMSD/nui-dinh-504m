import { VIEW_W, VIEW_H, GROUND_Y, SUMMIT_Y, yToMeters } from './mountainData.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(hexA, hexB, t) {
  const pa = parseInt(hexA.slice(1), 16);
  const pb = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const b = Math.round(lerp(pa & 255, pb & 255, t));
  const h = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

// Helper: draw crisp pixel rectangle snapped to integer grid
function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelHeart(ctx, cx, cy, color) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(x - 3, y - 2, 2, 2);
  ctx.fillRect(x + 1, y - 2, 2, 2);
  ctx.fillRect(x - 4, y - 1, 8, 2);
  ctx.fillRect(x - 3, y + 1, 6, 1);
  ctx.fillRect(x - 2, y + 2, 4, 1);
  ctx.fillRect(x - 1, y + 3, 2, 1);
}

export class PixelClimbRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    // Pre-generate fireflies & leaves for Outro Suối Đá
    this.fireflies = Array.from({ length: 22 }, () => ({
      x: 30 + Math.random() * (VIEW_W - 60),
      y: 40 + Math.random() * 170,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.4,
    }));
    this.streamLeaves = Array.from({ length: 8 }, (_, i) => ({
      x: (i / 8) * VIEW_W,
      y: 196 + (i % 4) * 14,
      speed: 14 + (i % 3) * 5,
      color: i % 2 === 0 ? '#E9C46A' : '#E76F51',
    }));
  }

  render(engine) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (engine.status === 'outro') {
      this.renderOutroSuoiDa(ctx, engine, false);
      return;
    }

    const alt = yToMeters(engine.camY + VIEW_H * 0.5);
    this._drawParallaxBackground(ctx, engine, alt);

    ctx.save();
    ctx.translate(-Math.round(engine.camX), -Math.round(engine.camY));

    // 1. Mid-mountain Rest Hut backdrop (at z2_hut)
    const hutPlat = engine.platforms.find((p) => p.isHut);
    if (hutPlat) this._drawRestHut(ctx, hutPlat.x + 85, hutPlat.y);

    // 2. Wooden signs
    for (const s of engine.signs) {
      this._drawWoodenSign(ctx, s.x, s.y);
    }

    // 3. Platforms & Ledges
    for (const pl of engine.platforms) {
      this._drawPlatform(ctx, pl, engine.simTime);
    }

    // 4. Seesaws
    for (const s of engine.seesaws) {
      this._drawSeesaw(ctx, s);
    }

    // 5. Counterweight Vine Pulleys
    for (const pu of engine.pulleys) {
      this._drawPulley(ctx, pu);
    }

    // 6. Pushable Boulders
    for (const b of engine.boulders) {
      if (!b.pushed) this._drawBoulder(ctx, b);
    }

    // 7. Checkpoints & Summit 504M Milestone
    for (const cp of engine.checkpoints) {
      this._drawCheckpoint(ctx, cp, engine.simTime);
    }
    this._drawSummitMilestone(ctx, engine.summitFlag, engine.simTime);

    // 8. Trail Collectibles
    for (const col of engine.collectibles) {
      if (!col.collected) this._drawCollectible(ctx, col, engine.simTime);
    }

    // 9. Rolling Pebbles & Warning
    for (const sp of engine.pebbleSpawners) {
      if (sp.timer < 1.1) {
        this._drawPixelBadge(ctx, sp.x, sp.y - 18, '!', '#E63946', '#FFF');
      }
    }
    for (const pb of engine.pebbles) {
      px(ctx, pb.x - 4, pb.y - 4, 8, 8, '#6C6569');
      px(ctx, pb.x - 3, pb.y - 3, 4, 4, '#9E969B');
      px(ctx, pb.x - 2, pb.y + 1, 5, 2, '#4A4448');
    }

    // 10. Active Rope Pull line
    if (engine.ropeAnim) {
      const fromP = engine.players[engine.ropeAnim.fromId];
      const toP = engine.players[engine.ropeAnim.toId];
      this._drawPixelRope(ctx, fromP.x + 6, fromP.y + 10, toP.x + 6, toP.y + 8);
    }

    // 11. Players (16x24px Pixel Hikers)
    const introSpeakerId =
      engine.status === 'intro' ? (engine.introStep % 2 === 0 ? 0 : 1) : -1;
    for (const p of engine.players) {
      this._drawPixelHiker(ctx, p, engine.simTime, p.id === introSpeakerId);
    }

    // 12. Particles
    for (const pt of engine.particles) {
      px(ctx, pt.x, pt.y, pt.size, pt.size, pt.color);
    }

    // 13. Floating pixel texts
    for (const ft of engine.floatingTexts) {
      this._drawPixelText(ctx, ft.x, ft.y, ft.text, ft.color, true);
    }

    ctx.restore();

    // 14. Mountain Wind Gust Overlay (Screen space)
    if (engine.windPhase === 'warn' || engine.windPhase === 'gust') {
      this._drawWindOverlay(ctx, engine);
    }
  }

  _drawParallaxBackground(ctx, engine, alt) {
    // Smooth Sky Transition: Dawn (0m) -> Forest Morning (160m) -> Honey Afternoon (320m) -> Vũng Tàu Golden Sunset (504m)
    let topCol, botCol;
    if (alt < 180) {
      const t = alt / 180;
      topCol = lerpColor('#6DA8D6', '#4FA3D1', t);
      botCol = lerpColor('#FDE2C8', '#C6E9F7', t);
    } else if (alt < 360) {
      const t = (alt - 180) / 180;
      topCol = lerpColor('#4FA3D1', '#5D73B8', t);
      botCol = lerpColor('#C6E9F7', '#F9C784', t);
    } else {
      const t = Math.min(1, (alt - 360) / 144);
      topCol = lerpColor('#5D73B8', '#523B78', t);
      botCol = lerpColor('#F9C784', '#FF8E72', t);
    }

    // Banded 16-bit pixel sky gradient (8 horizontal color bands!)
    const bands = 10;
    const bandH = Math.ceil(VIEW_H / bands);
    for (let i = 0; i < bands; i++) {
      px(ctx, 0, i * bandH, VIEW_W, bandH, lerpColor(topCol, botCol, i / (bands - 1)));
    }

    // Sun pixel disc (rises / turns golden-red near summit)
    const sunX = 375 - engine.camX * 0.05;
    const sunY = alt > 360 ? 78 : 54;
    const sunCol = alt > 360 ? '#FFD166' : '#FFF4C2';
    px(ctx, sunX - 14, sunY - 14, 28, 28, alt > 360 ? 'rgba(255,142,114,0.35)' : 'rgba(255,244,194,0.3)');
    px(ctx, sunX - 10, sunY - 10, 20, 20, sunCol);
    px(ctx, sunX - 7, sunY - 7, 14, 14, '#FFFDF2');

    // Drifting pixel clouds
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 98 + engine.simTime * (4 + (i % 3) * 2) - engine.camX * 0.08) % (VIEW_W + 60)) - 30;
      const cy = 28 + (i % 3) * 30;
      const cloudCol = alt > 370 ? '#FFD3B6' : '#FFFFFF';
      px(ctx, cx, cy, 26, 6, cloudCol);
      px(ctx, cx + 5, cy - 4, 16, 4, cloudCol);
      px(ctx, cx + 2, cy + 5, 22, 2, alt > 370 ? '#E8998D' : '#D9E8F5');
    }

    // Distant Vũng Tàu Ocean & Tiny Lighthouse visible as you climb high (alt > 220m)!
    if (alt > 200) {
      const horizonY = Math.round(168 + Math.max(0, (360 - alt) * 0.35));
      px(ctx, 0, horizonY, VIEW_W, VIEW_H - horizonY, alt > 360 ? '#4B5D8C' : '#4C8EB5');
      // Shimmering pixel sun reflection on Vũng Tàu sea!
      for (let i = 0; i < 9; i++) {
        const wy = horizonY + 4 + i * 5;
        const ww = Math.max(4, 28 - i * 2);
        const shift = Math.sin(engine.simTime * 3 + i) * 3;
        px(ctx, sunX - ww * 0.5 + shift, wy, ww, 2, alt > 360 ? '#FFD166' : '#E0F7FA');
      }
      // Distant Vũng Tàu peninsula + tiny blinking lighthouse
      const penX = 330 - engine.camX * 0.06;
      px(ctx, penX, horizonY - 8, 95, 10, '#3D486B');
      px(ctx, penX + 18, horizonY - 14, 48, 8, '#3D486B');
      // Tiny Lighthouse
      px(ctx, penX + 42, horizonY - 22, 4, 8, '#FFF');
      if (Math.sin(engine.simTime * 4) > 0.2) {
        px(ctx, penX + 43, horizonY - 23, 2, 2, '#FFD166');
      }
    }

    // Far Núi Dinh Mountain Ridge Silhouette
    const ridgeBase = 185 - Math.min(40, alt * 0.05);
    const ridgeCol = alt > 360 ? '#5C4B73' : '#5E8C7D';
    for (let x = 0; x < VIEW_W; x += 4) {
      const wx = x + engine.camX * 0.14;
      const h = Math.round(Math.sin(wx * 0.015) * 24 + Math.cos(wx * 0.032) * 12);
      px(ctx, x, ridgeBase + h, 4, VIEW_H - (ridgeBase + h), ridgeCol);
    }

    // Bamboo Forest Parallax in Khu 2 (165m..310m) — soft misty background depth
    if (alt >= 165 && alt <= 315) {
      const bCol = 'rgba(58, 125, 92, 0.55)';
      const bLight = 'rgba(116, 198, 157, 0.55)';
      for (let i = 0; i < 12; i++) {
        const bx = ((i * 48 - engine.camX * 0.25) % (VIEW_W + 48) + VIEW_W + 48) % (VIEW_W + 48) - 24;
        px(ctx, bx, 0, 5, VIEW_H, bCol);
        px(ctx, bx + 1, 0, 1, VIEW_H, bLight);
        for (let ny = 14; ny < VIEW_H; ny += 30) {
          px(ctx, bx - 1, ny, 7, 2, 'rgba(45, 90, 68, 0.6)');
        }
      }
    }

    // Forest Pine/Canopy silhouettes at lower mountain (0m..180m)
    if (alt < 190) {
      const treeY = 205;
      for (let i = 0; i < 14; i++) {
        const tx = ((i * 44 - engine.camX * 0.26) % (VIEW_W + 50) + VIEW_W + 50) % (VIEW_W + 50) - 25;
        px(ctx, tx + 6, treeY, 5, 65, '#4A3628');
        px(ctx, tx - 4, treeY - 14, 24, 16, '#2D6A4F');
        px(ctx, tx, treeY - 24, 16, 12, '#40916C');
      }
    }
  }

  _drawPlatform(ctx, pl, t) {
    if (pl.crumbleState === 'gone') {
      // Faint dotted outline showing where ledge will respawn
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
      ctx.setLineDash([]);
      return;
    }

    const shakeX = pl.crumbleState === 'shaking' ? Math.round(Math.sin(t * 45) * 1.6) : 0;
    const x = pl.x + shakeX;
    const y = pl.y + (pl.springBounce > 0 ? Math.round(pl.springBounce * 3) : 0);

    if (pl.type === 'ground' || pl.type === 'summit') {
      // Earthy stone body + crisp pixel grass cap
      px(ctx, x, y + 4, pl.w, pl.h - 4, '#6E4F3A');
      px(ctx, x + 2, y + 8, pl.w - 4, pl.h - 10, '#5A3E2C');
      // Grass strip
      const grassCol = pl.type === 'summit' ? '#74C69D' : '#52B788';
      const grassTop = pl.type === 'summit' ? '#95D5B2' : '#74C69D';
      px(ctx, x, y, pl.w, 6, grassCol);
      px(ctx, x, y, pl.w, 2, grassTop);
      // Little grass tufts & stone speckles
      for (let gx = x + 6; gx < x + pl.w - 8; gx += 14) {
        px(ctx, gx, y + 6, 4, 2, grassCol);
        px(ctx, gx + 4, y + 12, 4, 3, '#83614A');
      }
    } else if (pl.type === 'rock' || pl.type === 'moss') {
      px(ctx, x, y, pl.w, pl.h, '#787276');
      px(ctx, x + 2, y + 2, pl.w - 4, pl.h - 4, '#928B90');
      px(ctx, x, y + pl.h - 3, pl.w, 3, '#534E52');
      if (pl.type === 'moss') {
        px(ctx, x, y, pl.w, 4, '#52B788');
        px(ctx, x + 3, y, pl.w - 6, 2, '#95D5B2');
      } else {
        px(ctx, x + 2, y, pl.w - 4, 2, '#B5AEB3');
      }
    } else if (pl.type === 'climb') {
      // Tall climbable cliff block with clear pixel grip ledges on left & right walls!
      px(ctx, x, y, pl.w, pl.h, '#696266');
      px(ctx, x + 3, y + 3, pl.w - 6, pl.h - 6, '#827B80');
      px(ctx, x, y, pl.w, 5, '#52B788');
      // Bright climbable handhold notches along both vertical sides
      for (let gy = y + 10; gy < y + pl.h - 6; gy += 12) {
        px(ctx, x - 2, gy, 4, 4, '#FFD166');
        px(ctx, x + pl.w - 2, gy, 4, 4, '#FFD166');
      }
    } else if (pl.type === 'crumble') {
      px(ctx, x, y, pl.w, pl.h, '#A68064');
      px(ctx, x + 2, y + 2, pl.w - 4, pl.h - 4, '#C49A76');
      // Pixel cracks
      px(ctx, x + pl.w * 0.3, y + 2, 2, pl.h - 4, '#5E422E');
      px(ctx, x + pl.w * 0.65, y + 4, 2, pl.h - 6, '#5E422E');
    } else if (pl.type === 'spring') {
      // Bouncy leafy forest branch!
      px(ctx, x, y + 5, pl.w, 6, '#6E473B');
      px(ctx, x + 4, y, pl.w - 8, 6, '#52B788');
      px(ctx, x + 8, y - 2, pl.w - 16, 4, '#95D5B2');
      // Tiny upward bounce chevron
      px(ctx, x + pl.w * 0.5 - 2, y + 1, 4, 2, '#FFD166');
    }
  }

  _drawSeesaw(ctx, s) {
    // Stone fulcrum triangle
    px(ctx, s.cx - 8, s.cy + 4, 16, 14, '#6E666A');
    px(ctx, s.cx - 5, s.cy, 10, 6, '#8E868A');

    // Rotated wooden log plank
    ctx.save();
    ctx.translate(Math.round(s.cx), Math.round(s.cy));
    ctx.rotate(s.angle);
    px(ctx, -s.halfLen, -4, s.halfLen * 2, 8, '#8D5B39');
    px(ctx, -s.halfLen + 2, -3, s.halfLen * 2 - 4, 3, '#C68B59');
    ctx.restore();
  }

  _drawPulley(ctx, pu) {
    const topY = pu.baseY - pu.range - 26;
    const yA = pu.baseY + pu.offset;
    const yB = pu.baseY - pu.offset;

    // Wooden overhead beam & pulley wheels
    px(ctx, pu.ax - 8, topY - 4, pu.bx - pu.ax + 16, 5, '#6E473B');
    px(ctx, pu.ax - 4, topY, 8, 8, '#D99B52');
    px(ctx, pu.bx - 4, topY, 8, 8, '#D99B52');

    // Vine ropes
    px(ctx, pu.ax - 1, topY + 4, 2, yA - topY - 4, '#52B788');
    px(ctx, pu.bx - 1, topY + 4, 2, yB - topY - 4, '#52B788');

    // Hanging wooden platforms
    for (const [cx, py] of [[pu.ax, yA], [pu.bx, yB]]) {
      px(ctx, cx - pu.platW * 0.5, py, pu.platW, pu.platH, '#8D5B39');
      px(ctx, cx - pu.platW * 0.5 + 2, py + 2, pu.platW - 4, 4, '#DFB086');
    }
  }

  _drawBoulder(ctx, b) {
    px(ctx, b.x, b.y + 4, b.w, b.h - 4, '#5E585C');
    px(ctx, b.x + 3, b.y, b.w - 6, b.h - 2, '#7E777C');
    px(ctx, b.x + 6, b.y + 2, b.w - 14, 5, '#A69FA5');
    this._drawPixelText(ctx, b.x + b.w * 0.5, b.y - 8, 'Giữ E đẩy', '#FFD166', true);
  }

  _drawRestHut(ctx, x, y) {
    // Cozy Núi Dinh wooden rest hut at 260m
    px(ctx, x, y - 34, 4, 34, '#6E473B');
    px(ctx, x + 76, y - 34, 4, 34, '#6E473B');
    // Roof
    px(ctx, x - 8, y - 42, 96, 10, '#A44A3F');
    px(ctx, x - 2, y - 48, 84, 6, '#C85A4A');
    // Bench
    px(ctx, x + 18, y - 9, 44, 4, '#C68B59');
    px(ctx, x + 22, y - 5, 4, 5, '#6E473B');
    px(ctx, x + 54, y - 5, 4, 5, '#6E473B');
    // Tiny teapot on bench
    px(ctx, x + 36, y - 14, 7, 5, '#72EFDD');
  }

  _drawWoodenSign(ctx, x, y) {
    px(ctx, x - 2, y - 22, 4, 22, '#6E473B');
    px(ctx, x - 14, y - 28, 28, 12, '#B07D56');
    px(ctx, x - 12, y - 26, 24, 8, '#DFB086');
    px(ctx, x - 9, y - 24, 18, 2, '#6E473B');
    px(ctx, x - 7, y - 20, 14, 2, '#6E473B');
  }

  _drawCheckpoint(ctx, cp, t) {
    px(ctx, cp.x - 1, cp.y - 24, 2, 24, '#EAE2D6');
    const wave = Math.round(Math.sin(t * 6) * 1.5);
    const col = cp.reached ? '#FFD166' : '#B5AEB3';
    px(ctx, cp.x + 1, cp.y - 24 + wave, 11, 7, col);
    if (cp.reached) {
      px(ctx, cp.x + 3, cp.y - 22 + wave, 4, 3, '#FF758F');
    }
  }

  _drawSummitMilestone(ctx, sf, t) {
    const x = sf.x;
    const y = sf.y;
    // Stone 504M summit marker block
    px(ctx, x - 16, y - 22, 32, 22, '#DDD6CE');
    px(ctx, x - 14, y - 20, 28, 18, '#F5EFE6');
    px(ctx, x - 16, y - 4, 32, 4, '#9E968E');
    this._drawPixelText(ctx, x, y - 10, '504M', '#5C3A28', false);

    // Flagpole & Flag once planted!
    px(ctx, x + 22, y - 42, 2, 42, '#EAE2D6');
    if (sf.planted) {
      const wave = Math.round(Math.sin(t * 8) * 1.5);
      px(ctx, x + 24, y - 42 + wave, 18, 11, '#FF5C8A');
      drawPixelHeart(ctx, x + 33, y - 37 + wave, '#FFF');
    }
  }

  _drawCollectible(ctx, col, t) {
    const bob = Math.round(Math.sin(t * 4.5 + col.x) * 2.5);
    const x = col.x;
    const y = col.y + bob;

    if (col.id === 'water') {
      px(ctx, x - 3, y - 5, 6, 10, '#4CC9F0');
      px(ctx, x - 2, y - 7, 4, 2, '#FFF');
      px(ctx, x - 2, y - 2, 2, 5, '#ADE8F4');
    } else if (col.id === 'flower') {
      px(ctx, x - 1, y, 2, 6, '#52B788');
      px(ctx, x - 4, y - 4, 8, 5, '#FF758F');
      px(ctx, x - 2, y - 3, 4, 3, '#FFD166');
    } else if (col.id === 'camera') {
      px(ctx, x - 6, y - 4, 12, 8, '#FFF5EE');
      px(ctx, x - 2, y - 6, 4, 2, '#E76F51');
      px(ctx, x - 2, y - 2, 4, 4, '#3D405B');
      px(ctx, x + 3, y - 3, 2, 2, '#FF5C8A');
    }
  }

  _drawPixelRope(ctx, x1, y1, x2, y2) {
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const rx = lerp(x1, x2, f);
      const ry = lerp(y1, y2, f) + Math.sin(f * Math.PI) * 5;
      px(ctx, rx - 1, ry - 1, 2, 2, i % 2 === 0 ? '#E9C46A' : '#C68B59');
    }
  }

  _drawPixelHiker(ctx, p, t, activeSpeaker = false) {
    const hop = activeSpeaker ? Math.round(Math.abs(Math.sin(t * 7)) * -3) : 0;
    const x = Math.round(p.x);
    const y = Math.round(p.y) + hop;
    const pal = p.palette;
    const crouchOff = p.crouching ? 4 : 0;

    // Soft pixel ground shadow
    if (p.grounded || hop < 0) {
      px(ctx, x, p.y + 19, 12, 2, 'rgba(20,14,22,0.38)');
    }

    // Cheer glow halo
    if (p.cheerTimer > 0) {
      px(ctx, x - 3, y - 4 + crouchOff, 18, 25 - crouchOff, 'rgba(114,239,221,0.28)');
    }

    // Crisp 1px dark silhouette outline (Celeste/Stardew readability!)
    px(ctx, x + 1, y - 4 + crouchOff, 10, 24 - crouchOff, '#1E1820');
    px(ctx, x - 1, y - 1 + crouchOff, 14, 4, '#1E1820');

    // Hiking Backpack behind torso
    const packX = p.facing > 0 ? x - 4 : x + 11;
    px(ctx, packX - 1, y + 6 + crouchOff, 7, 10, '#1E1820');
    px(ctx, packX, y + 7 + crouchOff, 5, 8, pal.pack);
    px(ctx, packX + 1, y + 8 + crouchOff, 3, 3, '#FFE8D6');

    // Legs (animated walk!)
    const swing = p.grounded && Math.abs(p.vx) > 10 ? Math.round(Math.sin(p.walkPhase) * 2) : 0;
    if (!p.crouching) {
      px(ctx, x + 2, y + 15 + swing, 3, 5, '#4A3B38');
      px(ctx, x + 7, y + 15 - swing, 3, 5, '#4A3B38');
      px(ctx, x + 2, y + 18 + swing, 3, 2, '#2B2226');
      px(ctx, x + 7, y + 18 - swing, 3, 2, '#2B2226');
    } else {
      px(ctx, x + 2, y + 16, 8, 4, '#4A3B38');
    }

    // Shirt / Torso
    px(ctx, x + 2, y + 8 + crouchOff, 8, 8 - crouchOff * 0.5, pal.shirt);
    px(ctx, x + 2, y + 13 + crouchOff * 0.5, 8, 2, pal.dark);

    // Pixel Head (warm peach skin)
    px(ctx, x + 2, y + 1 + crouchOff, 8, 7, '#FFDCC2');
    // Rosy cheeks
    px(ctx, x + 2, y + 5 + crouchOff, 2, 1, '#FF85A1');
    px(ctx, x + 8, y + 5 + crouchOff, 2, 1, '#FF85A1');
    // Eyes facing direction
    const eyeShift = p.facing > 0 ? 1 : 0;
    px(ctx, x + 3 + eyeShift, y + 3 + crouchOff, 2, 2, '#2B2226');
    px(ctx, x + 7 + eyeShift, y + 3 + crouchOff, 2, 2, '#2B2226');

    // Cute Trekking Sun Hat!
    px(ctx, x, y + crouchOff, 12, 2, pal.hat);
    px(ctx, x + 2, y - 3 + crouchOff, 8, 3, pal.hat);
    px(ctx, x + 2, y - 1 + crouchOff, 8, 1, pal.shirt);

    // Talking indicator dot during Intro
    if (activeSpeaker) {
      this._drawPixelBadge(ctx, x + 6, y - 12, '...', '#FFF8EC', '#2A2226');
    } else if (p.crouching) {
      const bob = Math.round(Math.sin(t * 9) * 1.5);
      this._drawPixelText(ctx, x + 6, y - 9 + bob, '▲ Bật!', '#FFD166', true);
    } else if (p.canPlantFlag) {
      this._drawPixelText(ctx, x + 6, y - 14, 'E: Cắm cờ 504M!', '#FFD166', true);
    } else if (p.canPullPartner) {
      this._drawPixelText(ctx, x + 6, y - 13, 'E: Kéo bạn!', '#72EFDD', true);
    } else {
      // Name label above hiker
      this._drawPixelText(ctx, x + 6, y - 9, p.name, '#FFFDF7', true);
    }

    // Mini Stamina Bar when climbing or recovering
    if (p.stamina < p.maxStamina - 0.05) {
      const ratio = Math.max(0, p.stamina / p.maxStamina);
      px(ctx, x - 6, y + 2, 3, 14, '#2A2229');
      const barH = Math.round(ratio * 12);
      px(ctx, x - 5, y + 3 + (12 - barH), 1, barH, ratio > 0.35 ? '#74C69D' : '#FF5C8A');
    }
  }

  _drawWindOverlay(ctx, engine) {
    const isGust = engine.windPhase === 'gust';
    const dir = engine.windDir;
    const count = isGust ? 14 : 6;
    for (let i = 0; i < count; i++) {
      const speed = isGust ? 260 : 95;
      const rawX = (i * 47 + engine.simTime * speed * dir) % (VIEW_W + 40);
      const wx = ((rawX % (VIEW_W + 40)) + VIEW_W + 40) % (VIEW_W + 40) - 20;
      const wy = 24 + ((i * 37) % (VIEW_H - 48));
      px(ctx, wx, wy, isGust ? 22 : 10, 1, isGust ? 'rgba(255,255,255,0.65)' : 'rgba(255,240,200,0.45)');
      if (i % 3 === 0) px(ctx, wx + 4, wy - 1, 3, 2, '#E9C46A');
    }

    const label = isGust
      ? `GIÓ MẠNH ${dir < 0 ? '←←' : '→→'} (Bấm H nắm tay!)`
      : `Sắp có gió núi ${dir < 0 ? '←' : '→'}...`;
    this._drawPixelBadge(ctx, VIEW_W * 0.5, 16, label, isGust ? '#E76F51' : '#523B78', '#FFF');
  }

  _drawPixelBadge(ctx, cx, cy, text, bg, fg) {
    ctx.font = 'bold 9px monospace';
    const w = Math.ceil(ctx.measureText(text).width) + 10;
    px(ctx, cx - w * 0.5, cy - 6, w, 12, bg);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, Math.round(cx), Math.round(cy));
  }

  _drawPixelText(ctx, cx, cy, text, color, shadow = true) {
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (shadow) {
      ctx.fillStyle = 'rgba(20, 14, 24, 0.85)';
      ctx.fillText(text, Math.round(cx) + 1, Math.round(cy) + 1);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(cx), Math.round(cy));
  }

  // =========================================================================
  // 16-BIT PIXEL ART OUTRO: NGHỈ NGƠI TẠI SUỐI ĐÁ (NÚI DINH) + 300-DAY REVEAL
  // =========================================================================
  renderOutroSuoiDa(ctx, engine, forExport = false) {
    const t = engine.simTime;
    const outroT = forExport ? 10 : engine.outroTime;

    // 1. Warm forest afternoon twilight sky
    const skyBands = ['#2B4C59', '#3D6B6E', '#6B9982', '#C5B88B', '#F4C08E'];
    const bh = Math.ceil(135 / skyBands.length);
    skyBands.forEach((col, i) => px(ctx, 0, i * bh, VIEW_W, bh, col));

    // Distant sunlit hillside through trees
    for (let x = 0; x < VIEW_W; x += 4) {
      const h = Math.round(Math.sin(x * 0.02) * 14 + Math.cos(x * 0.05) * 6);
      px(ctx, x, 112 + h, 4, 80, '#2D5A47');
    }

    // Slanted Golden Sunbeams (God Rays!) filtering through forest canopy
    ctx.save();
    ctx.fillStyle = 'rgba(255, 232, 163, 0.13)';
    for (const bx of [85, 195, 315]) {
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 36, 0);
      ctx.lineTo(bx - 22, 220);
      ctx.lineTo(bx - 56, 220);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Lush forest tree trunks & pixel foliage canopy framing left & right
    for (const tx of [22, 68, 405, 448]) {
      px(ctx, tx, 45, 14, 155, '#4A3327');
      px(ctx, tx + 2, 45, 4, 155, '#614435');
    }
    // Canopy leaves along top
    for (let i = 0; i < 24; i++) {
      const lx = i * 22 - 8;
      const ly = 6 + (i % 3) * 8;
      px(ctx, lx, 0, 32, ly + 18, i % 2 === 0 ? '#1F4D3B' : '#2D6A4F');
      px(ctx, lx + 4, ly + 10, 22, 10, '#40916C');
    }

    // 2. Background cascading rock tiers of Suối Đá
    px(ctx, 0, 152, VIEW_W, 118, '#3B5C63');
    // Left & right rocky banks
    px(ctx, 0, 144, 130, 50, '#5E585C');
    px(ctx, 8, 140, 110, 10, '#52B788'); // lush bank moss
    px(ctx, 355, 142, 125, 52, '#5E585C');
    px(ctx, 360, 138, 120, 10, '#52B788');

    // Mini cascading waterfall in the upper center of Suối Đá!
    px(ctx, 185, 134, 108, 46, '#48A9A6');
    for (let wi = 0; wi < 12; wi++) {
      const wx = 190 + wi * 9;
      const wy = 136 + ((Math.floor(t * 28) + wi * 7) % 34);
      px(ctx, wx, wy, 3, 8, '#C8F4F9');
    }
    // Waterfall foam pool
    for (let fi = 0; fi < 14; fi++) {
      const fx = 180 + fi * 8 + Math.round(Math.sin(t * 5 + fi) * 2);
      px(ctx, fx, 176, 6, 4, '#E8FCFF');
    }

    // 3. Foreground Sparkling Turquoise Stream Water
    px(ctx, 0, 180, VIEW_W, 90, '#2E8B99');
    px(ctx, 0, 198, VIEW_W, 72, '#247382');
    // Animated flowing pixel water shimmer lines
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 39 + Math.floor(t * (16 + (i % 3) * 6))) % (VIEW_W + 30)) - 15;
      const sy = 186 + (i % 7) * 11;
      px(ctx, sx, sy, 14 + (i % 3) * 6, 2, i % 2 === 0 ? '#72EFDD' : '#56CFE1');
    }

    // Smooth stream rocks emerging from water
    const boulders = [
      { x: 46,  y: 204, w: 54, h: 24 },
      { x: 374, y: 208, w: 62, h: 26 },
      { x: 112, y: 234, w: 34, h: 16 },
    ];
    for (const b of boulders) {
      px(ctx, b.x, b.y, b.w, b.h, '#6A6368');
      px(ctx, b.x + 4, b.y - 3, b.w - 8, 8, '#8E868C');
      px(ctx, b.x - 2, b.y + b.h - 2, b.w + 4, 3, '#A8F0F0'); // water foam ring
    }

    // 4. CENTER HERO BOULDER where our 2 Pixel Hikers sit & dangle their feet in Suối Đá!
    const rockX = 166;
    const rockY = 172;
    const rockW = 148;
    const rockH = 44;
    px(ctx, rockX - 4, rockY + 38, rockW + 8, 8, '#9BF6FF'); // water foam around big boulder
    px(ctx, rockX, rockY + 6, rockW, rockH - 6, '#5D565B');
    px(ctx, rockX + 6, rockY, rockW - 12, 26, '#847C82');
    px(ctx, rockX + 12, rockY + 2, rockW - 24, 8, '#A69FA6');
    // Soft moss patch on boulder corner
    px(ctx, rockX + 6, rockY + 4, 22, 6, '#52B788');

    // Backpacks & Hiking Boots resting neatly on the left side of the rock!
    const p1 = engine.players[0];
    const p2 = engine.players[1];
    px(ctx, rockX + 16, rockY - 10, 10, 12, p1.palette.pack);
    px(ctx, rockX + 18, rockY - 8, 6, 4, '#FFE8D6');
    px(ctx, rockX + 29, rockY - 9, 10, 11, p2.palette.pack);
    px(ctx, rockX + 31, rockY - 7, 6, 4, '#FFE8D6');
    // Two cute pairs of boots on the right side
    px(ctx, rockX + 112, rockY - 2, 6, 5, '#5C3A28');
    px(ctx, rockX + 120, rockY - 2, 6, 5, '#5C3A28');

    // 5. TWO PIXEL HIKERS SITTING SIDE BY SIDE, DANGLING FEET IN THE COOL STREAM!
    const kick1 = Math.round(Math.sin(t * 3.2) * 2);
    const kick2 = Math.round(Math.sin(t * 3.2 + 1.8) * 2);
    this._drawSittingHiker(ctx, 224, rockY - 4, p1.palette, kick1, false);
    this._drawSittingHiker(ctx, 242, rockY - 4, p2.palette, kick2, true); // Gently leaning towards P1!

    // Expanding pixel water ripples around their dangling feet!
    const rip1 = (t * 14) % 16;
    const rip2 = ((t * 14) + 8) % 16;
    ctx.strokeStyle = 'rgba(232, 252, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(226 - rip1 * 0.6), Math.round(rockY + 21), Math.round(10 + rip1 * 1.2), 3);
    ctx.strokeRect(Math.round(244 - rip2 * 0.6), Math.round(rockY + 21), Math.round(10 + rip2 * 1.2), 3);

    // Drifting leaves on the stream
    for (const lf of this.streamLeaves) {
      const lx = (lf.x + t * lf.speed) % (VIEW_W + 12) - 6;
      px(ctx, lx, lf.y + Math.sin(t * 2 + lf.x) * 2, 4, 2, lf.color);
    }

    // 6. Magical Golden Fireflies floating over Suối Đá!
    for (const f of this.fireflies) {
      const fx = f.x + Math.sin(t * f.speed + f.phase) * 14;
      const fy = f.y + Math.cos(t * f.speed * 0.8 + f.phase) * 8;
      const glow = 0.4 + 0.6 * Math.sin(t * 3.5 + f.phase);
      if (glow > 0.35) {
        px(ctx, fx - 1, fy - 1, 4, 4, `rgba(255, 224, 102, ${glow * 0.38})`);
        px(ctx, fx, fy, 2, 2, '#FFF3B0');
      }
    }

    // 7. THE BIG 300-DAY SURPRISE REVEAL (fades in gently after 2.6 seconds!)
    if (outroT > 2.4) {
      const alpha = Math.min(1, (outroT - 2.4) / 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;

      // Little pixel heart floating gently between the two sitting hikers!
      const hBob = Math.round(Math.sin(t * 3.5) * 2);
      drawPixelHeart(ctx, 238, rockY - 28 + hBob, '#FF6B9D');

      // Warm translucent pixel banner at top for the surprise reveal title!
      px(ctx, 32, 16, VIEW_W - 64, 42, 'rgba(26, 22, 34, 0.78)');
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2;
      ctx.strokeRect(33, 17, VIEW_W - 66, 40);

      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFD166';
      ctx.fillText('Ngày thứ 300 bên nhau · Hành trình lên đỉnh Núi Dinh (504m)', VIEW_W * 0.5, 31);

      ctx.font = 'bold 9.5px monospace';
      ctx.fillStyle = '#FFD6E7';
      ctx.fillText(
        `${p1.name} ♥ ${p2.name}  —  Nghỉ ngơi tại Suối Đá`,
        VIEW_W * 0.5,
        47
      );

      ctx.restore();
    }
  }

  _drawSittingHiker(ctx, x, y, pal, footKick, leanLeft) {
    // Dangling legs dipping into the stream!
    px(ctx, x + 2, y + 12, 3, 10 + footKick, '#FFDCC2');
    px(ctx, x + 7, y + 12, 3, 10 - footKick, '#FFDCC2');
    // Shorts
    px(ctx, x + 1, y + 9, 10, 4, '#4A3B38');
    // Shirt torso
    px(ctx, x + 2, y + 1, 8, 9, pal.shirt);
    px(ctx, x + 2, y + 7, 8, 2, pal.dark);
    // Head (P2 gently leans 2px left onto P1's shoulder!)
    const hx = leanLeft ? x - 1 : x + 1;
    px(ctx, hx + 1, y - 6, 8, 7, '#FFDCC2');
    // Happy relaxed closed eyes ("- -") & rosy blush
    px(ctx, hx + 2, y - 3, 2, 1, '#3D2B24');
    px(ctx, hx + 6, y - 3, 2, 1, '#3D2B24');
    px(ctx, hx + 1, y - 2, 2, 1, '#FF8FA3');
    px(ctx, hx + 7, y - 2, 2, 1, '#FF8FA3');
    // Hat
    px(ctx, hx - 1, y - 8, 12, 2, pal.hat);
    px(ctx, hx + 1, y - 10, 8, 2, pal.hat);
  }

  /**
   * Export a crisp 2x upscaled (960x540) PNG keepsake of the Suối Đá Outro Pixel Art!
   */
  exportSuoiDaPng(engine) {
    const off = document.createElement('canvas');
    off.width = VIEW_W;
    off.height = VIEW_H;
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = false;
    this.renderOutroSuoiDa(octx, engine, true);

    const out = document.createElement('canvas');
    out.width = VIEW_W * 2;
    out.height = VIEW_H * 2;
    const uctx = out.getContext('2d');
    uctx.imageSmoothingEnabled = false;
    uctx.drawImage(off, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }
}

/**
 * Live animated Pixel Art portrait for the Lobby Character Customizer cards!
 */
export function renderHikerPreview(canvas, palette, facing, t) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const W = canvas.width;
  const H = canvas.height;

  // Cozy miniature pixel mountain sky backdrop
  px(ctx, 0, 0, W, H, '#A8DADC');
  px(ctx, 0, Math.floor(H * 0.45), W, H, '#E9F5DB');
  px(ctx, 0, H - 9, W, 9, '#52B788');
  px(ctx, 0, H - 5, W, 5, '#6E4F3A');

  // Animated cute pixel hiker standing & gently bobbing
  const bob = Math.round(Math.sin(t * 4.2 + (facing > 0 ? 0 : 1.5)) * 1);
  const x = Math.floor(W * 0.5) - 6;
  const y = H - 27 + bob;

  // Shadow
  px(ctx, x, H - 8, 12, 2, 'rgba(30,20,25,0.32)');
  // Outline
  px(ctx, x + 1, y - 4, 10, 24, '#1E1820');
  px(ctx, x - 1, y - 1, 14, 4, '#1E1820');
  // Backpack
  const packX = facing > 0 ? x - 4 : x + 11;
  px(ctx, packX - 1, y + 6, 7, 10, '#1E1820');
  px(ctx, packX, y + 7, 5, 8, palette.pack);
  px(ctx, packX + 1, y + 8, 3, 3, '#FFE8D6');
  // Legs
  px(ctx, x + 2, y + 15, 3, 5, '#4A3B38');
  px(ctx, x + 7, y + 15, 3, 5, '#4A3B38');
  // Shirt
  px(ctx, x + 2, y + 8, 8, 8, palette.shirt);
  px(ctx, x + 2, y + 13, 8, 2, palette.dark);
  // Head
  px(ctx, x + 2, y + 1, 8, 7, '#FFDCC2');
  px(ctx, x + 2, y + 5, 2, 1, '#FF85A1');
  px(ctx, x + 8, y + 5, 2, 1, '#FF85A1');
  // Blinking cute eyes
  const blink = Math.sin(t * 1.9 + (facing > 0 ? 0 : 2)) > 0.96;
  const es = facing > 0 ? 1 : 0;
  if (blink) {
    px(ctx, x + 3 + es, y + 4, 2, 1, '#2B2226');
    px(ctx, x + 7 + es, y + 4, 2, 1, '#2B2226');
  } else {
    px(ctx, x + 3 + es, y + 3, 2, 2, '#2B2226');
    px(ctx, x + 7 + es, y + 3, 2, 2, '#2B2226');
  }
  // Hat
  px(ctx, x, y, 12, 2, palette.hat);
  px(ctx, x + 2, y - 3, 8, 3, palette.hat);
  px(ctx, x + 2, y - 1, 8, 1, palette.shirt);
}

/**
 * Animated 16-bit Pixel Art OPENING INTRO SCENE (Sunrise behind Núi Dinh 504m + 2 Hikers walking in!)
 */
export function renderOpeningIntroScene(canvas, t, p1Pal, p2Pal, p1Name, p2Name) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const W = canvas.width;  // 480
  const H = canvas.height; // 270

  // 1. Animated Sunrise Sky over Vũng Tàu & Núi Dinh
  const rise = Math.min(1, t / 3.2);
  const skyBands = ['#243B55', '#3B5E7A', '#6D8EA0', '#E29578', '#F8C497', '#FFE5B4'];
  const bh = Math.ceil(H / skyBands.length);
  skyBands.forEach((col, i) => px(ctx, 0, i * bh, W, bh, col));

  // Rising Golden Sun
  const sunX = 240;
  const sunY = Math.round(168 - rise * 78);
  px(ctx, sunX - 24, sunY - 24, 48, 48, 'rgba(255, 224, 130, 0.25)');
  px(ctx, sunX - 16, sunY - 16, 32, 32, '#FFD166');
  px(ctx, sunX - 11, sunY - 11, 22, 22, '#FFF7D6');

  // Drifting pixel morning clouds
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 92 + t * (6 + (i % 2) * 3)) % (W + 70)) - 35;
    const cy = 28 + (i % 3) * 24;
    px(ctx, cx, cy, 32, 7, '#FFF4E6');
    px(ctx, cx + 6, cy - 4, 20, 4, '#FFFFFF');
    px(ctx, cx + 2, cy + 6, 28, 2, '#E8B49A');
  }

  // Flying pixel birds
  for (let b = 0; b < 4; b++) {
    const bx = ((120 + b * 65 + t * 18) % (W + 40)) - 20;
    const by = 46 + (b % 2) * 18 + Math.round(Math.sin(t * 6 + b) * 2);
    const wing = Math.sin(t * 10 + b) > 0 ? -1 : 1;
    px(ctx, bx - 3, by + wing, 3, 1, '#2D3A4B');
    px(ctx, bx, by, 2, 1, '#2D3A4B');
    px(ctx, bx + 2, by + wing, 3, 1, '#2D3A4B');
  }

  // 2. Iconic Majestic Núi Dinh Peak Silhouette (504m!)
  for (let x = 0; x < W; x += 4) {
    const distCenter = Math.abs(x - 240);
    const peak = Math.max(0, 128 - distCenter * 0.62);
    const detail = Math.round(Math.sin(x * 0.04) * 6 + Math.cos(x * 0.09) * 3);
    const topY = Math.round(196 - peak + detail);
    px(ctx, x, topY, 4, H - topY, '#355E5A');
    // Sunlit right ridge highlight
    if (x > 236 && peak > 18) {
      px(ctx, x, topY, 4, 5, '#6BA38F');
    }
  }
  // Tiny Summit Milestone Flag gleaming on top of Núi Dinh peak!
  px(ctx, 240, 56, 2, 14, '#FFF8EC');
  px(ctx, 242, 56, 9, 6, '#FFD166');

  // Foreground Lush Forest Ridge & Trail Ground
  for (let i = 0; i < 16; i++) {
    const tx = i * 34 - 10;
    px(ctx, tx + 6, 176, 5, 42, '#3D2B24');
    px(ctx, tx - 4, 162, 24, 18, '#1F4D3B');
    px(ctx, tx, 152, 16, 12, '#2D6A4F');
  }

  // Earth & Grass Trail
  px(ctx, 0, 206, W, 64, '#6E4F3A');
  px(ctx, 0, 200, W, 8, '#52B788');
  px(ctx, 0, 200, W, 3, '#74C69D');

  // Wooden Trailhead Gate Sign: "NÚI DINH 504M"
  px(ctx, 316, 168, 4, 34, '#6E473B');
  px(ctx, 374, 168, 4, 34, '#6E473B');
  px(ctx, 308, 156, 78, 16, '#8D5B39');
  px(ctx, 311, 158, 72, 12, '#DFB086');
  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = '#3D2B24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NÚI DINH 504M', 347, 164);

  // 3. TWO PIXEL HIKERS WALKING IN FROM LEFT AND STOPPING TO LOOK UP AT THE PEAK!
  const walkProg = Math.min(1, t / 2.4);
  const eased = 1 - Math.pow(1 - walkProg, 2);
  const h1x = Math.round(-20 + eased * 188);
  const h2x = Math.round(-48 + eased * 188);
  const walking = walkProg < 0.99;

  const drawIntroHiker = (hx, pal, name, phaseOff) => {
    const hy = 180;
    const step = walking ? Math.round(Math.sin(t * 12 + phaseOff) * 2) : 0;
    const idleBob = walking ? 0 : Math.round(Math.sin(t * 3.5 + phaseOff) * 0.8);
    const y = hy + idleBob;

    px(ctx, hx, 199, 12, 2, 'rgba(20,14,22,0.35)');
    px(ctx, hx + 1, y - 4, 10, 24, '#1E1820');
    px(ctx, hx - 1, y - 1, 14, 4, '#1E1820');
    // Backpack
    px(ctx, hx - 5, y + 6, 7, 10, '#1E1820');
    px(ctx, hx - 4, y + 7, 5, 8, pal.pack);
    px(ctx, hx - 3, y + 8, 3, 3, '#FFE8D6');
    // Legs
    px(ctx, hx + 2, y + 15 + step, 3, 5, '#4A3B38');
    px(ctx, hx + 7, y + 15 - step, 3, 5, '#4A3B38');
    // Shirt
    px(ctx, hx + 2, y + 8, 8, 8, pal.shirt);
    px(ctx, hx + 2, y + 13, 8, 2, pal.dark);
    // Head
    px(ctx, hx + 2, y + 1, 8, 7, '#FFDCC2');
    px(ctx, hx + 2, y + 5, 2, 1, '#FF85A1');
    px(ctx, hx + 8, y + 5, 2, 1, '#FF85A1');
    px(ctx, hx + 4, y + 3, 2, 2, '#2B2226');
    px(ctx, hx + 8, y + 3, 2, 2, '#2B2226');
    // Hat
    px(ctx, hx, y, 12, 2, pal.hat);
    px(ctx, hx + 2, y - 3, 8, 3, pal.hat);
    px(ctx, hx + 2, y - 1, 8, 1, pal.shirt);

    // Name tag
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,14,24,0.85)';
    ctx.fillText(name, hx + 7, y - 8);
    ctx.fillStyle = '#FFFDF7';
    ctx.fillText(name, hx + 6, y - 9);
  };

  drawIntroHiker(h2x, p2Pal, p2Name, 1.5);
  drawIntroHiker(h1x, p1Pal, p1Name, 0);
}

