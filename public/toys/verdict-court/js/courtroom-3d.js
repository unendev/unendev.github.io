import * as THREE from '../vendor/three.module.min.js';

function createFloorTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0e1118';
  ctx.fillRect(0, 0, size, size);

  // Subtle marble / slate tiles
  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? '#121620' : '#0d1017';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  // Subtle stone grain
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(roman, seatNum) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b1610';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#c9a461';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#e5c787';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roman, 128, 52);

  ctx.fillStyle = '#a88c52';
  ctx.font = '600 22px monospace';
  ctx.fillText(`SEAT 0${seatNum}`, 128, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Courtroom3D {
  constructor(container, { onSelectSuspect } = {}) {
    this.container = container;
    this.onSelectSuspect = onSelectSuspect || (() => {});

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080a0f);
    this.scene.fog = new THREE.FogExp2(0x080a0f, 0.044);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 60);
    this.baseCamPos = new THREE.Vector3(0, 3.65, 9.15);
    this.camera.position.copy(this.baseCamPos);
    this.camTarget = new THREE.Vector3(0, 1.48, -0.6);
    this.desiredCamPos = this.baseCamPos.clone();
    this.desiredCamTarget = this.camTarget.clone();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.appendChild(this.renderer.domElement);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(0, 0);
    this.mouseParallax = { x: 0, y: 0 };

    this.suspectSlots = []; // { index, root, figureGroup, headGroup, spotLight, coneMat, ringMat, markerGroup, ... }
    this.hitMeshes = [];
    this.selectedIndex = -1;
    this.hoveredIndex = -1;
    this.shakeIntensity = 0;

    // Gavel & Scale animation state
    this.gavelState = { active: false, t: 0, impactFired: false, onImpact: null };
    this.scaleTilt = 0;
    this.scaleTargetTilt = 0;

    this.clock = new THREE.Clock();
    this._buildEnvironment();
    this._buildJudgeBench();
    this._buildDustParticles();
    this._bindEvents();
    this._animate();
  }

  _buildEnvironment() {
    // Ambient & hemisphere lighting (balanced for r170 physical lighting)
    const hemi = new THREE.HemisphereLight(0x526b9c, 0x241b12, 1.25);
    this.scene.add(hemi);

    // Warm theatrical front-key directional light for porcelain masks & brass gleams
    const keyDir = new THREE.DirectionalLight(0xffdfb0, 1.25);
    keyDir.position.set(2.5, 8.5, 6.5);
    keyDir.castShadow = true;
    keyDir.shadow.mapSize.set(1024, 1024);
    keyDir.shadow.bias = -0.0005;
    this.scene.add(keyDir);

    // Warm overhead courtroom chandelier fill
    const mainPoint = new THREE.PointLight(0xffd29d, 14, 24, 1.4);
    mainPoint.position.set(0, 7.2, 1.5);
    this.scene.add(mainPoint);

    // Cool rim backlight behind pillars
    const rimLeft = new THREE.PointLight(0x5c96db, 16, 20, 1.4);
    rimLeft.position.set(-6.5, 4.4, -5.2);
    this.scene.add(rimLeft);

    const rimRight = new THREE.PointLight(0x5c96db, 16, 20, 1.4);
    rimRight.position.set(6.5, 4.4, -5.2);
    this.scene.add(rimRight);

    // Obsidian stone floor
    const floorMat = new THREE.MeshStandardMaterial({
      map: createFloorTexture(),
      roughness: 0.42,
      metalness: 0.18,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(22, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Inlaid brass floor rings
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a461,
      roughness: 0.3,
      metalness: 0.85,
    });
    for (const r of [3.2, 5.4, 7.2]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r + 0.03, 64), brassMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.008;
      this.scene.add(ring);
    }

    // Semicircular raised witness dais
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x1b1512,
      roughness: 0.6,
      metalness: 0.12,
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.28, 48, 1, false, -Math.PI * 0.55, Math.PI * 1.1), daisMat);
    dais.position.set(0, 0.14, -0.5);
    dais.receiveShadow = true;
    this.scene.add(dais);

    // Back gothic colonnade (7 tall obsidian pillars + velvet drapes)
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x141822,
      roughness: 0.5,
      metalness: 0.22,
    });
    const drapeMat = new THREE.MeshStandardMaterial({
      color: 0x45121c,
      roughness: 0.85,
      metalness: 0.05,
    });

    const numPillars = 7;
    const arcRadius = 8.4;
    for (let i = 0; i < numPillars; i++) {
      const angle = -Math.PI * 0.44 + (i / (numPillars - 1)) * Math.PI * 0.88;
      const px = Math.sin(angle) * arcRadius;
      const pz = -Math.cos(angle) * arcRadius + 0.5;

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 9.5, 12), pillarMat);
      pillar.position.set(px, 4.75, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      // Brass capital ring
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 16), brassMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(px, 6.4, pz);
      this.scene.add(cap);

      // Velvet banner between pillars
      if (i < numPillars - 1) {
        const nextAngle = -Math.PI * 0.44 + ((i + 1) / (numPillars - 1)) * Math.PI * 0.88;
        const midAngle = (angle + nextAngle) / 2;
        const bx = Math.sin(midAngle) * (arcRadius + 0.25);
        const bz = -Math.cos(midAngle) * (arcRadius + 0.25) + 0.5;
        const banner = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.4, 0.08), drapeMat);
        banner.position.set(bx, 3.8, bz);
        banner.rotation.y = -midAngle;
        this.scene.add(banner);
      }
    }
  }

  _buildJudgeBench() {
    this.benchGroup = new THREE.Group();
    // Framed cleanly in the lower center foreground between the two HUD panels
    this.benchGroup.position.set(0, 1.12, 5.25);

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x301d12,
      roughness: 0.44,
      metalness: 0.1,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe0b96e,
      roughness: 0.24,
      metalness: 0.85,
    });

    // Dedicated warm desk lamp over the Judge's Bench so scale & gavel gleam
    const deskLight = new THREE.PointLight(0xffd28c, 8.5, 6.5, 1.5);
    deskLight.position.set(0, 1.65, 0.35);
    this.benchGroup.add(deskLight);

    // Main mahogany desk surface
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.55), woodMat);
    deskTop.receiveShadow = true;
    this.benchGroup.add(deskTop);

    // Brass trim along desk front edge
    const trim = new THREE.Mesh(new THREE.BoxGeometry(5.64, 0.04, 0.06), brassMat);
    trim.position.set(0, 0.06, -0.76);
    this.benchGroup.add(trim);

    // === 3D Brass Justice Scale (left-center of Judge's Bench) ===
    const scaleRoot = new THREE.Group();
    scaleRoot.position.set(-1.05, 0.07, -0.15);
    scaleRoot.rotation.y = 0.22;

    const scaleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.07, 20), brassMat);
    scaleBase.position.y = 0.035;
    scaleRoot.add(scaleBase);

    const scaleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.72, 12), brassMat);
    scaleStem.position.y = 0.4;
    scaleRoot.add(scaleStem);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), brassMat);
    finial.position.y = 0.78;
    scaleRoot.add(finial);

    // Pivoting beam
    this.scaleBeam = new THREE.Group();
    this.scaleBeam.position.y = 0.72;
    const beamBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 10), brassMat);
    beamBar.rotation.z = Math.PI / 2;
    this.scaleBeam.add(beamBar);

    this.leftPanGroup = this._createScalePan(brassMat);
    this.leftPanGroup.position.set(-0.4, 0, 0);
    this.scaleBeam.add(this.leftPanGroup);

    this.rightPanGroup = this._createScalePan(brassMat);
    this.rightPanGroup.position.set(0.4, 0, 0);
    this.scaleBeam.add(this.rightPanGroup);

    scaleRoot.add(this.scaleBeam);
    this.benchGroup.add(scaleRoot);

    // === 3D Judge's Gavel & Sound Block (right-center of Judge's Bench) ===
    const gavelZone = new THREE.Group();
    gavelZone.position.set(1.0, 0.07, -0.1);
    gavelZone.rotation.y = -0.26;

    // Sound block
    const block = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 24), woodMat);
    block.position.set(0, 0.05, 0);
    block.receiveShadow = true;
    gavelZone.add(block);

    const blockRim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.015, 8, 24), brassMat);
    blockRim.rotation.x = Math.PI / 2;
    blockRim.position.y = 0.095;
    gavelZone.add(blockRim);

    // Gavel pivot (rotates around handle base)
    this.gavelPivot = new THREE.Group();
    this.gavelPivot.position.set(0.56, 0.14, 0.06);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.62, 12), woodMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.28, 0, 0);
    this.gavelPivot.add(handle);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.28, 16), woodMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(-0.56, 0, 0);
    this.gavelPivot.add(head);

    for (const zOff of [-0.09, 0.09]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.077, 0.01, 8, 18), brassMat);
      band.position.set(-0.56, 0, zOff);
      this.gavelPivot.add(band);
    }

    // Rest angle
    this.gavelPivot.rotation.z = -0.05;
    gavelZone.add(this.gavelPivot);

    // Impact shockwave ring (hidden until slam)
    this.shockRingMat = new THREE.MeshBasicMaterial({
      color: 0xe5c17b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.shockRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.32, 32), this.shockRingMat);
    this.shockRing.rotation.x = -Math.PI / 2;
    this.shockRing.position.set(0, 0.11, 0);
    gavelZone.add(this.shockRing);

    this.benchGroup.add(gavelZone);
    this.scene.add(this.benchGroup);
  }

  _createScalePan(brassMat) {
    const g = new THREE.Group();
    // 3 thin chains
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 6), brassMat);
      chain.position.set(Math.cos(a) * 0.06, -0.17, Math.sin(a) * 0.06);
      chain.rotation.z = Math.cos(a) * 0.32;
      chain.rotation.x = -Math.sin(a) * 0.32;
      g.add(chain);
    }
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.035, 18), brassMat);
    pan.position.y = -0.34;
    g.add(pan);
    return g;
  }

  _buildDustParticles() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 13;
      positions[i * 3 + 1] = 0.5 + Math.random() * 6.5;
      positions[i * 3 + 2] = -6 + Math.random() * 11;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xe8d4a2,
      size: 0.045,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  // Load / rebuild the 4 3D suspects for a new case
  loadSuspects(suspects) {
    // Clear previous slots
    for (const slot of this.suspectSlots) {
      this.scene.remove(slot.root);
      this.scene.remove(slot.spotLight);
      this.scene.remove(slot.spotTarget);
    }
    this.suspectSlots = [];
    this.hitMeshes = [];
    this.selectedIndex = -1;
    this.hoveredIndex = -1;

    const arcR = 4.25;
    const angles = [-0.47, -0.16, 0.16, 0.47];

    suspects.forEach((s, idx) => {
      const angle = angles[idx];
      const sx = Math.sin(angle) * arcR;
      const sz = -Math.cos(angle) * arcR + 1.55;

      const root = new THREE.Group();
      root.position.set(sx, 0.28, sz);
      root.rotation.y = -angle * 0.72; // Face toward judge's bench

      // Marble pedestal
      const pedMat = new THREE.MeshStandardMaterial({
        color: 0x1c212e,
        roughness: 0.45,
        metalness: 0.22,
      });
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.68, 24), pedMat);
      ped.position.y = 0.34;
      ped.castShadow = true;
      ped.receiveShadow = true;
      ped.userData.suspectIndex = idx;
      root.add(ped);
      this.hitMeshes.push(ped);

      // Illuminated selection ring around pedestal top
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xc9a461,
        transparent: true,
        opacity: 0.22,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.025, 8, 32), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.69;
      root.add(ring);

      // Front brass Roman numeral plaque
      const plaqueMat = new THREE.MeshStandardMaterial({
        map: createPlaqueTexture(s.roman, idx + 1),
        roughness: 0.35,
        metalness: 0.5,
      });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.27), plaqueMat);
      plaque.position.set(0, 0.36, 0.68);
      root.add(plaque);

      // Stylized Porcelain-Mask Figurine
      const figureGroup = new THREE.Group();
      figureGroup.position.y = 0.68;

      const cloakMat = new THREE.MeshStandardMaterial({
        color: s.cloakColor,
        roughness: 0.65,
        metalness: 0.1,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: s.accentColor,
        roughness: 0.35,
        metalness: 0.65,
      });
      const maskMat = new THREE.MeshStandardMaterial({
        color: 0xeae2d3,
        roughness: 0.32,
        metalness: 0.08,
      });

      // Cloak body (Lathe silhouette)
      const lathePts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.42, 0),
        new THREE.Vector2(0.37, 0.45),
        new THREE.Vector2(0.28, 1.05),
        new THREE.Vector2(0.34, 1.32),
        new THREE.Vector2(0.18, 1.46),
        new THREE.Vector2(0.12, 1.52),
      ];
      const cloak = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 20), cloakMat);
      cloak.castShadow = true;
      cloak.receiveShadow = true;
      cloak.userData.suspectIndex = idx;
      figureGroup.add(cloak);
      this.hitMeshes.push(cloak);

      // Brass shoulder mantle / collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20), accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.44;
      figureGroup.add(collar);

      // Chest medallion
      const medal = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), accentMat);
      medal.position.set(0, 1.24, 0.3);
      figureGroup.add(medal);

      // Head & Mask Group
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.72, 0);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 18), maskMat);
      head.scale.set(0.92, 1.12, 0.96);
      head.castShadow = true;
      head.userData.suspectIndex = idx;
      headGroup.add(head);
      this.hitMeshes.push(head);

      // Sculpted dark eye recesses on mask
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.2, metalness: 0.4 });
      for (const ex of [-0.072, 0.072]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), eyeMat);
        eye.scale.set(1.2, 0.72, 0.5);
        eye.position.set(ex, 0.02, 0.185);
        headGroup.add(eye);
      }

      // Archetype headgear
      this._attachHeadgear(headGroup, s.hat, cloakMat, accentMat);

      figureGroup.add(headGroup);
      root.add(figureGroup);

      // Floating 3D Status Marker above head (for player tagging: cleared / suspect)
      const markerGroup = new THREE.Group();
      markerGroup.position.set(0, 2.98, 0);
      markerGroup.visible = false;

      const markerMat = new THREE.MeshStandardMaterial({
        color: 0xc9a461,
        emissive: 0xc9a461,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.7,
      });
      const markerMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), markerMat);
      markerGroup.add(markerMesh);
      root.add(markerGroup);

      // Translucent volumetric spotlight cone
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xffd79b,
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.6, 24, 1, true), coneMat);
      cone.position.set(0, 3.4, 0);
      root.add(cone);

      this.scene.add(root);

      // Real SpotLight above this suspect
      const spotTarget = new THREE.Object3D();
      spotTarget.position.set(sx, 1.6, sz);
      this.scene.add(spotTarget);

      const spotLight = new THREE.SpotLight(0xffd79b, 0.9, 14, Math.PI / 6.5, 0.55, 1.2);
      spotLight.position.set(sx, 6.4, sz + 0.35);
      spotLight.target = spotTarget;
      spotLight.castShadow = true;
      this.scene.add(spotLight);

      this.suspectSlots.push({
        index: idx,
        root,
        figureGroup,
        headGroup,
        spotLight,
        spotTarget,
        coneMat,
        ringMat,
        markerGroup,
        markerMat,
        markerMesh,
        shiverTimer: 0,
        verdictState: 'none', // 'none' | 'convicted' | 'cleared_final'
        playerMark: 'none',
        phaseOffset: idx * 1.37,
      });
    });

    this.selectSuspect(0);
  }

  _attachHeadgear(headGroup, hatType, cloakMat, accentMat) {
    if (hatType === 'tophat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 20), cloakMat);
      brim.position.y = 0.19;
      headGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.34, 18), cloakMat);
      crown.position.y = 0.36;
      headGroup.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.055, 18), accentMat);
      band.position.y = 0.23;
      headGroup.add(band);
    } else if (hatType === 'widebrim') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.025, 24), cloakMat);
      brim.position.y = 0.17;
      brim.rotation.z = 0.12;
      headGroup.add(brim);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), cloakMat);
      dome.position.y = 0.17;
      headGroup.add(dome);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.26, 8), accentMat);
      pin.position.set(0.18, 0.28, 0.06);
      pin.rotation.z = -0.5;
      headGroup.add(pin);
    } else if (hatType === 'hood') {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.56, 16), cloakMat);
      hood.position.set(0, 0.18, -0.05);
      hood.rotation.x = -0.22;
      headGroup.add(hood);
    } else if (hatType === 'monocle') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 8, 18), accentMat);
      ring.position.set(0.075, 0.02, 0.205);
      headGroup.add(ring);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.12, 16), cloakMat);
      cap.position.y = 0.2;
      headGroup.add(cap);
    } else if (hatType === 'crown') {
      const base = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 8, 20), accentMat);
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.21;
      headGroup.add(base);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 6), accentMat);
        spike.position.set(Math.sin(a) * 0.18, 0.28, Math.cos(a) * 0.18);
        headGroup.add(spike);
      }
    } else {
      // beret
      const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.11, 20), cloakMat);
      beret.position.set(-0.04, 0.21, 0);
      beret.rotation.z = 0.22;
      headGroup.add(beret);
    }
  }

  selectSuspect(index) {
    this.selectedIndex = index;
    const slot = this.suspectSlots[index];
    if (slot) {
      const pos = slot.root.position;
      this.desiredCamTarget.set(pos.x * 0.22, 1.48, -0.55);
      this.desiredCamPos.set(pos.x * 0.14, 3.62, 8.95);
    } else {
      this.desiredCamTarget.set(0, 1.48, -0.6);
      this.desiredCamPos.copy(this.baseCamPos);
    }
  }

  setSuspectMark(index, mark) {
    const slot = this.suspectSlots[index];
    if (!slot) return;
    slot.playerMark = mark;
    if (mark === 'cleared') {
      slot.markerGroup.visible = true;
      slot.markerMat.color.setHex(0x4cb5ab);
      slot.markerMat.emissive.setHex(0x2a7a72);
    } else if (mark === 'suspect') {
      slot.markerGroup.visible = true;
      slot.markerMat.color.setHex(0xd94b4b);
      slot.markerMat.emissive.setHex(0xa82020);
    } else {
      slot.markerGroup.visible = false;
    }
  }

  triggerCrossExamineAnim(index) {
    const slot = this.suspectSlots[index];
    if (slot) {
      slot.shiverTimer = 0.75;
    }
    this.scaleTargetTilt = (Math.random() - 0.5) * 0.28;
  }

  setCredibilityTilt(cred, maxCred) {
    const ratio = maxCred > 0 ? (cred / maxCred) : 0;
    // Lower credibility tips the scale ominously
    this.scaleTargetTilt = (1 - ratio) * 0.38;
  }

  triggerGavelSlam(accusedIndex, isCorrect, onImpact) {
    this.gavelState = {
      active: true,
      t: 0,
      impactFired: false,
      onImpact: () => {
        this.shakeIntensity = 0.22;
        const slot = this.suspectSlots[accusedIndex];
        if (slot) {
          slot.verdictState = isCorrect ? 'convicted' : 'wrong';
          slot.shiverTimer = 1.1;
        }
        this.scaleTargetTilt = isCorrect ? -0.32 : 0.44;
        if (onImpact) onImpact();
      },
    };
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
      this.mouseParallax.x = this.pointer.x * 0.26;
      this.mouseParallax.y = this.pointer.y * 0.1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        this.hoveredIndex = hits[0].object.userData.suspectIndex;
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
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.suspectIndex;
        this.selectSuspect(idx);
        this.onSelectSuspect(idx);
      }
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Smooth camera movement + parallax + screen shake
    const targetPos = this.desiredCamPos.clone();
    targetPos.x += this.mouseParallax.x;
    targetPos.y += this.mouseParallax.y;

    if (this.shakeIntensity > 0.001) {
      targetPos.x += (Math.random() - 0.5) * this.shakeIntensity;
      targetPos.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.04, dt);
    }

    this.camera.position.lerp(targetPos, 1 - Math.exp(-5.5 * dt));
    this.camTarget.lerp(this.desiredCamTarget, 1 - Math.exp(-6.0 * dt));
    this.camera.lookAt(this.camTarget);

    // Animate suspects
    for (const slot of this.suspectSlots) {
      const isSelected = slot.index === this.selectedIndex;
      const isHovered = slot.index === this.hoveredIndex;

      // Subtle breathing
      const breath = Math.sin(elapsed * 2.1 + slot.phaseOffset) * 0.014;
      slot.figureGroup.position.y = 0.68 + breath;

      // Head rotation & shiver
      if (slot.verdictState === 'convicted') {
        slot.headGroup.rotation.x = THREE.MathUtils.lerp(slot.headGroup.rotation.x, 0.42, dt * 6);
      } else {
        slot.headGroup.rotation.x = THREE.MathUtils.lerp(slot.headGroup.rotation.x, isSelected ? -0.05 : 0.02, dt * 5);
      }

      if (slot.shiverTimer > 0) {
        slot.shiverTimer = Math.max(0, slot.shiverTimer - dt);
        slot.figureGroup.position.x = Math.sin(elapsed * 48) * 0.032 * (slot.shiverTimer / 0.75);
      } else {
        slot.figureGroup.position.x = 0;
      }

      // Spotlight color & intensity
      let targetColor = 0xffd79b;
      let targetIntensity = isSelected ? 18.0 : (isHovered ? 9.5 : 3.2);
      let targetConeOp = isSelected ? 0.075 : (isHovered ? 0.042 : 0.015);

      if (slot.verdictState === 'convicted') {
        targetColor = 0xff3232;
        targetIntensity = 24.0;
        targetConeOp = 0.14;
      } else if (slot.playerMark === 'cleared') {
        targetColor = 0x5cc4b8;
        if (!isSelected) targetIntensity = 2.6;
      } else if (slot.playerMark === 'suspect') {
        targetColor = 0xe86b4a;
      }

      slot.spotLight.color.lerp(new THREE.Color(targetColor), dt * 7);
      slot.spotLight.intensity = THREE.MathUtils.lerp(slot.spotLight.intensity, targetIntensity, dt * 7);
      slot.coneMat.color.copy(slot.spotLight.color);
      slot.coneMat.opacity = THREE.MathUtils.lerp(slot.coneMat.opacity, targetConeOp, dt * 7);

      slot.ringMat.color.copy(slot.spotLight.color);
      slot.ringMat.opacity = THREE.MathUtils.lerp(slot.ringMat.opacity, isSelected ? 0.92 : (isHovered ? 0.6 : 0.2), dt * 8);

      // Floating status marker spin
      if (slot.markerGroup.visible) {
        slot.markerMesh.rotation.y = elapsed * 2.2;
        slot.markerGroup.position.y = 2.95 + Math.sin(elapsed * 3.0 + slot.phaseOffset) * 0.07;
      }
    }

    // Animate Brass Justice Scale
    const sway = Math.sin(elapsed * 1.4) * 0.035;
    this.scaleTilt = THREE.MathUtils.lerp(this.scaleTilt, this.scaleTargetTilt + sway, dt * 3.2);
    this.scaleBeam.rotation.z = this.scaleTilt;
    this.leftPanGroup.rotation.z = -this.scaleTilt;
    this.rightPanGroup.rotation.z = -this.scaleTilt;

    // Animate Gavel Slam
    if (this.gavelState.active) {
      this.gavelState.t += dt;
      const t = this.gavelState.t;
      if (t < 0.24) {
        // Wind up lift
        const p = t / 0.24;
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(-0.05, -0.95, p * p);
      } else if (t < 0.34) {
        // Fast slam down
        const p = (t - 0.24) / 0.1;
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(-0.95, 0.02, p * p * p);
      } else {
        if (!this.gavelState.impactFired) {
          this.gavelState.impactFired = true;
          this.shockRing.scale.set(1, 1, 1);
          this.shockRingMat.opacity = 0.85;
          if (this.gavelState.onImpact) this.gavelState.onImpact();
        }
        // Recoil settle
        const p = Math.min(1, (t - 0.34) / 0.35);
        this.gavelPivot.rotation.z = THREE.MathUtils.lerp(0.02, -0.05, p) - Math.sin(p * Math.PI) * 0.12 * (1 - p);
        if (t >= 0.72) {
          this.gavelState.active = false;
        }
      }
    }

    if (this.shockRingMat.opacity > 0.01) {
      this.shockRing.scale.multiplyScalar(1 + dt * 6.5);
      this.shockRingMat.opacity *= Math.pow(0.02, dt);
    }

    // Drift dust motes
    if (this.dustPoints) {
      this.dustPoints.rotation.y = elapsed * 0.018;
      this.dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.12;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
