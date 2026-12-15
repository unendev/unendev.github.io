const STORAGE_BEST_KEY = 'labsurf_best_v2';

export const ENTITY_TYPES = {
  ROCK_404: 'rock_404',
  DDL_BUOY: 'ddl_buoy',
  VORTEX: 'vortex',
  WAVE_BOOST: 'wave_boost',
  COIN: 'coin',
  COFFEE: 'coffee',
  WIFI: 'wifi',
  SHIELD: 'shield',
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodaySeedString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class SurfGame {
  constructor(sound) {
    this.sound = sound;
    this.width = 1280;
    this.height = 720;
    this.best = this.loadBest();
    this.useGhost = true;
    this.mode = 'daily'; // 'daily' | 'random'
    this.reset();
  }

  loadBest() {
    try {
      const raw = localStorage.getItem(STORAGE_BEST_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { distance: 0, score: 0, ghost: [] };
  }

  saveBest() {
    try {
      localStorage.setItem(STORAGE_BEST_KEY, JSON.stringify(this.best));
    } catch {
      // ignore
    }
  }

  resize(width, height) {
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    if (this.player) {
      this.player.x = Math.min(Math.max(this.player.x, 40), this.width - 40);
    }
  }

  reset() {
    this.state = 'idle'; // idle | playing | paused | gameover
    this.cameraY = 0;
    this.distanceMeters = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.escapedTeacherCount = 0;
    this.isNewRecord = false;
    this.gameoverReason = '';

    this.elapsedRunTime = 0;
    this.introTimer = 0;       // 开局 1.6s 仪式感出港段
    this.surgeTimer = 0;       // 信号波动双倍分特殊事件
    this.nextSurgeAt = 42;     // 42s 首次触发

    const seedKey = this.mode === 'daily'
      ? `daily_${getTodaySeedString()}`
      : `rnd_${Date.now()}_${Math.random()}`;
    this.rng = mulberry32(hashSeed(seedKey));

    this.player = {
      x: this.width / 2,
      y: 0,
      vx: 0,
      vy: 380,
      angle: 0,
      z: 0,
      vz: 0,
      hearts: 3,
      maxHearts: 3,
      boosts: 1,
      maxBoosts: 3,
      shield: false,
      boostTimer: 0,
      invulnTimer: 0,
      slowTimer: 0,
      trail: [],
    };

    this.teacher = {
      active: false,
      y: -260,
      x: this.width / 2,
      threat: 0,
    };

    this.entities = [];
    this.particles = [];
    this.ripples = [];
    this.floatingTexts = [];
    this.nextSpawnY = 480;

    this.ghostRecording = [];
    this.ghostSampleTimer = 0;
    this.ghostReplay = this.useGhost && Array.isArray(this.best.ghost) ? this.best.ghost : [];
    this.ghostState = null;

    this.shakeTimer = 0;
    this.shakeIntensity = 0;
  }

  start() {
    this.reset();
    this.state = 'playing';
    this.introTimer = 1.8;
    // 开局码头引导金币线
    const cx = this.width / 2;
    for (let i = 0; i < 4; i++) {
      this.entities.push({
        type: ENTITY_TYPES.COIN,
        x: cx + Math.sin(i * 0.7) * 35,
        y: 230 + i * 55,
        radius: 15,
        passed: false,
        phase: i * 0.6,
      });
    }
    this.spawnAhead();
  }

  jump() {
    if (this.state !== 'playing') return;
    if (this.player.z <= 1) {
      this.player.vz = 500;
      this.sound.jump();
      this.emitSplash(this.player.x, this.player.y, 10, '#ffffff');
      this.ripples.push({ x: this.player.x, y: this.player.y, r: 10, maxR: 48, life: 0.45, maxLife: 0.45 });
    }
  }

  activateBoost() {
    if (this.state !== 'playing') return;
    if (this.player.boostTimer > 0 || this.player.boosts <= 0) return;
    this.player.boosts -= 1;
    this.player.boostTimer = 2.6;
    this.player.slowTimer = 0;
    this.sound.boost();
    this.addFloatingText(this.player.x, this.player.y - 36, '满格 Wi-Fi 冲刺!', '#38bdf8');
  }

  update(dt, input) {
    if (this.state !== 'playing') return;

    this.elapsedRunTime += dt;
    if (this.introTimer > 0) {
      this.introTimer = Math.max(0, this.introTimer - dt);
    }

    // 校园网信号波动（双倍学分波峰事件）
    if (this.surgeTimer > 0) {
      this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    } else if (this.elapsedRunTime >= this.nextSurgeAt) {
      this.surgeTimer = 11;
      this.nextSurgeAt = this.elapsedRunTime + 46;
      this.sound.powerup();
      this.addFloatingText(this.player.x, this.player.y - 44, '信号波动 · 双倍学分浪潮!', '#fde047');
    }

    const p = this.player;
    const progressFactor = Math.min(1, this.distanceMeters / 2200);
    const baseSpeed = 380 + progressFactor * 360;

    // 1. 航向转向
    let targetAngle = 0;
    if (input.pointerActive) {
      const dx = input.pointerX - p.x;
      targetAngle = Math.max(-1, Math.min(1, dx / 170));
    } else {
      if (input.left) targetAngle -= 1;
      if (input.right) targetAngle += 1;
    }

    const steerRate = p.boostTimer > 0 ? 7.8 : 6.0;
    p.angle += (targetAngle - p.angle) * Math.min(1, dt * steerRate);

    // 转向时侧向飞溅水花
    if (p.z <= 2 && Math.abs(p.angle) > 0.35 && Math.random() < 0.65) {
      const sprayDir = -Math.sign(p.angle);
      this.particles.push({
        x: p.x + sprayDir * 10,
        y: p.y + 8,
        vx: sprayDir * (50 + Math.random() * 85),
        vy: -20 + Math.random() * 40,
        size: 2 + Math.random() * 2.5,
        color: 'rgba(255, 255, 255, 0.9)',
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
      });
    }

    // 2. 速度控制
    let speedMult = 1.0;
    if (input.up) speedMult = 0.72;
    else if (input.down) speedMult = 1.24;

    if (p.slowTimer > 0) {
      speedMult *= 0.58;
      p.slowTimer = Math.max(0, p.slowTimer - dt);
    }
    if (p.boostTimer > 0) {
      speedMult = 1.65;
      p.boostTimer = Math.max(0, p.boostTimer - dt);
    }

    const carvePenalty = 1 - Math.abs(p.angle) * 0.15;
    const targetVy = baseSpeed * speedMult * carvePenalty;
    p.vy += (targetVy - p.vy) * Math.min(1, dt * 6);
    p.vx = p.angle * (p.vy * 0.8);

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const margin = 40;
    if (p.x < margin) {
      p.x = margin;
      p.angle = Math.max(0, p.angle);
    } else if (p.x > this.width - margin) {
      p.x = this.width - margin;
      p.angle = Math.min(0, p.angle);
    }

    // 3. Z轴跳跃
    if (p.z > 0 || p.vz !== 0) {
      p.z += p.vz * dt;
      p.vz -= 1380 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        this.emitSplash(p.x, p.y + 8, 12, '#ffffff');
        this.ripples.push({ x: p.x, y: p.y + 8, r: 12, maxR: 56, life: 0.5, maxLife: 0.5 });
      }
    }

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // 4. 镜头平滑位置（开局从偏上滑入巡航位）
    const targetCamOffset = this.introTimer > 0
      ? this.height * (0.2 + 0.14 * (1 - this.introTimer / 1.8))
      : this.height * 0.34;
    this.cameraY = p.y - targetCamOffset;

    const newMeters = Math.floor(p.y / 28);
    if (newMeters > this.distanceMeters) {
      const mult = this.surgeTimer > 0 ? 4 : 2;
      this.score += (newMeters - this.distanceMeters) * mult;
      this.distanceMeters = newMeters;
    }

    // 5. 尾迹点
    p.trail.push({ x: p.x, y: p.y, z: p.z, angle: p.angle, boost: p.boostTimer > 0, life: 0.52 });
    if (p.trail.length > 42) p.trail.shift();
    for (let i = p.trail.length - 1; i >= 0; i--) {
      p.trail[i].life -= dt;
      if (p.trail[i].life <= 0) p.trail.splice(i, 1);
    }

    this.updateTeacher(dt, baseSpeed);
    this.spawnAhead();
    this.updateEntities(dt);
    this.updateParticles(dt);
    this.updateRipples(dt);
    this.updateFloatingTexts(dt);
    this.updateGhost(dt);
  }

  updateTeacher(dt, baseSpeed) {
    const p = this.player;
    const t = this.teacher;

    const isSlackingSlow = this.introTimer <= 0 && p.vy < baseSpeed * 0.82;
    if (isSlackingSlow && p.boostTimer <= 0) {
      t.threat = Math.min(100, t.threat + dt * 24);
    } else if (p.boostTimer > 0) {
      t.threat = Math.max(0, t.threat - dt * 45);
    } else {
      t.threat = Math.max(0, t.threat - dt * 11);
    }

    if (!t.active && t.threat >= 55) {
      t.active = true;
      t.y = this.cameraY - 40;
      t.x = p.x;
    }

    if (t.active) {
      const teacherSpeed = baseSpeed * (p.slowTimer > 0 ? 1.12 : 0.96);
      t.y += teacherSpeed * dt;
      t.x += (p.x - t.x) * Math.min(1, dt * 3.4);

      if (t.y < this.cameraY - 260 && t.threat < 25) {
        t.active = false;
        this.escapedTeacherCount += 1;
        this.score += 120;
        this.addFloatingText(p.x, p.y - 36, '甩开巡逻老师 +120', '#34d399');
      }

      if (Math.hypot(p.x - t.x, p.y - t.y) < 36 && p.boostTimer <= 0) {
        this.endGame('被巡逻老师当场抓包');
      }
    }
  }

  spawnAhead() {
    const horizonY = this.cameraY + this.height + 320;
    const difficulty = Math.min(1, this.distanceMeters / 2000);

    while (this.nextSpawnY < horizonY) {
      const count = 1 + (this.rng() < 0.4 + difficulty * 0.4 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        this.spawnPattern(this.nextSpawnY + this.rng() * 45, difficulty);
      }
      const gap = Math.max(82, 160 - difficulty * 65);
      this.nextSpawnY += gap;
    }
  }

  spawnPattern(y, difficulty) {
    const x = 52 + this.rng() * (this.width - 104);
    const r = this.rng();

    // 信号波动期增加波浪带与金币链
    if (this.surgeTimer > 0 && r < 0.45) {
      this.entities.push({ type: ENTITY_TYPES.WAVE_BOOST, x, y, radius: 30, passed: false, phase: this.rng() * 6 });
      for (let k = 1; k <= 3; k++) {
        this.entities.push({ type: ENTITY_TYPES.COIN, x, y: y + k * 42, radius: 15, passed: false, phase: k * 0.5 });
      }
      return;
    }

    if (r < 0.25 + difficulty * 0.12) {
      // 404 浮标 + 风险收益贴边金币
      this.entities.push({ type: ENTITY_TYPES.ROCK_404, x, y, radius: 26, passed: false, phase: this.rng() * 6 });
      if (this.rng() < 0.55) {
        const side = x > this.width / 2 ? -56 : 56;
        for (let k = -1; k <= 1; k++) {
          this.entities.push({
            type: ENTITY_TYPES.COIN,
            x: x + side,
            y: y + k * 34,
            radius: 15,
            passed: false,
            phase: (k + 1) * 0.4,
          });
        }
      }
    } else if (r < 0.44 + difficulty * 0.12) {
      this.entities.push({ type: ENTITY_TYPES.DDL_BUOY, x, y, radius: 22, passed: false, phase: this.rng() * 6 });
    } else if (r < 0.54) {
      this.entities.push({ type: ENTITY_TYPES.VORTEX, x, y, radius: 32, passed: false, phase: this.rng() * 6 });
    } else if (r < 0.64) {
      this.entities.push({ type: ENTITY_TYPES.WAVE_BOOST, x, y, radius: 30, passed: false, phase: this.rng() * 6 });
    } else if (r < 0.87) {
      this.entities.push({ type: ENTITY_TYPES.COIN, x, y, radius: 15, passed: false, phase: this.rng() * 6 });
    } else if (r < 0.93) {
      this.entities.push({ type: ENTITY_TYPES.WIFI, x, y, radius: 18, passed: false, phase: this.rng() * 6 });
    } else if (r < 0.97) {
      this.entities.push({ type: ENTITY_TYPES.COFFEE, x, y, radius: 18, passed: false, phase: this.rng() * 6 });
    } else {
      this.entities.push({ type: ENTITY_TYPES.SHIELD, x, y, radius: 18, passed: false, phase: this.rng() * 6 });
    }
  }

  updateEntities(dt) {
    const p = this.player;
    const cullY = this.cameraY - 240;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      e.phase += dt * 4;

      if (e.y < cullY) {
        this.entities.splice(i, 1);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const hitDist = e.radius + 17;

      if ((e.type === ENTITY_TYPES.DDL_BUOY || e.type === ENTITY_TYPES.VORTEX) && !e.passed && p.y > e.y + 20) {
        e.passed = true;
        if (p.z > 14 && Math.abs(dx) < e.radius + 32) {
          this.addCombo(50, '腾空飞跃 +50', '#fde047');
        }
      }

      if (dist >= hitDist) continue;

      switch (e.type) {
        case ENTITY_TYPES.COIN: {
          this.sound.coin(this.combo);
          const pts = this.surgeTimer > 0 ? 50 : 25;
          this.addCombo(pts, `+${pts + Math.min(this.combo, 8) * 5}`, '#fde047');
          this.emitSplash(e.x, e.y, 7, '#fef08a');
          this.entities.splice(i, 1);
          break;
        }
        case ENTITY_TYPES.COFFEE:
          this.sound.powerup();
          if (p.hearts < p.maxHearts) {
            p.hearts += 1;
            this.addFloatingText(e.x, e.y - 16, '冰美式 +1 心态', '#fb7185');
          } else {
            this.score += 80;
            this.addFloatingText(e.x, e.y - 16, '续命咖啡 +80', '#fb7185');
          }
          this.entities.splice(i, 1);
          break;
        case ENTITY_TYPES.WIFI:
          this.sound.powerup();
          p.boosts = Math.min(p.maxBoosts, p.boosts + 1);
          this.addFloatingText(e.x, e.y - 16, '满格 Wi-Fi +1', '#38bdf8');
          this.entities.splice(i, 1);
          break;
        case ENTITY_TYPES.SHIELD:
          this.sound.powerup();
          p.shield = true;
          this.addFloatingText(e.x, e.y - 16, '免点名护盾已生效', '#34d399');
          this.entities.splice(i, 1);
          break;
        case ENTITY_TYPES.WAVE_BOOST:
          if (p.z < 20) {
            p.vy = Math.max(p.vy, 660);
            this.teacher.threat = Math.max(0, this.teacher.threat - 25);
            if (!e.passed) {
              e.passed = true;
              this.sound.boost();
              this.addFloatingText(e.x, e.y - 16, '顺风冲浪!', '#bae6fd');
            }
          }
          break;
        case ENTITY_TYPES.VORTEX:
          if (p.z > 14 || p.boostTimer > 0) break;
          p.slowTimer = 1.1;
          this.teacher.threat = Math.min(100, this.teacher.threat + 30 * dt * 8);
          p.x += Math.sin(e.phase * 2) * 90 * dt;
          break;
        case ENTITY_TYPES.DDL_BUOY:
          if (p.z > 14) break;
          this.handleObstacleHit(i, e, '撞上 DDL 警戒标');
          break;
        case ENTITY_TYPES.ROCK_404:
          this.handleObstacleHit(i, e, '撞上 404 浮标');
          break;
      }
    }
  }

  handleObstacleHit(index, entity, label) {
    const p = this.player;
    if (p.boostTimer > 0) {
      this.sound.coin(5);
      this.score += 60;
      this.emitSplash(entity.x, entity.y, 14, '#7dd3fc');
      this.ripples.push({ x: entity.x, y: entity.y, r: 10, maxR: 52, life: 0.4, maxLife: 0.4 });
      this.addFloatingText(entity.x, entity.y - 18, '破障 +60', '#38bdf8');
      this.entities.splice(index, 1);
      return;
    }

    if (p.invulnTimer > 0) return;

    if (p.shield) {
      p.shield = false;
      p.invulnTimer = 1.2;
      this.sound.shieldBreak();
      this.emitSplash(p.x, p.y, 14, '#34d399');
      this.addFloatingText(p.x, p.y - 24, '免点名卡抵挡!', '#34d399');
      this.entities.splice(index, 1);
      return;
    }

    p.hearts -= 1;
    p.invulnTimer = 1.4;
    p.slowTimer = 0.7;
    this.combo = 0;
    this.teacher.threat = Math.min(100, this.teacher.threat + 22);
    this.shakeTimer = 0.25;
    this.shakeIntensity = 7;
    this.sound.hit();
    this.emitSplash(entity.x, entity.y, 16, '#ffffff');
    this.ripples.push({ x: entity.x, y: entity.y, r: 12, maxR: 60, life: 0.5, maxLife: 0.5 });
    this.addFloatingText(p.x, p.y - 24, label, '#fda4af');
    this.entities.splice(index, 1);

    if (p.hearts <= 0) {
      this.endGame(label + '，心态崩了');
    }
  }

  addCombo(basePoints, text, color) {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 2.6;
    const bonus = basePoints + Math.min(this.combo - 1, 8) * 5;
    this.score += bonus;
    this.addFloatingText(this.player.x, this.player.y - 22, text, color);
  }

  emitSplash(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 3.2,
        color,
        life: 0.38 + Math.random() * 0.25,
        maxLife: 0.63,
      });
    }
  }

  addFloatingText(x, y, text, color) {
    this.floatingTexts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  updateRipples(dt) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.life -= dt;
      rp.r = rp.maxR * (1 - rp.life / rp.maxLife);
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
  }

  updateFloatingTexts(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  updateGhost(dt) {
    this.ghostSampleTimer += dt;
    if (this.ghostSampleTimer >= 0.12 && this.ghostRecording.length < 1500) {
      this.ghostSampleTimer = 0;
      this.ghostRecording.push([
        Math.round(this.player.x - this.width / 2),
        Math.round(this.player.y),
        Number(this.player.angle.toFixed(2)),
        Math.round(this.player.z),
      ]);
    }

    if (this.ghostReplay.length > 1) {
      const targetY = this.player.y;
      let idx = 0;
      while (idx < this.ghostReplay.length - 1 && this.ghostReplay[idx + 1][1] < targetY) {
        idx++;
      }
      const curr = this.ghostReplay[idx];
      this.ghostState = {
        x: this.width / 2 + curr[0],
        y: curr[1],
        angle: curr[2],
        z: curr[3],
      };
    }
  }

  endGame(reason) {
    this.state = 'gameover';
    this.gameoverReason = reason;
    this.sound.gameover();

    if (this.score > this.best.score || this.distanceMeters > this.best.distance) {
      this.isNewRecord = true;
      this.best.distance = Math.max(this.best.distance, this.distanceMeters);
      this.best.score = Math.max(this.best.score, this.score);
      if (this.ghostRecording.length > 5) {
        this.best.ghost = this.ghostRecording;
      }
      this.saveBest();
    }
  }

  getRankTitle() {
    if (this.distanceMeters >= 2000) return '机房浪神 · 老师都抓不住';
    if (this.distanceMeters >= 1200) return '后排潜行大师';
    if (this.distanceMeters >= 600) return '课间摸鱼熟手';
    return '早八迷糊水友';
  }
}
