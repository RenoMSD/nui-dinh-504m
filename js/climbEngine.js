import {
  VIEW_W,
  VIEW_H,
  WORLD_W,
  GROUND_Y,
  SUMMIT_Y,
  yToMeters,
  HIKER_PALETTES,
  HUT_DIALOGUE,
  buildNuiDinhWorld,
} from './mountainData.js';

const GRAVITY = 560;
const MOVE_SPEED = 118;
const JUMP_VEL = -256;
const BOOST_JUMP_VEL = -328;
const SPRING_VEL = -348;
const CLIMB_SPEED = 72;
const MAX_STAMINA = 3.8;
const PW = 12;
const PH = 20;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class ClimbGameEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks; // { onSound, onBanner, onOutroStart }
    this.profiles = [
      { name: 'Anh', palette: HIKER_PALETTES[0] },
      { name: 'Em',  palette: HIKER_PALETTES[1] },
    ];

    this.resetWorld('idle');
  }

  setProfiles(p1, p2) {
    if (p1) this.profiles[0] = { ...this.profiles[0], ...p1 };
    if (p2) this.profiles[1] = { ...this.profiles[1], ...p2 };
    if (this.players?.[0]) {
      this.players[0].name = this.profiles[0].name;
      this.players[0].palette = this.profiles[0].palette;
    }
    if (this.players?.[1]) {
      this.players[1].name = this.profiles[1].name;
      this.players[1].palette = this.profiles[1].palette;
    }
  }

  resetWorld(initialStatus = 'intro') {
    const data = buildNuiDinhWorld();
    this.platforms = data.platforms.map((pl) => ({
      ...pl,
      crumbleState: 'solid', // 'solid' | 'shaking' | 'gone'
      crumbleTimer: 0,
      springBounce: 0,
    }));
    this.boulders = data.boulders;
    this.seesaws = data.seesaws;
    this.pulleys = data.pulleys;
    this.pebbleSpawners = data.pebbleSpawners;
    this.checkpoints = data.checkpoints;
    this.collectibles = data.collectibles;
    this.signs = data.signs;
    this.summitFlag = { ...data.summitFlag, planted: false };

    this.pebbles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.pendingEvents = [];

    this.players = [
      this._createPlayer(0, data.spawn1.x, data.spawn1.y, this.profiles[0]),
      this._createPlayer(1, data.spawn2.x, data.spawn2.y, this.profiles[1]),
    ];

    this.respawn = { x: data.spawn1.x, y: data.spawn1.y };
    this.status = initialStatus; // 'idle' | 'intro' | 'playing' | 'summit_celebrate' | 'outro'
    this.simTime = 0;
    this.climbElapsed = 0;
    this.summitTimer = 0;
    this.outroTime = 0;

    // Camera
    this.camX = 0;
    this.camY = GROUND_Y - VIEW_H + 38;
    this.introStep = 0;
    this.introPanY = SUMMIT_Y - 20;

    // Tutorial checklist (0m -> 40m)
    this.tut = {
      jump: false,
      climb: false,
      coop: false,
      push: false,
    };

    // Wind state in Khu 4 (above 400m)
    this.windPhase = 'calm'; // 'calm' | 'warn' | 'gust'
    this.windTimer = 4.5;
    this.windDir = -1; // blows left or right

    // Active rope pull visual
    this.ropeAnim = null; // { fromId, toId, t, startX, startY, targetX, targetY }

    // Stats for Outro Journey Log
    this.stats = {
      ropeRescues: 0,
      boostJumps: 0,
      cheers: 0,
      collectibles: 0,
    };

    // Banner / Dialogue toast
    this.bannerText = '';
    this.bannerTimer = 0;
    this.hutVisited = false;
  }

  _createPlayer(id, x, y, profile) {
    return {
      id,
      name: profile.name,
      palette: profile.palette,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      onMoss: false,
      coyote: 0,
      jumpBuf: 0,
      crouching: false,
      climbing: false,
      climbSide: 0, // -1 left wall, 1 right wall
      stamina: MAX_STAMINA,
      maxStamina: MAX_STAMINA,
      cheerTimer: 0,
      cheerCooldown: 0,
      beingPulled: false,
      walkPhase: 0,
      prevJump: false,
      prevInteract: false,
      prevCheer: false,
      canPullPartner: false,
      canPlantFlag: false,
    };
  }

  _emitSound(ev) {
    this.pendingEvents.push(ev);
    this.callbacks.onSound?.(ev);
  }

  _showBanner(text, dur = 3.8) {
    this.bannerText = text;
    this.bannerTimer = dur;
    this.callbacks.onBanner?.(text);
  }

  _spawnText(x, y, text, color = '#FFF8E7') {
    this.floatingTexts.push({ x, y, text, color, life: 1.25 });
  }

  _spawnParticles(x, y, kind, count = 5, color = '#FFF') {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 44;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'spark' ? 24 : 12),
        size: kind === 'leaf' ? 3 : 2,
        kind,
        color,
        life: 0.45 + Math.random() * 0.45,
      });
    }
  }

  startIntro() {
    this.resetWorld('intro');
    this.introStep = 0;
    // Start camera right at the foot of the mountain so BOTH pixel hikers are immediately visible!
    this.introPanY = GROUND_Y - VIEW_H + 38;
    this.camX = 0;
    this.camY = this.introPanY;
  }

  advanceIntro(totalSteps) {
    if (this.status !== 'intro') return;
    this.introStep++;
    this._emitSound('step');
    if (this.introStep >= totalSteps) {
      this.status = 'playing';
      this._showBanner('Khởi động 4 trạm nhỏ ở chân núi để làm quen thao tác!', 4.2);
    }
  }

  skipIntro() {
    if (this.status === 'intro') {
      this.status = 'playing';
      this._showBanner('Bắt đầu leo Núi Dinh · 0m → 504m!', 3.2);
    }
  }

  // Instant jump to Outro Suối Đá (handy for preview/testing or after summit)
  enterOutro() {
    this.status = 'outro';
    this.outroTime = 0;
    this.callbacks.onOutroStart?.();
  }

  getAltitude() {
    const avgY = (this.players[0].y + this.players[1].y) * 0.5;
    return yToMeters(avgY);
  }

  getHighestAltitude() {
    return yToMeters(Math.min(this.players[0].y, this.players[1].y));
  }

  _getAllSolidRects() {
    const list = [];
    for (const pl of this.platforms) {
      if (pl.crumbleState === 'gone') continue;
      list.push(pl);
    }
    // Dynamic seesaw approximations (3 segments along plank)
    for (const s of this.seesaws) {
      const segs = 5;
      const segW = (s.halfLen * 2) / segs;
      for (let i = 0; i < segs; i++) {
        const frac = (i + 0.5) / segs - 0.5;
        const sx = s.cx + frac * s.halfLen * 2 - segW * 0.5;
        const sy = s.cy + Math.sin(s.angle) * (frac * s.halfLen * 2);
        list.push({ id: `${s.id}_${i}`, x: sx, y: sy, w: segW + 2, h: 10, type: 'seesaw', seesawRef: s, frac });
      }
    }
    // Dynamic vine pulley platforms A & B
    for (const pu of this.pulleys) {
      list.push({
        id: `${pu.id}_A`,
        x: pu.ax - pu.platW * 0.5,
        y: pu.baseY + pu.offset,
        w: pu.platW,
        h: pu.platH,
        type: 'pulley',
        pulleyRef: pu,
        side: 'A',
      });
      list.push({
        id: `${pu.id}_B`,
        x: pu.bx - pu.platW * 0.5,
        y: pu.baseY - pu.offset,
        w: pu.platW,
        h: pu.platH,
        type: 'pulley',
        pulleyRef: pu,
        side: 'B',
      });
    }
    // Unpushed boulders act as solid blockers
    for (const b of this.boulders) {
      if (!b.pushed) {
        list.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, type: 'boulder' });
      }
    }
    return list;
  }

  update(dt, inputs) {
    const clampedDt = Math.min(dt, 0.04);
    this.simTime += clampedDt;
    this.pendingEvents = [];

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - clampedDt);
      if (this.bannerTimer === 0) this.bannerText = '';
    }

    this._updateParticles(clampedDt);

    if (this.status === 'intro') {
      // Keep camera centered warmly on the 2 hikers at the foot of Núi Dinh, with gentle breathing pan
      const targetY = GROUND_Y - VIEW_H + 38;
      this.introPanY += (targetY - this.introPanY) * Math.min(1, clampedDt * 4.0);
      this.camX = 0;
      this.camY = this.introPanY;
      // Cute idle face-each-other & hop animation for active speaker
      this.players[0].facing = 1;
      this.players[1].facing = -1;
      return;
    }

    if (this.status === 'outro') {
      this.outroTime += clampedDt;
      return;
    }

    if (this.status === 'summit_celebrate') {
      this.summitTimer += clampedDt;
      if (Math.random() < clampedDt * 8) {
        this._spawnParticles(
          this.summitFlag.x + (Math.random() - 0.5) * 90,
          this.summitFlag.y - 30,
          'spark',
          2,
          Math.random() > 0.5 ? '#FFD166' : '#FF8FA3'
        );
      }
      this._updateCamera(clampedDt);
      if (this.summitTimer >= 3.2) {
        this.enterOutro();
      }
      return;
    }

    if (this.status !== 'playing') return;

    this.climbElapsed += clampedDt;

    // 1. Update crumbling platforms & spring visuals
    for (const pl of this.platforms) {
      if (pl.springBounce > 0) pl.springBounce = Math.max(0, pl.springBounce - clampedDt * 5);
      if (pl.type === 'crumble') {
        if (pl.crumbleState === 'shaking') {
          pl.crumbleTimer -= clampedDt;
          if (Math.random() < clampedDt * 14) {
            this._spawnParticles(pl.x + Math.random() * pl.w, pl.y + pl.h, 'dust', 1, '#C4A484');
          }
          if (pl.crumbleTimer <= 0) {
            pl.crumbleState = 'gone';
            pl.crumbleTimer = 3.0;
            this._emitSound('crumble');
          }
        } else if (pl.crumbleState === 'gone') {
          pl.crumbleTimer -= clampedDt;
          if (pl.crumbleTimer <= 0) {
            pl.crumbleState = 'solid';
          }
        }
      }
    }

    // 2. Update Mountain Wind in Khu 4 (altitude >= 385m)
    const highAlt = this.getHighestAltitude();
    if (highAlt >= 385) {
      this.windTimer -= clampedDt;
      if (this.windPhase === 'calm' && this.windTimer <= 0) {
        this.windPhase = 'warn';
        this.windTimer = 1.4;
        this.windDir = Math.random() > 0.4 ? -1 : 1;
        this._emitSound('wind');
      } else if (this.windPhase === 'warn' && this.windTimer <= 0) {
        this.windPhase = 'gust';
        this.windTimer = 2.4;
      } else if (this.windPhase === 'gust' && this.windTimer <= 0) {
        this.windPhase = 'calm';
        this.windTimer = 4.8;
      }
    } else {
      this.windPhase = 'calm';
    }

    // 3. Update active rope pull animation
    if (this.ropeAnim) {
      this.ropeAnim.t += clampedDt / 0.62;
      const targetP = this.players[this.ropeAnim.toId];
      if (this.ropeAnim.t >= 1) {
        targetP.x = this.ropeAnim.targetX;
        targetP.y = this.ropeAnim.targetY;
        targetP.vx = 0;
        targetP.vy = -45;
        targetP.beingPulled = false;
        targetP.stamina = targetP.maxStamina;
        this.ropeAnim = null;
        this._emitSound('pickup');
      } else {
        const u = 1 - Math.pow(1 - this.ropeAnim.t, 3);
        targetP.x = this.ropeAnim.startX + (this.ropeAnim.targetX - this.ropeAnim.startX) * u;
        targetP.y = this.ropeAnim.startY + (this.ropeAnim.targetY - this.ropeAnim.startY) * u - Math.sin(this.ropeAnim.t * Math.PI) * 18;
        targetP.vx = 0;
        targetP.vy = 0;
      }
    }

    const solids = this._getAllSolidRects();

    // 4. Update Seesaw & Pulley weights
    for (const s of this.seesaws) {
      let torque = 0;
      for (const p of this.players) {
        if (p.grounded && Math.abs(p.y + PH - s.cy) < 26 && Math.abs(p.x + PW * 0.5 - s.cx) <= s.halfLen) {
          torque += (p.x + PW * 0.5 - s.cx) / s.halfLen;
        }
      }
      const targetAngle = clamp(torque * 0.24, -0.24, 0.24);
      s.angle += (targetAngle - s.angle) * Math.min(1, clampedDt * 5);
    }

    for (const pu of this.pulleys) {
      let weightDiff = 0; // positive => A heavier => offset increases (A down, B up)
      for (const p of this.players) {
        if (!p.grounded) continue;
        const pcx = p.x + PW * 0.5;
        const pyA = pu.baseY + pu.offset;
        const pyB = pu.baseY - pu.offset;
        if (Math.abs(pcx - pu.ax) < pu.platW * 0.6 && Math.abs(p.y + PH - pyA) < 10) {
          weightDiff += 1;
        } else if (Math.abs(pcx - pu.bx) < pu.platW * 0.6 && Math.abs(p.y + PH - pyB) < 10) {
          weightDiff -= 1;
        }
      }
      const prevOff = pu.offset;
      if (weightDiff !== 0) {
        pu.offset = clamp(pu.offset + weightDiff * 48 * clampedDt, -pu.range, pu.range);
      } else {
        pu.offset *= Math.max(0, 1 - clampedDt * 0.5);
      }
      const deltaOff = pu.offset - prevOff;
      // Carry standing players smoothly with the pulley!
      if (Math.abs(deltaOff) > 0.001) {
        for (const p of this.players) {
          if (!p.grounded) continue;
          const pcx = p.x + PW * 0.5;
          if (Math.abs(pcx - pu.ax) < pu.platW * 0.6 && Math.abs(p.y + PH - (pu.baseY + prevOff)) < 10) {
            p.y += deltaOff;
          } else if (Math.abs(pcx - pu.bx) < pu.platW * 0.6 && Math.abs(p.y + PH - (pu.baseY - prevOff)) < 10) {
            p.y -= deltaOff;
          }
        }
      }
    }

    // 5. Update Pushable Boulders (requires both players near & holding E; or 1 player holding E longer for solo testing)
    for (const b of this.boulders) {
      if (b.pushed) continue;
      let pushers = 0;
      for (let i = 0; i < 2; i++) {
        const p = this.players[i];
        const inp = inputs[i] || {};
        const dist = Math.hypot(p.x + PW * 0.5 - (b.x + b.w * 0.5), p.y + PH * 0.5 - (b.y + b.h * 0.5));
        if (dist < 42 && inp.interact) pushers++;
      }
      if (pushers > 0) {
        const speed = pushers >= 2 ? 0.95 : 0.42;
        b.progress += speed * clampedDt;
        b.x = 300 - b.progress * 68;
        if (Math.random() < clampedDt * 12) {
          this._spawnParticles(b.x + b.w * 0.5, b.y + b.h, 'dust', 1, '#C4A484');
        }
        if (b.progress >= 1) {
          b.pushed = true;
          this.tut.push = true;
          this._emitSound('crumble');
          this._spawnParticles(b.x + b.w * 0.5, b.y + b.h * 0.5, 'spark', 10, '#FFD166');
          this._showBanner('Hoàn thành khởi động! Đường vào Rừng Núi Dinh đã mở!', 3.6);
        }
      }
    }

    // 6. Update Rolling Pebbles (Khu 3)
    for (const sp of this.pebbleSpawners) {
      sp.timer -= clampedDt;
      if (sp.timer <= 0) {
        sp.timer = sp.interval;
        this.pebbles.push({ x: sp.x, y: sp.y, vx: sp.dir * 82, r: 5, minX: sp.minX });
      }
    }
    for (let i = this.pebbles.length - 1; i >= 0; i--) {
      const pb = this.pebbles[i];
      pb.x += pb.vx * clampedDt;
      // Follow slope gently
      pb.y += 14 * clampedDt;
      for (const pl of this.platforms) {
        if (pb.x >= pl.x && pb.x <= pl.x + pl.w && pb.y + pb.r >= pl.y && pb.y - pb.r <= pl.y + 8) {
          pb.y = pl.y - pb.r;
        }
      }
      // Gentle knockback if hitting a player
      for (const p of this.players) {
        if (p.beingPulled) continue;
        const d = Math.hypot(p.x + PW * 0.5 - pb.x, p.y + PH * 0.5 - pb.y);
        if (d < 12) {
          p.vx = pb.vx * 1.1;
          p.vy = -120;
          this._emitSound('bump');
          this._spawnText(p.x + 6, p.y - 6, 'Á!', '#FF758F');
          this.pebbles.splice(i, 1);
          break;
        }
      }
      if (pb && (pb.x < pb.minX || pb.y > GROUND_Y)) {
        this.pebbles.splice(i, 1);
      }
    }

    // 7. Update Both Players
    const pDist = Math.hypot(this.players[0].x - this.players[1].x, this.players[0].y - this.players[1].y);

    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      const other = this.players[1 - i];
      const inp = inputs[i] || { dx: 0, dy: 0, jump: false, climb: false, crouch: false, interact: false, cheer: false };

      if (p.cheerTimer > 0) p.cheerTimer = Math.max(0, p.cheerTimer - clampedDt);
      if (p.cheerCooldown > 0) p.cheerCooldown = Math.max(0, p.cheerCooldown - clampedDt);

      if (p.beingPulled) continue;

      // Cheer / Share Water / Anchor against Wind (H key when near partner)
      if (inp.cheer && !p.prevCheer && pDist < 54 && p.cheerCooldown <= 0) {
        this.players[0].stamina = this.players[0].maxStamina;
        this.players[1].stamina = this.players[1].maxStamina;
        this.players[0].cheerTimer = 5.0;
        this.players[1].cheerTimer = 5.0;
        this.players[0].cheerCooldown = 7.0;
        this.players[1].cheerCooldown = 7.0;
        this.stats.cheers++;
        this._emitSound('cheer');
        const mx = (p.x + other.x) * 0.5 + 6;
        const my = (p.y + other.y) * 0.5 - 6;
        this._spawnParticles(mx, my, 'spark', 10, '#72EFDD');
        this._spawnText(mx, my - 8, 'Cụng nước! Đầy sức!', '#72EFDD');
      }
      p.prevCheer = Boolean(inp.cheer);

      // Jump edge buffer
      if (inp.jump && !p.prevJump) {
        p.jumpBuf = 0.13;
      } else {
        p.jumpBuf = Math.max(0, p.jumpBuf - clampedDt);
      }
      p.prevJump = Boolean(inp.jump);

      // Check climbable wall contact
      let touchWallSide = 0;
      for (const pl of this.platforms) {
        if (pl.type !== 'climb') continue;
        const overlapY = p.y + PH > pl.y + 3 && p.y < pl.y + pl.h - 2;
        if (!overlapY) continue;
        if (Math.abs(p.x + PW - pl.x) <= 3.5) touchWallSide = 1; // wall on right
        else if (Math.abs(p.x - (pl.x + pl.w)) <= 3.5) touchWallSide = -1; // wall on left
      }

      // Allow climbing with Shift OR pressing Up while pushing against a climbable cliff!
      const wantsClimb = inp.climb || (inp.dy < 0 && inp.dx * touchWallSide > 0);
      if (wantsClimb && touchWallSide !== 0 && p.stamina > 0.05) {
        p.climbing = true;
        p.climbSide = touchWallSide;
        p.crouching = false;
        p.vx = 0;
        p.vy = (inp.dy || 0) * CLIMB_SPEED;
        // Also allow pressing up or jump while climbing
        if (inp.dy < 0) p.stamina = Math.max(0, p.stamina - clampedDt * 0.95);
        else p.stamina = Math.max(0, p.stamina - clampedDt * 0.35);

        this.tut.climb = true;
        if (p.jumpBuf > 0) {
          // Wall hop!
          p.climbing = false;
          p.vy = JUMP_VEL * 0.92;
          p.vx = -touchWallSide * 92;
          p.jumpBuf = 0;
          this._emitSound('jump');
        }
      } else {
        // Mantle smoothly over top of climbable ledge if just released at top!
        if (p.climbing && touchWallSide === 0 && inp.dy < 0) {
          p.vy = -175;
          p.vx = p.climbSide * 62;
        }
        p.climbing = false;
      }

      if (!p.climbing) {
        // Crouch as Boost Pad (S key while grounded)
        p.crouching = Boolean(inp.crouch && p.grounded && Math.abs(inp.dx || 0) < 0.1);

        // Horizontal movement
        const cheerMult = p.cheerTimer > 0 ? 1.12 : 1.0;
        const targetVx = p.crouching ? 0 : (inp.dx || 0) * MOVE_SPEED * cheerMult;
        const accel = p.grounded ? (p.onMoss ? 6.5 : 18) : 11;
        p.vx += (targetVx - p.vx) * Math.min(1, clampedDt * accel);
        if (Math.abs(inp.dx || 0) > 0.1) p.facing = inp.dx > 0 ? 1 : -1;

        // Wind gust force in Khu 4 (resisted if cheering/anchored together!)
        if (this.windPhase === 'gust' && yToMeters(p.y) >= 385) {
          const anchored = p.cheerTimer > 0 || (pDist < 36 && (inp.cheer || inp.crouch));
          if (!anchored) {
            p.vx += this.windDir * 195 * clampedDt;
          }
        }

        // Gravity
        p.vy = Math.min(360, p.vy + GRAVITY * clampedDt);

        // Coyote time
        if (p.grounded) {
          p.coyote = 0.13;
          p.stamina = Math.min(p.maxStamina, p.stamina + clampedDt * 2.8);
        } else {
          p.coyote = Math.max(0, p.coyote - clampedDt);
        }

        // Normal jump
        if (p.jumpBuf > 0 && p.coyote > 0) {
          p.vy = JUMP_VEL * (p.cheerTimer > 0 ? 1.05 : 1.0);
          p.grounded = false;
          p.coyote = 0;
          p.jumpBuf = 0;
          this._emitSound('jump');
          this._spawnParticles(p.x + PW * 0.5, p.y + PH, 'dust', 4, '#EFE5D8');
        }
      }

      // Move X & resolve ONLY full-solid wall collisions (climbable cliffs & boulders)
      // Regular ledges are one-way platforms so players NEVER get stuck or bonk heads jumping up!
      p.x += p.vx * clampedDt;
      p.x = clamp(p.x, 8, WORLD_W - PW - 8);
      for (const s of solids) {
        const isFullSolid = s.type === 'climb' || s.type === 'boulder';
        if (!isFullSolid) continue;
        if (this._aabb(p.x, p.y, PW, PH, s.x, s.y, s.w, s.h)) {
          if (p.vx > 0) {
            p.x = s.x - PW;
            p.vx = 0;
          } else if (p.vx < 0) {
            p.x = s.x + s.w;
            p.vx = 0;
          }
        }
      }

      // Move Y & resolve floor collisions (one-way top landing for ledges, full solid for cliffs/boulders)
      const wasGrounded = p.grounded;
      const prevBottom = p.y + PH;
      p.grounded = false;
      p.onMoss = false;
      p.y += p.vy * clampedDt;

      for (const s of solids) {
        const isFullSolid = s.type === 'climb' || s.type === 'boulder';
        if (this._aabb(p.x, p.y, PW, PH, s.x, s.y, s.w, s.h)) {
          if (p.vy >= 0 && (isFullSolid || prevBottom <= s.y + 6)) {
            p.y = s.y - PH;
            p.vy = 0;
            p.grounded = true;
            if (s.type === 'moss') p.onMoss = true;
            if (s.type === 'spring') {
              p.vy = SPRING_VEL;
              p.grounded = false;
              s.springBounce = 1;
              this._emitSound('spring');
              this._spawnParticles(p.x + PW * 0.5, s.y, 'leaf', 6, '#74C69D');
            }
            if (s.type === 'crumble' && s.crumbleState === 'solid') {
              s.crumbleState = 'shaking';
              s.crumbleTimer = 1.45;
            }
            // Track Tutorial completions
            if (s.id === 'tut_step1' || s.id === 'tut_step2') this.tut.jump = true;
            if (s.id === 'tut_coop_ledge') this.tut.coop = true;
          } else if (p.vy < 0 && isFullSolid) {
            p.y = s.y + s.h;
            p.vy = 0;
          }
        }
      }

      // Co-op Crouch Boost: landing onto crouching partner's back launches you SUPER HIGH!
      if (!p.grounded && p.vy >= 0 && other.crouching) {
        const hitHead =
          p.x + PW > other.x - 3 &&
          p.x < other.x + PW + 3 &&
          p.y + PH >= other.y - 2 &&
          p.y + PH <= other.y + 12;
        if (hitHead) {
          p.y = other.y - PH;
          p.vy = BOOST_JUMP_VEL;
          this.stats.boostJumps++;
          this._emitSound('spring');
          this._spawnParticles(other.x + PW * 0.5, other.y, 'spark', 8, '#FFD166');
          this._spawnText(other.x + 6, other.y - 10, 'Bật cao!', '#FFD166');
        }
      }

      // Animation walk cycle
      if (p.grounded && Math.abs(p.vx) > 12) {
        p.walkPhase += clampedDt * 11;
      } else if (!wasGrounded && p.grounded) {
        this._spawnParticles(p.x + PW * 0.5, p.y + PH, 'dust', 3, '#E8DCCB');
      }

      // Rope Pull check (Player is higher than partner & grounded -> Press E to reel partner up!)
      p.canPullPartner =
        p.grounded &&
        !this.ropeAnim &&
        !other.beingPulled &&
        other.y - p.y > 12 &&
        other.y - p.y < 230 &&
        Math.abs(other.x - p.x) < 230;

      // Summit Flag check (both players on 504m summit!)
      const bothOnSummit =
        this.players[0].y <= SUMMIT_Y + 8 &&
        this.players[1].y <= SUMMIT_Y + 8 &&
        this.players[0].grounded &&
        this.players[1].grounded;
      p.canPlantFlag = bothOnSummit && !this.summitFlag.planted;

      if (inp.interact && !p.prevInteract) {
        if (p.canPlantFlag) {
          this.summitFlag.planted = true;
          this.status = 'summit_celebrate';
          this.summitTimer = 0;
          this._emitSound('victory');
          this._showBanner('CHẠM ĐỈNH NÚI DINH 504M! Ngắm hoàng hôn Vũng Tàu thôi!', 4.0);
        } else if (p.canPullPartner) {
          this.ropeAnim = {
            fromId: p.id,
            toId: other.id,
            t: 0,
            startX: other.x,
            startY: other.y,
            targetX: clamp(p.x + (other.x < p.x ? -16 : 16), 12, WORLD_W - 24),
            targetY: p.y - 2,
          };
          other.beingPulled = true;
          this.stats.ropeRescues++;
          this.tut.coop = true;
          this._emitSound('rope');
          this._spawnText(p.x + 6, p.y - 12, 'Kéo lên nào!', '#FFD166');
        }
      }
      p.prevInteract = Boolean(inp.interact);

      // Anti-frustration fall recovery (falls far below checkpoint/partner -> gentle warp to checkpoint)
      if (p.y > GROUND_Y + 75 || (p.y - other.y > 220 && other.grounded)) {
        const destX = other.grounded ? clamp(other.x - 14, 16, WORLD_W - 28) : this.respawn.x;
        const destY = other.grounded ? other.y - 4 : this.respawn.y;
        p.x = destX;
        p.y = destY;
        p.vx = 0;
        p.vy = 0;
        p.stamina = p.maxStamina;
        this._spawnParticles(destX + 6, destY + 10, 'spark', 6, '#FFF');
        this._spawnText(destX + 6, destY - 8, 'Đỡ kịp rồi!', '#72EFDD');
      }
    }

    // 8. Checkpoints & Rest Hut dialogue
    for (const cp of this.checkpoints) {
      if (cp.reached) continue;
      for (const p of this.players) {
        if (Math.hypot(p.x + 6 - cp.x, p.y + 10 - (cp.y - 12)) < 30) {
          cp.reached = true;
          this.respawn = { x: cp.x, y: cp.y - PH - 2 };
          this._emitSound('checkpoint');
          this._spawnParticles(cp.x, cp.y - 16, 'spark', 10, '#FFD166');
          if (cp.isHut && !this.hutVisited) {
            this.hutVisited = true;
            this._showBanner(HUT_DIALOGUE, 5.2);
          } else {
            this._showBanner(`Đã lưu điểm dừng: ${cp.label}`, 2.6);
          }
          break;
        }
      }
    }

    // 9. Trail Keepsake Collectibles (3/3)
    for (const col of this.collectibles) {
      if (col.collected) continue;
      for (const p of this.players) {
        if (Math.hypot(p.x + 6 - col.x, p.y + 10 - col.y) < 18) {
          col.collected = true;
          this.stats.collectibles++;
          if (col.id === 'water') {
            this.players[0].maxStamina = 4.4;
            this.players[1].maxStamina = 4.4;
          }
          this._emitSound('collect');
          this._spawnParticles(col.x, col.y, 'spark', 10, '#FFD166');
          this._showBanner(`Nhặt kỷ vật (${this.stats.collectibles}/3): ${col.name}!`, 3.2);
          break;
        }
      }
    }

    // 10. Smooth Camera tracking midpoint of both hikers
    this._updateCamera(clampedDt);
  }

  _updateCamera(dt) {
    const midX = (this.players[0].x + this.players[1].x) * 0.5 + PW * 0.5;
    const midY = (this.players[0].y + this.players[1].y) * 0.5 - 12;
    const targetX = clamp(midX - VIEW_W * 0.5, 0, WORLD_W - VIEW_W);
    const targetY = clamp(midY - VIEW_H * 0.54, 40, GROUND_Y - VIEW_H + 50);
    this.camX += (targetX - this.camX) * Math.min(1, dt * 6.0);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 5.5);
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'dust') pt.vy += 45 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 16 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  _aabb(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  // Compact snapshot for WebRTC Host -> Guest sync (~28Hz)
  getSnapshot() {
    return {
      st: this.status,
      is: this.introStep,
      ip: Math.round(this.introPanY),
      ot: Math.round(this.outroTime * 10) / 10,
      el: Math.round(this.climbElapsed),
      cx: Math.round(this.camX),
      cy: Math.round(this.camY),
      wp: this.windPhase,
      wd: this.windDir,
      sf: this.summitFlag.planted,
      bt: this.bannerText,
      tut: this.tut,
      sts: this.stats,
      rp: this.ropeAnim,
      pl: this.players.map((p) => ({
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        f: p.facing,
        g: p.grounded,
        cr: p.crouching,
        cl: p.climbing,
        sm: Math.round(p.stamina * 10) / 10,
        ms: p.maxStamina,
        ch: p.cheerTimer > 0,
        cp: p.canPullPartner,
        pf: p.canPlantFlag,
        wp: Math.round(p.walkPhase * 10) / 10,
        nm: p.name,
        pid: p.palette.id,
      })),
      cr: this.platforms.filter((p) => p.type === 'crumble').map((p) => [p.id, p.crumbleState]),
      bd: this.boulders.map((b) => [Math.round(b.x), b.pushed]),
      ss: this.seesaws.map((s) => Math.round(s.angle * 100) / 100),
      pu: this.pulleys.map((p) => Math.round(p.offset)),
      pb: this.pebbles.map((p) => [Math.round(p.x), Math.round(p.y)]),
      cps: this.checkpoints.map((c) => c.reached),
      cls: this.collectibles.map((c) => c.collected),
      ev: this.pendingEvents,
    };
  }

  applySnapshot(snap) {
    const prevStatus = this.status;
    this.status = snap.st;
    this.introStep = snap.is;
    this.introPanY = snap.ip;
    this.outroTime = snap.ot;
    this.climbElapsed = snap.el;
    this.camX = snap.cx;
    this.camY = snap.cy;
    this.windPhase = snap.wp;
    this.windDir = snap.wd;
    this.summitFlag.planted = snap.sf;
    this.bannerText = snap.bt || '';
    if (snap.tut) this.tut = snap.tut;
    if (snap.sts) this.stats = snap.sts;
    this.ropeAnim = snap.rp || null;

    for (let i = 0; i < 2; i++) {
      const sp = snap.pl[i];
      const lp = this.players[i];
      if (!sp || !lp) continue;
      lp.targetX = sp.x;
      lp.targetY = sp.y;
      if (Math.hypot(lp.x - sp.x, lp.y - sp.y) > 45) {
        lp.x = sp.x;
        lp.y = sp.y;
      }
      lp.facing = sp.f;
      lp.grounded = sp.g;
      lp.crouching = sp.cr;
      lp.climbing = sp.cl;
      lp.stamina = sp.sm;
      lp.maxStamina = sp.ms;
      lp.cheerTimer = sp.ch ? 1 : 0;
      lp.canPullPartner = sp.cp;
      lp.canPlantFlag = sp.pf;
      lp.walkPhase = sp.wp;
      lp.name = sp.nm;
      lp.palette = HIKER_PALETTES.find((c) => c.id === sp.pid) || lp.palette;
    }

    for (const [id, st] of snap.cr || []) {
      const pl = this.platforms.find((p) => p.id === id);
      if (pl) pl.crumbleState = st;
    }
    (snap.bd || []).forEach(([bx, pushed], idx) => {
      if (this.boulders[idx]) {
        this.boulders[idx].x = bx;
        this.boulders[idx].pushed = pushed;
      }
    });
    (snap.ss || []).forEach((ang, idx) => {
      if (this.seesaws[idx]) this.seesaws[idx].angle = ang;
    });
    (snap.pu || []).forEach((off, idx) => {
      if (this.pulleys[idx]) this.pulleys[idx].offset = off;
    });
    this.pebbles = (snap.pb || []).map(([x, y]) => ({ x, y, r: 5 }));
    (snap.cps || []).forEach((r, idx) => {
      if (this.checkpoints[idx]) this.checkpoints[idx].reached = r;
    });
    (snap.cls || []).forEach((c, idx) => {
      if (this.collectibles[idx]) this.collectibles[idx].collected = c;
    });

    for (const ev of snap.ev || []) {
      this.callbacks.onSound?.(ev);
    }

    if (prevStatus !== 'outro' && this.status === 'outro') {
      this.callbacks.onOutroStart?.();
    }
  }

  guestVisualTick(dt) {
    const clampedDt = Math.min(dt, 0.04);
    this.simTime += clampedDt;
    if (this.status === 'outro') this.outroTime += clampedDt;
    this._updateParticles(clampedDt);
    for (const p of this.players) {
      if (typeof p.targetX === 'number') {
        p.x += (p.targetX - p.x) * Math.min(1, clampedDt * 20);
        p.y += (p.targetY - p.y) * Math.min(1, clampedDt * 20);
      }
    }
  }
}
