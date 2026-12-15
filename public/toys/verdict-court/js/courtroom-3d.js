import * as THREE from '../vendor/three.module.min.js';

// Low-Poly Theatrical Interrogation Courtroom (Inscryption / Buckshot Roulette inspired)
// Features: flat-shaded angular masks, dynamic crack textures, 3D mask shatter shards,
// swinging overhead metal lamp, diegetic burning candles, blood-wax seals, and dramatic close-up push-in.

function createMaskCanvasTexture(crackLevel = 0) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Aged bone / porcelain base
  ctx.fillStyle = '#ddd4c3';
  ctx.fillRect(0, 0, size, size);

  // Subtle grime & brush grain
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(30,24,18,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
  }

  // Draw jagged black fracture cracks based on crackLevel (0..4)
  if (crackLevel > 0) {
    ctx.lineCap = 'square';
    const crackPaths = [
      // Level 1: hairline fracture near left temple
      [[78, 74], [96, 102], [88, 134], [104, 158]],
      // Level 2: branching cheek fracture
      [[96, 102], [128, 114], [148, 136], [138, 168]],
      // Level 3: deep forehead split
      [[136, 46], [124, 82], [134, 118], [166, 148], [182, 186]],
      // Level 4: total shatter web
      [[64, 148], [104, 158], [138, 168], [174, 162], [198, 198]],
    ];

    for (let lv = 0; lv < Math.min(crackLevel, crackPaths.length); lv++) {
      const pts = crackPaths[lv];
      // Crimson leak glow when completely broken (lv 4)
      if (crackLevel >= 4) {
        ctx.strokeStyle = 'rgba(185, 28, 28, 0.72)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      }
      ctx.strokeStyle = '#09090c';
      ctx.lineWidth = 2.4 + lv * 0.85;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(roman, seatNum) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#11100e';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#9c865b';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#dfd3bc';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roman, 128, 56);

  ctx.fillStyle = '#8c7a56';
  ctx.font = '600 20px monospace';
  ctx.fillText(`0${seatNum}`, 128, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Courtroom3D {
  constructor(container, { onSelectSuspect, onPullBack, onClickGavel } = {}) {
    this.container = container;
    this.onSelectSuspect = onSelectSuspect || (() => {});
    this.onPullBack = onPullBack || (() => {});
    this.onClickGavel = onClickGavel || (() => {});

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06070a);
    this.scene.fog = new THREE.FogExp2(0x06070a, 0.068);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 55);
    this.wideCamPos = new THREE.Vector3(0, 3.1, 7.8);
    this.wideCamTarget = new THREE.Vector3(0, 1.5, -1.0);
    this.camera.position.copy(this.wideCamPos);
    this.camTarget = this.wideCamTarget.clone();
    this.desiredCamPos = this.wideCamPos.clone();
    this.desiredCamTarget = this.wideCamTarget.clone();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(0, 0);
    this.mouseParallax = { x: 0, y: 0 };

    this.suspectSlots = [];
    this.hitMeshes = [];
    this.gavelHitMeshes = [];
    this.candleNodes = [];
    this.sealNodes = [];
    this.shards = []; // Flying 3D porcelain mask shards on shatter

    this.selectedIndex = -1; // -1 = wide overview, 0..3 = close-up interrogation
    this.hoveredIndex = -1;
    this.hoveredGavel = false;

    this.shakeIntensity = 0;
    this.lampSwing = { angle: 0.06, vel: 0, targetX: 0 };
    this.flashIntensity = 0;
    this.blackoutMode = false;

    this.gavelState = { active: false, t: 0, impactFired: false, onImpact: null };
    this.clock = new THREE.Clock();

    this._buildRoom();
    this._buildSwingingLamp();
    this._buildInterrogationDesk();
    this._buildDust();
    this._bindEvents();
    this._animate();
  }

  _buildRoom() {
    // Low cold ambient fill — keeps deep shadows stark and theatrical
    this.hemiLight = new THREE.HemisphereLight(0x3a4a66, 0x120d0a, 0.72);
    this.scene.add(this.hemiLight);

    // Subtle directional rim light for faceted low-poly edges
    this.rimDir = new THREE.DirectionalLight(0x6d8eb8, 0.65);
    this.rimDir.position.set(0, 6.5, -7.5);
    this.scene.add(this.rimDir);

    // Rough dark timber floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0d0e12,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.2, 16), floorMat);
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Low-poly curved witness gallery bench
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x171310,
      roughness: 0.82,
      metalness: 0.06,
      flatShading: true,
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.4, 0.3, 18, 1, false, -Math.PI * 0.52, Math.PI * 1.04), daisMat);
    dais.position.set(0, 0.15, -0.4);
    dais.receiveShadow = true;
    this.scene.add(dais);

    // Stark low-poly concrete/obsidian back columns
    const colMat = new THREE.MeshStandardMaterial({
      color: 0x13161d,
      roughness: 0.78,
      metalness: 0.12,
      flatShading: true,
    });
    const drapeMat = new THREE.MeshStandardMaterial({
      color: 0x3b0f16,
      roughness: 0.92,
      flatShading: true,
    });

    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.44 + (i / 6) * Math.PI * 0.88;
      const px = Math.sin(a) * 7.8;
      const pz = -Math.cos(a) * 7.8 + 0.4;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 9.0, 6), colMat);
      col.position.set(px, 4.5, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      this.scene.add(col);

      if (i < 6) {
        const na = -Math.PI * 0.44 + ((i + 1) / 6) * Math.PI * 0.88;
        const ma = (a + na) * 0.5;
        const banner = new THREE.Mesh(new THREE.BoxGeometry(1.45, 5.6, 0.08), drapeMat);
        banner.position.set(Math.sin(ma) * 8.0, 3.8, -Math.cos(ma) * 8.0 + 0.4);
        banner.rotation.y = -ma;
        this.scene.add(banner);
      }
    }
  }

  _buildSwingingLamp() {
    // Physical hanging interrogation lamp that swings dynamically
    this.lampAnchor = new THREE.Group();
    this.lampAnchor.position.set(0, 7.6, -0.4);

    const cordMat = new THREE.MeshBasicMaterial({ color: 0x1d1e22 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3.2, 6), cordMat);
    cord.position.y = -1.6;
    this.lampAnchor.add(cord);

    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0x1e2026,
      roughness: 0.5,
      metalness: 0.7,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.36, 8, 1, true), shadeMat);
    shade.position.y = -3.28;
    this.lampAnchor.add(shade);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    this.lampBulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), bulbMat);
    this.lampBulb.position.y = -3.38;
    this.lampAnchor.add(this.lampBulb);

    this.lampTarget = new THREE.Object3D();
    this.lampTarget.position.set(0, 1.3, -1.6);
    this.scene.add(this.lampTarget);

    this.mainSpot = new THREE.SpotLight(0xffd79e, 34, 18, Math.PI / 3.4, 0.52, 1.3);
    this.mainSpot.position.set(0, -3.4, 0);
    this.mainSpot.target = this.lampTarget;
    this.mainSpot.castShadow = true;
    this.mainSpot.shadow.mapSize.set(1024, 1024);
    this.mainSpot.shadow.bias = -0.0006;
    this.lampAnchor.add(this.mainSpot);

    this.scene.add(this.lampAnchor);
  }

  _buildInterrogationDesk() {
    this.deskGroup = new THREE.Group();
    this.deskGroup.position.set(0, 0.96, 4.45);

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x22150e,
      roughness: 0.76,
      metalness: 0.06,
      flatShading: true,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb89352,
      roughness: 0.35,
      metalness: 0.82,
      flatShading: true,
    });

    const top = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 1.65), woodMat);
    top.receiveShadow = true;
    this.deskGroup.add(top);

    // Warm candlelight fill over desk
    this.deskCandleLight = new THREE.PointLight(0xffae52, 4.5, 5.5, 1.6);
    this.deskCandleLight.position.set(0, 1.0, 0.1);
    this.deskGroup.add(this.deskCandleLight);

    // Candle holder group (populated dynamically per case)
    this.candlesGroup = new THREE.Group();
    this.candlesGroup.position.set(0, 0.08, -0.32);
    this.deskGroup.add(this.candlesGroup);

    // Blood-wax seals group (left side of desk = HP)
    this.sealsGroup = new THREE.Group();
    this.sealsGroup.position.set(-1.75, 0.08, -0.15);
    this.deskGroup.add(this.sealsGroup);

    // Clickable 3D Gavel (right side of desk)
    const gavelZone = new THREE.Group();
    gavelZone.position.set(1.55, 0.08, -0.12);
    gavelZone.rotation.y = -0.35;

    const block = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 8), woodMat);
    block.position.y = 0.045;
    block.userData.isGavel = true;
    gavelZone.add(block);
    this.gavelHitMeshes.push(block);

    this.gavelPivot = new THREE.Group();
    this.gavelPivot.position.set(0.54, 0.13, 0.04);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.6, 6), woodMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.x = -0.27;
    handle.userData.isGavel = true;
    this.gavelPivot.add(handle);
    this.gavelHitMeshes.push(handle);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.28, 8), woodMat);
    head.rotation.x = Math.PI / 2;
    head.position.x = -0.54;
    head.userData.isGavel = true;
    this.gavelPivot.add(head);
    this.gavelHitMeshes.push(head);

    for (const zOff of [-0.09, 0.09]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.024, 8), brassMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(-0.54, 0, zOff);
      this.gavelPivot.add(band);
    }

    this.gavelPivot.rotation.z = -0.04;
    gavelZone.add(this.gavelPivot);
    this.deskGroup.add(gavelZone);
    this.scene.add(this.deskGroup);
  }

  // Render physical burning candles on the desk (count = maxCandles, litCount = remaining)
  syncCandles(maxCandles, litCount) {
    while (this.candlesGroup.children.length > 0) {
      this.candlesGroup.remove(this.candlesGroup.children[0]);
    }
    this.candleNodes = [];

    const waxMat = new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.7, flatShading: true });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const spacing = 0.28;
    const startX = -((maxCandles - 1) * spacing) / 2;

    for (let i = 0; i < maxCandles; i++) {
      const g = new THREE.Group();
      const h = 0.22 + (i % 2) * 0.06;
      g.position.set(startX + i * spacing, 0, (i % 2) * 0.06);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, h, 7), waxMat);
      body.position.y = h / 2;
      g.add(body);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 5), flameMat);
      flame.position.y = h + 0.065;
      flame.visible = i < litCount;
      g.add(flame);

      this.candlesGroup.add(g);
      this.candleNodes.push({ flame, phase: i * 1.7 });
    }
  }

  // Render physical crimson blood-wax seals (HP)
  syncSeals(maxSeals, activeSeals) {
    while (this.sealsGroup.children.length > 0) {
      this.sealsGroup.remove(this.sealsGroup.children[0]);
    }
    const sealMat = new THREE.MeshStandardMaterial({
      color: 0x9e1b1b,
      roughness: 0.35,
      metalness: 0.15,
      flatShading: true,
    });
    const brokenMat = new THREE.MeshStandardMaterial({
      color: 0x2a1414,
      roughness: 0.85,
      flatShading: true,
    });

    for (let i = 0; i < maxSeals; i++) {
      const alive = i < activeSeals;
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.125, alive ? 0.04 : 0.015, 7),
        alive ? sealMat : brokenMat
      );
      mesh.position.set(i * 0.29, alive ? 0.02 : 0.008, (i % 2) * 0.05);
      this.sealsGroup.add(mesh);
    }
  }

  _buildDust() {
    const count = 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 1] = 0.6 + Math.random() * 5.8;
      pos[i * 3 + 2] = -5 + Math.random() * 9.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdcc9a3,
      size: 0.04,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  }

  loadSuspects(suspects) {
    for (const slot of this.suspectSlots) {
      this.scene.remove(slot.root);
      this.scene.remove(slot.spotLight);
      this.scene.remove(slot.spotTarget);
    }
    this._clearShards();

    this.suspectSlots = [];
    this.hitMeshes = [];
    this.selectedIndex = -1;
    this.hoveredIndex = -1;
    this.blackoutMode = false;

    const arcR = 3.85;
    const angles = [-0.46, -0.155, 0.155, 0.46];

    suspects.forEach((s, idx) => {
      const angle = angles[idx];
      const sx = Math.sin(angle) * arcR;
      const sz = -Math.cos(angle) * arcR + 1.35;

      const root = new THREE.Group();
      root.position.set(sx, 0.3, sz);
      root.rotation.y = -angle * 0.65;

      // Angular Low-Poly Pedestal
      const pedMat = new THREE.MeshStandardMaterial({
        color: 0x171a22,
        roughness: 0.72,
        metalness: 0.16,
        flatShading: true,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.64, 8), pedMat);
      ped.position.y = 0.32;
      ped.castShadow = true;
      ped.receiveShadow = true;
      ped.userData.suspectIndex = idx;
      root.add(ped);
      this.hitMeshes.push(ped);

      // Floor focus ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xd8c398,
        transparent: true,
        opacity: 0.16,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.63, 8), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.65;
      root.add(ring);

      // Roman plaque
      const plaqueMat = new THREE.MeshStandardMaterial({
        map: createPlaqueTexture(s.roman, idx + 1),
        roughness: 0.55,
      });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), plaqueMat);
      plaque.position.set(0, 0.34, 0.61);
      root.add(plaque);

      // Low-Poly Suspect Body
      const figureGroup = new THREE.Group();
      figureGroup.position.y = 0.64;

      const cloakMat = new THREE.MeshStandardMaterial({
        color: s.cloakColor,
        roughness: 0.82,
        metalness: 0.08,
        flatShading: true,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: s.accentColor,
        roughness: 0.42,
        metalness: 0.65,
        flatShading: true,
      });

      // Chiseled cloak (low-segment Lathe)
      const pts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.42, 0),
        new THREE.Vector2(0.36, 0.5),
        new THREE.Vector2(0.28, 1.05),
        new THREE.Vector2(0.37, 1.34),
        new THREE.Vector2(0.18, 1.48),
      ];
      const cloak = new THREE.Mesh(new THREE.LatheGeometry(pts, 7), cloakMat);
      cloak.castShadow = true;
      cloak.receiveShadow = true;
      cloak.userData.suspectIndex = idx;
      figureGroup.add(cloak);
      this.hitMeshes.push(cloak);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.1, 7), accentMat);
      collar.position.y = 1.45;
      figureGroup.add(collar);

      // Head & Dynamic Crack Mask
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.74, 0);

      const maskMat = new THREE.MeshStandardMaterial({
        map: createMaskCanvasTexture(0),
        roughness: 0.48,
        metalness: 0.06,
        flatShading: true,
      });
      const maskMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), maskMat);
      maskMesh.scale.set(0.88, 1.14, 0.92);
      maskMesh.castShadow = true;
      maskMesh.userData.suspectIndex = idx;
      headGroup.add(maskMesh);
      this.hitMeshes.push(maskMesh);

      // Hollow dark eye sockets (glow crimson when mask breaks!)
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0x050608,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.2,
      });
      for (const ex of [-0.075, 0.075]) {
        const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), eyeMat);
        eye.scale.set(1.25, 0.68, 0.45);
        eye.position.set(ex, 0.03, 0.195);
        headGroup.add(eye);
      }

      this._attachLowPolyHat(headGroup, s.hat, cloakMat, accentMat);
      figureGroup.add(headGroup);
      root.add(figureGroup);

      this.scene.add(root);

      // Dedicated overhead spotlight per suspect
      const spotTarget = new THREE.Object3D();
      spotTarget.position.set(sx, 1.85, sz);
      this.scene.add(spotTarget);

      const spotLight = new THREE.SpotLight(0xffdfb0, 2.5, 13, Math.PI / 6.2, 0.62, 1.4);
      spotLight.position.set(sx, 6.2, sz + 0.5);
      spotLight.target = spotTarget;
      this.scene.add(spotLight);

      this.suspectSlots.push({
        index: idx,
        root,
        figureGroup,
        headGroup,
        maskMesh,
        maskMat,
        eyeMat,
        ringMat,
        spotLight,
        spotTarget,
        shiverTimer: 0,
        shiverAmp: 0,
        cracks: 0,
        fainted: false,
        verdictState: 'none', // 'none' | 'convicted' | 'smirk'
        phase: idx * 1.41,
      });
    });

    this.pullBackToWide();
  }

  _attachLowPolyHat(headGroup, hatType, cloakMat, accentMat) {
    if (hatType === 'tophat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 8), cloakMat);
      brim.position.y = 0.2;
      headGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.34, 8), cloakMat);
      crown.position.y = 0.37;
      headGroup.add(crown);
    } else if (hatType === 'widebrim') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.025, 9), cloakMat);
      brim.position.y = 0.18;
      brim.rotation.z = 0.14;
      headGroup.add(brim);
      const dome = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.18, 7), cloakMat);
      dome.position.y = 0.27;
      headGroup.add(dome);
    } else if (hatType === 'hood') {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.56, 6), cloakMat);
      hood.position.set(0, 0.18, -0.05);
      hood.rotation.x = -0.22;
      headGroup.add(hood);
    } else if (hatType === 'monocle') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 5, 8), accentMat);
      ring.position.set(0.075, 0.03, 0.21);
      headGroup.add(ring);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.12, 7), cloakMat);
      cap.position.y = 0.22;
      headGroup.add(cap);
    } else if (hatType === 'crown') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.09, 6), accentMat);
      base.position.y = 0.24;
      headGroup.add(base);
    } else {
      const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.1, 7), cloakMat);
      beret.position.set(-0.04, 0.22, 0);
      beret.rotation.z = 0.22;
      headGroup.add(beret);
    }
  }

  // Dramatic close-up push-in when interrogating a suspect!
  focusSuspect(index) {
    this.selectedIndex = index;
    const slot = this.suspectSlots[index];
    if (!slot) {
      this.pullBackToWide();
      return;
    }
    const p = slot.root.position;
    // Push camera right up across the interrogation table toward their mask!
    this.desiredCamTarget.set(p.x, 2.28, p.z);
    this.desiredCamPos.set(p.x * 0.72, 2.55, p.z + 2.45);
    // Swing hanging lamp toward them
    this.lampSwing.targetX = p.x * 0.55;
    this.lampSwing.vel += (p.x > 0 ? 0.4 : -0.4);
  }

  pullBackToWide() {
    this.selectedIndex = -1;
    this.desiredCamPos.copy(this.wideCamPos);
    this.desiredCamTarget.copy(this.wideCamTarget);
    this.lampSwing.targetX = 0;
  }

  updateSuspectVisuals(idx, { cracks, fainted, twitch = 0, flash = false }) {
    const slot = this.suspectSlots[idx];
    if (!slot) return;

    if (cracks !== undefined && cracks !== slot.cracks) {
      slot.cracks = cracks;
      if (slot.maskMat.map) slot.maskMat.map.dispose();
      slot.maskMat.map = createMaskCanvasTexture(cracks);
      slot.maskMat.needsUpdate = true;

      if (cracks >= 4) {
        slot.eyeMat.emissive.setHex(0xd92626);
        slot.eyeMat.emissiveIntensity = 2.4;
      } else {
        slot.eyeMat.emissive.setHex(0x000000);
        slot.eyeMat.emissiveIntensity = 0;
      }
    }

    if (fainted !== undefined) {
      slot.fainted = fainted;
    }

    if (twitch > 0) {
      slot.shiverTimer = 0.65;
      slot.shiverAmp = twitch * 0.045;
      this.lampSwing.vel += (Math.random() > 0.5 ? 1 : -1) * twitch * 1.3;
    }

    if (flash) {
      this.flashIntensity = 1.0;
      this.shakeIntensity = 0.14;
    }
  }

  triggerVerdictSequence(accusedIdx, realCulpritIdx, isCorrect, onImpact) {
    // Pull back slightly to watch the gavel + target
    this.blackoutMode = true;
    const slot = this.suspectSlots[accusedIdx];
    if (slot) {
      const p = slot.root.position;
      this.desiredCamTarget.set(p.x * 0.45, 1.85, p.z * 0.6);
      this.desiredCamPos.set(p.x * 0.25, 2.95, 6.9);
    }

    this.gavelState = {
      active: true,
      t: 0,
      impactFired: false,
      onImpact: () => {
        this.shakeIntensity = 0.28;
        this.lampSwing.vel += 2.2;
        if (isCorrect) {
          this.shatterMask(accusedIdx);
          if (slot) slot.verdictState = 'convicted';
        } else {
          const culpritSlot = this.suspectSlots[realCulpritIdx];
          if (culpritSlot) {
            culpritSlot.verdictState = 'smirk';
            culpritSlot.eyeMat.emissive.setHex(0xd92626);
            culpritSlot.eyeMat.emissiveIntensity = 2.6;
          }
          if (slot) slot.fainted = true;
        }
        if (onImpact) onImpact();
      },
    };
  }

  shatterMask(idx) {
    const slot = this.suspectSlots[idx];
    if (!slot) return;
    slot.maskMesh.visible = false;

    const worldPos = new THREE.Vector3();
    slot.maskMesh.getWorldPosition(worldPos);

    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xe3dac9,
      roughness: 0.45,
      flatShading: true,
    });

    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.065 + Math.random() * 0.05, 0), shardMat);
      mesh.position.copy(worldPos);
      mesh.position.x += (Math.random() - 0.5) * 0.2;
      mesh.position.y += (Math.random() - 0.5) * 0.2;
      this.scene.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          1.4 + Math.random() * 2.2,
          0.6 + Math.random() * 2.4
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
      });
    }
  }

  _clearShards() {
    for (const sh of this.shards) {
      this.scene.remove(sh.mesh);
    }
    this.shards = [];
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.mouseParallax.x = this.pointer.x * 0.16;
      this.mouseParallax.y = this.pointer.y * 0.07;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const gHits = this.raycaster.intersectObjects(this.gavelHitMeshes, false);
      if (gHits.length > 0) {
        this.hoveredGavel = true;
        this.hoveredIndex = -1;
        dom.style.cursor = 'pointer';
        return;
      }
      this.hoveredGavel = false;

      const sHits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (sHits.length > 0) {
        this.hoveredIndex = sHits[0].object.userData.suspectIndex;
        dom.style.cursor = 'pointer';
      } else {
        this.hoveredIndex = -1;
        dom.style.cursor = 'default';
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      const gHits = this.raycaster.intersectObjects(this.gavelHitMeshes, false);
      if (gHits.length > 0) {
        this.onClickGavel();
        return;
      }

      const sHits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (sHits.length > 0) {
        const idx = sHits[0].object.userData.suspectIndex;
        this.focusSuspect(idx);
        this.onSelectSuspect(idx);
      } else if (this.selectedIndex !== -1) {
        this.pullBackToWide();
        this.onPullBack();
      }
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth camera + subtle parallax + shake
    const camGoal = this.desiredCamPos.clone();
    camGoal.x += this.mouseParallax.x;
    camGoal.y += this.mouseParallax.y;
    if (this.shakeIntensity > 0.002) {
      camGoal.x += (Math.random() - 0.5) * this.shakeIntensity;
      camGoal.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.03, dt);
    }
    this.camera.position.lerp(camGoal, 1 - Math.exp(-5.8 * dt));
    this.camTarget.lerp(this.desiredCamTarget, 1 - Math.exp(-6.2 * dt));
    this.camera.lookAt(this.camTarget);

    // Physical pendulum swinging lamp
    const springAcc = -4.2 * this.lampSwing.angle - 0.9 * this.lampSwing.vel;
    this.lampSwing.vel += springAcc * dt;
    this.lampSwing.angle += this.lampSwing.vel * dt;
    this.lampAnchor.rotation.z = this.lampSwing.angle + Math.sin(t * 0.9) * 0.02;
    this.lampTarget.position.x = THREE.MathUtils.lerp(this.lampTarget.position.x, this.lampSwing.targetX, dt * 4);

    // Flash decay on PRESS
    if (this.flashIntensity > 0.01) {
      this.flashIntensity *= Math.pow(0.015, dt);
    }
    const baseSpot = this.blackoutMode ? 2.5 : 32;
    this.mainSpot.intensity = baseSpot + this.flashIntensity * 45;
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, this.blackoutMode ? 0.14 : 0.72, dt * 6);

    // Flicker candles
    let litCount = 0;
    for (const c of this.candleNodes) {
      if (c.flame.visible) {
        litCount++;
        const flick = 0.88 + Math.sin(t * 14 + c.phase) * 0.14 + Math.cos(t * 23 + c.phase) * 0.08;
        c.flame.scale.set(1, flick, 1);
      }
    }
    this.deskCandleLight.intensity = litCount > 0 ? 2.4 + litCount * 0.5 + Math.sin(t * 11) * 0.25 : 0.2;

    // Animate suspects
    for (const slot of this.suspectSlots) {
      const isSelected = slot.index === this.selectedIndex;
      const isHovered = slot.index === this.hoveredIndex;

      // Breathing
      const breathSpeed = slot.cracks >= 2 ? 4.8 : 1.9;
      slot.figureGroup.position.y = 0.64 + Math.sin(t * breathSpeed + slot.phase) * 0.014;

      // Head posture
      let targetPitch = 0;
      if (slot.fainted || slot.verdictState === 'convicted') {
        targetPitch = 0.46;
      } else if (slot.verdictState === 'smirk') {
        targetPitch = -0.18;
      } else if (isSelected) {
        targetPitch = -0.04;
      }
      slot.headGroup.rotation.x = THREE.MathUtils.lerp(slot.headGroup.rotation.x, targetPitch, dt * 6);

      // Nervous shiver
      if (slot.shiverTimer > 0) {
        slot.shiverTimer = Math.max(0, slot.shiverTimer - dt);
        slot.figureGroup.position.x = Math.sin(t * 58) * slot.shiverAmp * (slot.shiverTimer / 0.65);
      } else {
        slot.figureGroup.position.x = 0;
      }

      // Spotlights
      let col = 0xffdfb0;
      let inten = isSelected ? 22 : (isHovered ? 11 : 3.0);
      if (this.blackoutMode) {
        if (slot.verdictState === 'convicted' || slot.verdictState === 'smirk' || isSelected) {
          col = 0xd92626;
          inten = 28;
        } else {
          inten = 0.4;
        }
      } else if (slot.cracks >= 4) {
        col = 0xe35454;
        inten = isSelected ? 26 : 10;
      }
      slot.spotLight.color.lerp(new THREE.Color(col), dt * 7);
      slot.spotLight.intensity = THREE.MathUtils.lerp(slot.spotLight.intensity, inten, dt * 7);
      slot.ringMat.opacity = THREE.MathUtils.lerp(slot.ringMat.opacity, isSelected ? 0.85 : (isHovered ? 0.5 : 0.14), dt * 8);
    }

    // Gavel slam animation
    if (this.gavelState.active) {
      this.gavelState.t += dt;
      const gt = this.gavelState.t;
      if (gt < 0.25) {
        const p = gt / 0.25;
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(-0.04, -1.05, p * p);
      } else if (gt < 0.34) {
        const p = (gt - 0.25) / 0.09;
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(-1.05, 0.04, p * p * p);
      } else {
        if (!this.gavelState.impactFired) {
          this.gavelState.impactFired = true;
          if (this.gavelState.onImpact) this.gavelState.onImpact();
        }
        const p = Math.min(1, (gt - 0.34) / 0.32);
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(0.04, -0.04, p);
        if (gt >= 0.7) this.gavelState.active = false;
      }
    }

    // Flying mask shards physics
    for (const sh of this.shards) {
      sh.vel.y -= 9.8 * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
      if (sh.mesh.position.y < 0.06) {
        sh.mesh.position.y = 0.06;
        sh.vel.y *= -0.35;
        sh.vel.x *= 0.72;
        sh.vel.z *= 0.72;
      }
    }

    if (this.dust) {
      this.dust.rotation.y = t * 0.015;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
