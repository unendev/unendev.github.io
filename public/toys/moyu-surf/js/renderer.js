import { ENTITY_TYPES } from './game.js';

export class SurfRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // 预生成非规则海洋波纹与阳光闪光种子，消除规则网格感
    this.waveSeeds = Array.from({ length: 42 }, (_, i) => ({
      rx: ((i * 73 + 19) % 100) / 100,
      ry: ((i * 137 + 41) % 100) / 100,
      scale: 0.7 + ((i * 29) % 7) * 0.14,
      layer: i % 3,
      phase: i * 1.1,
    }));
  }

  render(game, timeSec) {
    const ctx = this.ctx;
    const w = game.width;
    const h = game.height;

    ctx.save();

    if (game.shakeTimer > 0) {
      const dx = (Math.random() - 0.5) * game.shakeIntensity * 2;
      const dy = (Math.random() - 0.5) * game.shakeIntensity * 2;
      ctx.translate(dx, dy);
    }

    // L1: 通透清澈的海面渐变（参考 Edge Surf 明快色调；信号波动期微微泛起青紫脉冲）
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (game.surgeTimer > 0) {
      grad.addColorStop(0, '#09739c');
      grad.addColorStop(0.55, '#0b93b8');
      grad.addColorStop(1, '#0d6e9e');
    } else {
      grad.addColorStop(0, '#0a7fb0');
      grad.addColorStop(0.5, '#12a3c8');
      grad.addColorStop(1, '#0c7aa8');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // L2 & L3: 多层次非规则水波纹 + 阳光高光闪点
    this.drawLayeredOcean(ctx, w, h, game.cameraY, timeSec, game.surgeTimer > 0);

    // L4: 落水环形涟漪
    for (const rp of game.ripples) {
      const ry = rp.y - game.cameraY;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(rp.life / rp.maxLife) * 0.65})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(rp.x, ry, rp.r, rp.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 玩家双轨泡沫尾迹
    this.drawDoubleWakeTrail(ctx, game.player.trail, game.cameraY);

    // 实体（按 Y 轴排序保证前后遮挡正确）
    const visibleEntities = [];
    for (const e of game.entities) {
      const sy = e.y - game.cameraY;
      if (sy >= -90 && sy <= h + 90) {
        visibleEntities.push({ e, sy });
      }
    }
    visibleEntities.sort((a, b) => a.e.y - b.e.y);
    for (const item of visibleEntities) {
      this.drawEntity(ctx, item.e, item.e.x, item.sy, timeSec);
    }

    // 上局幽灵残影
    if (game.ghostState && game.state === 'playing') {
      const gy = game.ghostState.y - game.cameraY;
      if (gy > -90 && gy < h + 90) {
        ctx.save();
        ctx.globalAlpha = 0.34;
        this.drawSurfer(ctx, game.ghostState.x, gy, game.ghostState.angle, game.ghostState.z, false, true, timeSec);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('上局残影', game.ghostState.x, gy - 42 - game.ghostState.z * 0.45);
        ctx.restore();
      }
    }

    // 巡逻老师
    if (game.teacher.active) {
      const ty = game.teacher.y - game.cameraY;
      this.drawTeacher(ctx, game.teacher.x, Math.max(58, ty), timeSec);
    }

    // 玩家本人
    const p = game.player;
    const py = p.y - game.cameraY;
    const blinkSkip = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0;
    if (!blinkSkip) {
      this.drawSurfer(ctx, p.x, py, p.angle, p.z, p.boostTimer > 0, false, timeSec);
      if (p.shield) {
        ctx.save();
        const pulse = 36 + Math.sin(timeSec * 6) * 3;
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.9)';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, py - p.z * 0.48, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 水花粒子与飘字
    for (const pt of game.particles) {
      const psy = pt.y - game.cameraY;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, psy, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = 'bold 14px "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of game.floatingTexts) {
      const fsy = ft.y - game.cameraY;
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = 'rgba(2, 16, 32, 0.5)';
      ctx.fillText(ft.text, ft.x + 1, fsy + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, fsy);
    }
    ctx.globalAlpha = 1;

    // L5: 开局 3-2-1 入水提示
    if (game.state === 'playing' && game.introTimer > 0) {
      const step = Math.ceil(game.introTimer / 0.6);
      const label = step > 0 ? `${step}` : 'GO!';
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = 'rgba(7, 59, 92, 0.6)';
      ctx.lineWidth = 6;
      ctx.font = '900 44px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(label, w / 2, h * 0.56);
      ctx.fillText(label, w / 2, h * 0.56);
      ctx.restore();
    }

    ctx.restore();
  }

  drawLayeredOcean(ctx, w, h, cameraY, timeSec, isSurge) {
    ctx.save();
    const spanH = h + 200;

    for (const s of this.waveSeeds) {
      const speedFactor = s.layer === 0 ? 0.55 : s.layer === 1 ? 0.85 : 1.05;
      const rawY = (s.ry * spanH - cameraY * speedFactor) % spanH;
      const y = rawY < -60 ? rawY + spanH : rawY;
      const x = s.rx * w + Math.sin(timeSec * 1.4 + s.phase) * 14;

      if (s.layer === 0) {
        // 远景柔和浅波带
        ctx.strokeStyle = 'rgba(224, 247, 255, 0.14)';
        ctx.lineWidth = 2 * s.scale;
        ctx.beginPath();
        ctx.moveTo(x - 26 * s.scale, y);
        ctx.quadraticCurveTo(x, y - 7 * s.scale, x + 26 * s.scale, y);
        ctx.stroke();
      } else if (s.layer === 1) {
        // 中景带高光白沫波浪
        ctx.strokeStyle = isSurge ? 'rgba(165, 243, 252, 0.28)' : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 2.5 * s.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 20 * s.scale, y + 3);
        ctx.quadraticCurveTo(x - 5 * s.scale, y - 5 * s.scale, x + 16 * s.scale, y + 2);
        ctx.stroke();
      } else {
        // 近景阳光闪点
        const sparkleAlpha = 0.25 + 0.25 * Math.sin(timeSec * 4 + s.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${sparkleAlpha})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 5 * s.scale, 2 * s.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawDoubleWakeTrail(ctx, trail, cameraY) {
    if (trail.length < 3) return;
    ctx.save();
    ctx.lineCap = 'round';

    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const ratio = i / trail.length;
      const spread = (1 - ratio) * 16 + 7;

      const ay = a.y - cameraY - a.z * 0.35;
      const by = b.y - cameraY - b.z * 0.35;

      // 中央透明水痕
      ctx.strokeStyle = b.boost
        ? `rgba(125, 211, 252, ${ratio * 0.65})`
        : `rgba(255, 255, 255, ${ratio * 0.28})`;
      ctx.lineWidth = ratio * (b.boost ? 20 : 12);
      ctx.beginPath();
      ctx.moveTo(a.x, ay);
      ctx.lineTo(b.x, by);
      ctx.stroke();

      // 左右双轨白色泡沫边线
      ctx.strokeStyle = `rgba(255, 255, 255, ${ratio * 0.62})`;
      ctx.lineWidth = ratio * 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x - spread, ay);
      ctx.lineTo(b.x - spread * 0.9, by);
      ctx.moveTo(a.x + spread, ay);
      ctx.lineTo(b.x + spread * 0.9, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSurfer(ctx, x, y, angle, z, isBoosting, isGhost, timeSec) {
    ctx.save();
    // 1. 水面接触弧形浪花与投影
    const shadowScale = Math.max(0.55, 1 - z / 170);
    ctx.fillStyle = 'rgba(3, 37, 65, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 24 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (z < 8) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y + 10, 20, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // 2. 身体与滑板整体（放大至视觉中心）
    const liftY = y - z * 0.48;
    const scale = 1.18 + z * 0.0035;
    ctx.translate(x, liftY);
    ctx.scale(scale, scale);
    ctx.rotate(-angle * 0.48);

    // 机械键盘冲浪板立体侧厚
    ctx.fillStyle = isBoosting ? '#0284c7' : '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-15, -26, 30, 56, 13);
    ctx.fill();

    // 冲浪板顶面
    ctx.fillStyle = isBoosting ? '#38bdf8' : isGhost ? '#94a3b8' : '#1e293b';
    ctx.strokeStyle = isBoosting ? '#e0f2fe' : '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -29, 28, 54, 12);
    ctx.fill();
    ctx.stroke();

    // 机械键帽（冲刺时带 RGB 流动光）
    const keyColors = isBoosting
      ? ['#fde047', '#34d399', '#f472b6', '#ffffff']
      : ['#475569', '#64748b', '#475569', '#f97316'];
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = keyColors[(row + (isBoosting ? Math.floor(timeSec * 12) : 0)) % keyColors.length];
      ctx.fillRect(-9, -18 + row * 10, 8, 6);
      ctx.fillRect(1, -18 + row * 10, 8, 6);
    }

    // 冲浪者重心偏移（转向时身体向内侧倾倒 + 手臂伸展平衡）
    const leanX = angle * 6;
    ctx.save();
    ctx.translate(leanX, -2);

    // 伸展的双臂（保持平衡）
    ctx.strokeStyle = isGhost ? '#cbd5e1' : '#fb923c';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -2 - angle * 5);
    ctx.lineTo(0, -4);
    ctx.lineTo(14, -2 + angle * 5);
    ctx.stroke();

    // 连帽卫衣躯干
    ctx.fillStyle = isGhost ? '#e2e8f0' : '#f97316';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -3, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 头部 + 降噪耳机
    ctx.fillStyle = isGhost ? '#f8fafc' : '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -13, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // 耳机头梁与耳罩
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -14, 8.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-9.5, -16, 3, 6);
    ctx.fillRect(6.5, -16, 3, 6);

    ctx.restore();
    ctx.restore();
  }

  drawTeacher(ctx, x, y, timeSec) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + Math.sin(timeSec * 10) * 0.08;
    ctx.scale(pulse, pulse);

    // 水面阴影与红色警戒波纹
    ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();

    // 立体巡逻快艇/教导主任图标
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('老师', 0, 1);

    ctx.restore();
  }

  drawEntity(ctx, e, x, y, timeSec) {
    ctx.save();
    ctx.translate(x, y);

    switch (e.type) {
      case ENTITY_TYPES.ROCK_404: {
        // 海上漂浮 404 红白警示浮标（立体底座 + 水圈 + 闪烁警灯）
        const bob = Math.sin(e.phase * 0.8) * 2;
        ctx.fillStyle = 'rgba(2, 24, 48, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 26, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 11, 24 + Math.sin(e.phase) * 2, 10, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.translate(0, bob);
        // 浮标底座
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.ellipse(0, 8, 22, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // 立体浮标塔身
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-16, 7);
        ctx.lineTo(-10, -22);
        ctx.lineTo(10, -22);
        ctx.lineTo(16, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 红色警示条
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(-12, -12, 24, 9);

        // 顶部闪烁灯
        const blink = Math.sin(timeSec * 8 + e.phase) > 0;
        ctx.fillStyle = blink ? '#fef08a' : '#fb7185';
        ctx.beginPath();
        ctx.arc(0, -25, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('404', 0, -4);
        break;
      }

      case ENTITY_TYPES.DDL_BUOY: {
        const bob = Math.sin(e.phase) * 2.5;
        ctx.fillStyle = 'rgba(2, 24, 48, 0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 24, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(0, bob);
        // 立体侧面厚度
        ctx.fillStyle = '#9a3412';
        ctx.beginPath();
        ctx.roundRect(-21, -8, 42, 22, 7);
        ctx.fill();

        // 橙色主体
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#fed7aa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-21, -14, 42, 22, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 12px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('DDL', 0, 1);
        break;
      }

      case ENTITY_TYPES.VORTEX: {
        ctx.rotate(timeSec * 3.8);
        ctx.fillStyle = 'rgba(88, 28, 135, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (let r = 9; r <= 28; r += 9) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 1.45);
          ctx.stroke();
        }
        break;
      }

      case ENTITY_TYPES.WAVE_BOOST: {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 30, 0, 0, Math.PI * 2);
        ctx.fill();

        const shift = (timeSec * 24) % 12;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (let row = -12; row <= 12; row += 12) {
          ctx.beginPath();
          ctx.moveTo(-14, row + shift * 0.4);
          ctx.lineTo(0, row + 9 + shift * 0.4);
          ctx.lineTo(14, row + shift * 0.4);
          ctx.stroke();
        }
        break;
      }

      case ENTITY_TYPES.COIN: {
        // 3D 翻转金币 + 水面投影
        ctx.fillStyle = 'rgba(2, 24, 48, 0.26)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        const bob = Math.sin(e.phase) * 3;
        const scaleX = 0.45 + Math.abs(Math.cos(e.phase * 0.8)) * 0.55;
        ctx.translate(0, bob);
        ctx.scale(scaleX, 1);

        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(2, 0, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 12px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('分', 0, 4);
        break;
      }

      case ENTITY_TYPES.COFFEE: {
        ctx.fillStyle = 'rgba(2, 24, 48, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 16, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        const bob = Math.sin(e.phase) * 2.5;
        ctx.translate(0, bob);
        // 吸管
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(4, -14);
        ctx.lineTo(8, -24);
        ctx.stroke();

        // 杯身
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-11, -13, 22, 28, 5);
        ctx.fill();
        ctx.stroke();

        // 奶盖顶层
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-10, -12, 20, 7);

        ctx.fillStyle = '#fda4af';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+1', 0, 8);
        break;
      }

      case ENTITY_TYPES.WIFI: {
        const pulse = 1 + Math.sin(e.phase) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        for (let r = 5; r <= 12; r += 3.5) {
          ctx.beginPath();
          ctx.arc(0, 5, r, Math.PI * 1.2, Math.PI * 1.8);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 6, 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case ENTITY_TYPES.SHIELD: {
        const bob = Math.sin(e.phase) * 2.5;
        ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(0, bob);
        ctx.fillStyle = '#059669';
        ctx.strokeStyle = '#d1fae5';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -17);
        ctx.lineTo(14, -9);
        ctx.lineTo(11, 9);
        ctx.lineTo(0, 18);
        ctx.lineTo(-11, 9);
        ctx.lineTo(-14, -9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('免', 0, 4);
        break;
      }
    }

    ctx.restore();
  }
}
