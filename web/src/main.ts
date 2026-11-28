import * as THREE from 'three';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root not found');

document.body.style.cssText =
  'margin:0;overflow:hidden;background:#101923;color:white;font-family:Arial,sans-serif';

app.innerHTML = `
  <div id="ui">
    <div id="brand">BEYOND THE HORIZONS</div>
    <div id="status">LOADING WORLD...</div>
    <button id="settings-toggle">GRAPHICS SETTINGS</button>
    <button id="heightmap-button">IMPORT HEIGHTMAP</button>
    <input id="heightmap-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <label id="heightmap-scale-label">Maximum elevation
      <input id="heightmap-scale" type="number" min="8" max="59" step="1" value="56">
    </label>
    <div id="map-status">HEIGHTMAP NOT IMPORTED — PROCEDURAL PREVIEW</div>
    <section id="settings-panel">
      <div class="settings-title">GRAPHICS SETTINGS</div>
      <label class="setting-row"><span>Render distance <strong id="distance-value">5 × 5 (25 chunks)</strong></span><input id="render-distance" type="range" min="1" max="8" step="1" value="2"></label>
      <label class="setting-row"><span>Automatic performance adjustment</span><input id="auto-adjust" type="checkbox"></label>
      <label class="setting-row"><span>Render resolution</span><select id="terrain-quality"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
      <label class="setting-row"><span>Shadows</span><select id="shadow-quality"><option value="off">Off</option><option value="low">Low</option><option value="high" selected>High</option></select></label>
      <div id="performance-readout">Performance: measuring...</div>
    </section>
    <div id="controls">WASD: MOVE &nbsp; SPACE: JUMP &nbsp; SHIFT: SPRINT<br>F: TOGGLE FLIGHT &nbsp; SPACE: RISE &nbsp; SHIFT: DESCEND &nbsp; CLICK: CAPTURE MOUSE &nbsp; ESC: RELEASE</div>
    <div id="flight-indicator">FREE FLIGHT ACTIVE</div>
    <div id="crosshair">+</div>
    <div id="hint">CLICK TO PLAY</div>
  </div>
  <div id="viewport"></div>
`;

const style = document.createElement('style');
style.textContent = `
  #ui { position:fixed;inset:0;z-index:2;pointer-events:none; }
  #brand { position:absolute;top:24px;left:28px;font-size:22px;font-weight:800;letter-spacing:3px; }
  #brand span { color:#75bd58; }
  #status { position:absolute;top:62px;left:30px;color:#a8b8c8;font-size:11px;letter-spacing:2px; }
  #settings-toggle { position:absolute;top:92px;left:218px;pointer-events:auto;background:#263b4d;color:white;border:1px solid #536b7d;padding:10px 14px;cursor:pointer;font-size:11px;letter-spacing:1px; }
  #heightmap-button { position:absolute;top:92px;left:28px;pointer-events:auto;background:#31503c;color:white;border:1px solid #75a86b;padding:10px 14px;cursor:pointer;font-size:11px;letter-spacing:1px; }
  #heightmap-scale-label { position:absolute;top:140px;left:28px;display:flex;align-items:center;gap:8px;color:#c7d5df;font-size:11px;pointer-events:auto;background:rgba(13,24,34,.88);padding:8px 10px;border-radius:3px; }
  #heightmap-scale { width:52px;background:#1b2b38;color:white;border:1px solid #536b7d;padding:4px; }
  #map-status { position:absolute;top:184px;left:28px;max-width:300px;color:#a8b8c8;font-size:10px;letter-spacing:1px;text-shadow:0 1px 3px #000; }
  #settings-panel { display:none;position:absolute;top:132px;left:218px;width:300px;box-sizing:border-box;padding:16px;background:rgba(13,24,34,.96);border:1px solid #536b7d;border-radius:5px;pointer-events:auto;box-shadow:0 8px 28px rgba(0,0,0,.35); }
  #settings-panel.open { display:block; }
  .settings-title { font-size:12px;font-weight:800;letter-spacing:2px;margin-bottom:14px;color:#a9c9d9; }
  .setting-row { display:flex;flex-direction:column;gap:7px;margin:12px 0;font-size:12px;color:#d5e0e8; }
  .setting-row strong { display:block;color:#8fce79;font-size:11px;margin-top:4px; }
  .setting-row input[type=range] { width:100%;accent-color:#75bd58; }
  .setting-row input[type=checkbox] { accent-color:#75bd58;align-self:flex-start; }
  .setting-row select { width:100%;background:#1b2b38;color:white;border:1px solid #536b7d;padding:7px;border-radius:3px; }
  #performance-readout { border-top:1px solid #344958;padding-top:10px;margin-top:14px;font-size:11px;color:#9eabb8; }
  #controls { position:absolute;bottom:24px;left:28px;color:#9eabb8;font-size:11px;letter-spacing:1px;line-height:1.8; }
  #flight-indicator { display:none;position:absolute;top:24px;right:28px;padding:9px 13px;background:rgba(32,75,54,.9);border:1px solid #75bd58;color:#d9f4d0;font-size:11px;font-weight:700;letter-spacing:2px; }
  #crosshair { position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:24px;color:white;text-shadow:0 1px 4px black; }
  #hint { position:absolute;top:calc(50% + 28px);left:50%;transform:translateX(-50%);font-size:11px;letter-spacing:2px;color:#d5e0e8;text-shadow:0 1px 4px black; }
  #viewport { position:fixed;inset:0; }
  canvas { display:block;width:100%;height:100%; }
`;
document.head.appendChild(style);

const status = document.querySelector<HTMLDivElement>('#status')!;
const viewport = document.querySelector<HTMLDivElement>('#viewport')!;
const hint = document.querySelector<HTMLDivElement>('#hint')!;
const flightIndicator = document.querySelector<HTMLDivElement>('#flight-indicator')!;
const settingsToggle = document.querySelector<HTMLButtonElement>('#settings-toggle')!;
const settingsPanel = document.querySelector<HTMLElement>('#settings-panel')!;
const renderDistanceInput = document.querySelector<HTMLInputElement>('#render-distance')!;
const distanceValue = document.querySelector<HTMLElement>('#distance-value')!;
const autoAdjustInput = document.querySelector<HTMLInputElement>('#auto-adjust')!;
const terrainQualityInput = document.querySelector<HTMLSelectElement>('#terrain-quality')!;
const shadowQualityInput = document.querySelector<HTMLSelectElement>('#shadow-quality')!;
const performanceReadout = document.querySelector<HTMLElement>('#performance-readout')!;
const heightmapButton = document.querySelector<HTMLButtonElement>('#heightmap-button')!;
const heightmapFileInput = document.querySelector<HTMLInputElement>('#heightmap-file')!;
const heightmapScaleInput = document.querySelector<HTMLInputElement>('#heightmap-scale')!;
const mapStatus = document.querySelector<HTMLElement>('#map-status')!;

settingsToggle.addEventListener('click', () => settingsPanel.classList.toggle('open'));

async function initialize() {
  try {
    const engineUrl = new URL('/assets/voxel-engine.js', window.location.origin).href;
    const { default: createVoxelEngine } =
      await import(/* @vite-ignore */ engineUrl);

    const engine = await createVoxelEngine();

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      75, window.innerWidth / window.innerHeight, 0.1, 1000
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    // Enable real-time shadow rendering.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    let terrainQuality: 'low' | 'medium' | 'high' = 'medium';
    let shadowQuality: 'off' | 'low' | 'high' = 'high';

    function applyTerrainQuality() {
      const scale = terrainQuality === 'low' ? 0.7
        : terrainQuality === 'high' ? 1.0 : 0.85;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio * scale, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
    }

    function applyShadowQuality() {
      sunlight.castShadow = shadowQuality !== 'off';
      renderer.shadowMap.enabled = shadowQuality !== 'off';
      const resolution = shadowQuality === 'high' ? 2048
        : shadowQuality === 'low' ? 768 : 512;
      sunlight.shadow.map?.dispose();
      sunlight.shadow.map = null;
      sunlight.shadow.mapSize.set(resolution, resolution);
      renderer.shadowMap.needsUpdate = true;
    }

    viewport.appendChild(renderer.domElement);

    // --------------------------------------------------
    // WORLD DIMENSIONS
    // --------------------------------------------------

    const CHUNK_SIZE = engine.VoxelChunk.size();
    let renderDistance = 2;
    const WORLD_SIZE = CHUNK_SIZE * (renderDistance * 2 + 1);

    const WORLD_DETAIL_VARIATION = 12345;
    let activeMapWidth = Number.POSITIVE_INFINITY;
    let activeMapDepth = Number.POSITIVE_INFINITY;

    const worldCenter = new THREE.Vector3(
      WORLD_SIZE / 2,
      0,
      WORLD_SIZE / 2
    );

    // --------------------------------------------------
    // DYNAMIC SKY DOME
    // --------------------------------------------------

    const skyUniforms = {
      topColor: { value: new THREE.Color(0x347eb9) },
      horizonColor: { value: new THREE.Color(0xa4d7ef) },
      sunDirection: { value: new THREE.Vector3(1, 1, 0) },
      daylight: { value: 1.0 }
    };

    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDirection;

        void main() {
          vDirection = position;
          gl_Position = projectionMatrix *
            modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDirection;
        uniform float daylight;

        varying vec3 vDirection;

        void main() {
          vec3 direction = normalize(vDirection);

          float height = direction.y;
          float gradient = smoothstep(-0.15, 0.8, height);

          vec3 daySky = mix(
            horizonColor,
            topColor,
            gradient
          );

          vec3 nightSky = mix(
            vec3(0.012, 0.020, 0.055),
            vec3(0.035, 0.055, 0.12),
            gradient
          );

          vec3 sky = mix(nightSky, daySky, daylight);

          float sunDot = max(
            dot(direction, normalize(sunDirection)),
            0.0
          );

          float glow = pow(sunDot, 8.0) * 0.25
                     + pow(sunDot, 80.0) * 0.8;

          sky += vec3(1.0, 0.72, 0.42) * glow * daylight;

          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(500, 32, 20),
      skyMaterial
    );

    sky.frustumCulled = false;
    scene.add(sky);

    // --------------------------------------------------
    // SUN AND LIGHTING
    // --------------------------------------------------

    const sunlight = new THREE.DirectionalLight(0xffe5bd, 3);

    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -75;
    sunlight.shadow.camera.right = 75;
    sunlight.shadow.camera.top = 75;
    sunlight.shadow.camera.bottom = -75;
    sunlight.shadow.camera.near = 1;
    sunlight.shadow.camera.far = 300;
    sunlight.shadow.bias = -0.0002;
    sunlight.shadow.normalBias = 0.03;
    sunlight.shadow.radius = 4;

    sunlight.target.position.copy(worldCenter);
    scene.add(sunlight);
    scene.add(sunlight.target);

    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.5, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffedc2 })
    );

    scene.add(sunMesh);

    // Soft atmospheric glow surrounding the sun.
    const sunGlowCanvas = document.createElement('canvas');
    sunGlowCanvas.width = 128;
    sunGlowCanvas.height = 128;

    const sunGlowContext = sunGlowCanvas.getContext('2d');
    if (!sunGlowContext) throw new Error('Could not create sun glow');

    const sunGradient = sunGlowContext.createRadialGradient(
      64, 64, 3, 64, 64, 64
    );

    sunGradient.addColorStop(0, 'rgba(255,245,215,0.9)');
    sunGradient.addColorStop(0.18, 'rgba(255,225,170,0.45)');
    sunGradient.addColorStop(0.5, 'rgba(255,210,150,0.12)');
    sunGradient.addColorStop(1, 'rgba(255,210,150,0)');

    sunGlowContext.fillStyle = sunGradient;
    sunGlowContext.fillRect(0, 0, 128, 128);

    const sunGlowTexture = new THREE.CanvasTexture(sunGlowCanvas);
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunGlowTexture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );

    sunHalo.scale.set(38, 38, 1);
    scene.add(sunHalo);

    const hemisphere = new THREE.HemisphereLight(
      0xc9dcff,
      0x463b2b,
      1.5
    );

    scene.add(hemisphere);

    const sunDirection = new THREE.Vector3();

    // --------------------------------------------------
    // TERRAIN
    // --------------------------------------------------

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const vegetationGroup = new THREE.Group();
    scene.add(vegetationGroup);

    // --------------------------------------------------
    // --------------------------------------------------
    // PROCEDURAL ATMOSPHERIC CLOUDS
    // --------------------------------------------------

    interface Cloud {
      mesh: THREE.Mesh;
      baseX: number;
      baseZ: number;
      altitude: number;
      speed: number;
      phase: number;
      radiusX: number;
    }

    let cloudRandomState = 87123;

    function cloudRandom(): number {
      cloudRandomState =
        (Math.imul(cloudRandomState, 1664525) + 1013904223) >>> 0;

      return cloudRandomState / 4294967295;
    }

    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xf3f5f8,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide
    });

    // Creates one continuous cloud volume.
    // The upper surface has broad natural variations rather than
    // being assembled from separate spheres.
    function createCloudGeometry(seed: number): THREE.BufferGeometry {
      const positions: number[] = [];
      const indices: number[] = [];

      const segments = 48;
      const rings = 18;

      const radiusX = 9 + cloudRandom() * 6;
      const radiusZ = 6 + cloudRandom() * 4;

      const phaseA = seed * 2.17;
      const phaseB = seed * 4.31;
      const phaseC = seed * 6.73;

      function boundary(theta: number): number {
        return 1
          + 0.075 * Math.sin(theta * 3 + phaseA)
          + 0.045 * Math.sin(theta * 5 + phaseB)
          + 0.025 * Math.cos(theta * 2 + phaseC);
      }

      // Top center.
      positions.push(0, 3.95, 0);

      // Upper surface rings.
      for (let ring = 1; ring <= rings; ring++) {
        const r = ring / rings;

        for (let segment = 0; segment < segments; segment++) {
          const theta = segment / segments * Math.PI * 2;
          const edge = boundary(theta);

          const x = Math.cos(theta) * r * radiusX * edge;
          const z = Math.sin(theta) * r * radiusZ * edge;

          const dome = Math.pow(
            Math.max(0, 1 - r * r),
            0.62
          );

          const broadVariation =
            0.94
            + 0.035 * Math.sin(theta * 3 + phaseA)
            + 0.025 * Math.cos(theta * 5 + phaseB);

          const y = 0.55 + 3.4 * dome * broadVariation;

          positions.push(x, y, z);
        }
      }

      // Bottom center and underside rings.
      const bottomCenter = positions.length / 3;
      positions.push(0, 0.08, 0);

      for (let ring = 1; ring <= rings; ring++) {
        const r = ring / rings;

        for (let segment = 0; segment < segments; segment++) {
          const theta = segment / segments * Math.PI * 2;
          const edge = boundary(theta);

          const x = Math.cos(theta) * r * radiusX * edge;
          const z = Math.sin(theta) * r * radiusZ * edge;

          const y = 0.08
            + 0.045 * Math.sin(theta * 3 + phaseB) * r;

          positions.push(x, y, z);
        }
      }

      function topIndex(ring: number, segment: number): number {
        return 1 + (ring - 1) * segments + segment % segments;
      }

      function bottomIndex(ring: number, segment: number): number {
        return bottomCenter + 1
          + (ring - 1) * segments + segment % segments;
      }

      // Upper dome.
      for (let segment = 0; segment < segments; segment++) {
        indices.push(
          0,
          topIndex(1, segment + 1),
          topIndex(1, segment)
        );
      }

      for (let ring = 1; ring < rings; ring++) {
        for (let segment = 0; segment < segments; segment++) {
          const a = topIndex(ring, segment);
          const b = topIndex(ring + 1, segment);
          const c = topIndex(ring, segment + 1);
          const d = topIndex(ring + 1, segment + 1);

          indices.push(a, c, b, c, d, b);
        }
      }

      // Flat underside.
      for (let segment = 0; segment < segments; segment++) {
        indices.push(
          bottomCenter,
          bottomIndex(1, segment),
          bottomIndex(1, segment + 1)
        );
      }

      for (let ring = 1; ring < rings; ring++) {
        for (let segment = 0; segment < segments; segment++) {
          const a = bottomIndex(ring, segment);
          const b = bottomIndex(ring + 1, segment);
          const c = bottomIndex(ring, segment + 1);
          const d = bottomIndex(ring + 1, segment + 1);

          indices.push(a, b, c, c, b, d);
        }
      }

      // Connect the top and underside around the outer edge.
      for (let segment = 0; segment < segments; segment++) {
        const topA = topIndex(rings, segment);
        const topB = topIndex(rings, segment + 1);
        const bottomA = bottomIndex(rings, segment);
        const bottomB = bottomIndex(rings, segment + 1);

        indices.push(
          topA, bottomA, topB,
          topB, bottomA, bottomB
        );
      }

      const geometry = new THREE.BufferGeometry();

      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3)
      );

      geometry.setIndex(indices);
      geometry.computeVertexNormals();

      return geometry;
    }

    const cloudObjects: Cloud[] = [];

    for (let i = 0; i < 14; i++) {
      const geometry = createCloudGeometry(i + 1);

      const mesh = new THREE.Mesh(geometry, cloudMaterial);

      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      scene.add(mesh);

      cloudObjects.push({
        mesh,
        baseX: 40 + (cloudRandom() - 0.5) * WORLD_SIZE,
        baseZ: 40 + (cloudRandom() - 0.5) * WORLD_SIZE,
        altitude: 39 + cloudRandom() * 9,
        speed: 0.25 + cloudRandom() * 0.4,
        phase: cloudRandom() * Math.PI * 2,
        radiusX: 9
      });
    }

    function updateClouds(elapsed: number) {
      for (const cloud of cloudObjects) {
        // Clouds live in world space; camera/player movement must not carry them.
        const x = cloud.baseX + elapsed * cloud.speed;

        const z = cloud.baseZ
          + Math.sin(elapsed * 0.08 + cloud.phase) * 1.8;

        const y = cloud.altitude
          + Math.sin(elapsed * 0.12 + cloud.phase) * 0.25;

        cloud.mesh.position.set(x, y, z);
      }
    }

    // PLAYER
    // --------------------------------------------------

    const player = {
      position: new THREE.Vector3(40, 20, 40),
      velocityY: 0,
      height: 1.8,
      radius: 0.3,
      grounded: false
    };

    let yaw = 0;
    let pitch = 0;
    let flying = false;

    const keys = new Set<string>();
    const clock = new THREE.Clock();

    const GRAVITY = 24;
    const JUMP_SPEED = 9;
    const WALK_SPEED = 6;
    const SPRINT_SPEED = 10;

    // --------------------------------------------------
    // TERRAIN HEIGHT
    // The C++ engine is the single source of truth.
    // Coordinates are floored to match the voxel columns.

    function getTerrainHeight(x: number, z: number): number {
      return engine.VoxelChunk.terrainHeightAt(x, z);
    }

    // --------------------------------------------------
    // PROCEDURAL VEGETATION
    // --------------------------------------------------

    function vegetationHash(x: number, z: number, seed: number): number {
      let h = (
        Math.imul(x, 374761393) ^
        Math.imul(z, 668265263) ^
        Math.imul(seed, 1274126177)
      ) >>> 0;

      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h = (h ^ (h >>> 16)) >>> 0;

      return h / 4294967295;
    }

    function vegetationNoise(x: number, z: number, seed: number): number {
      const x0 = Math.floor(x);
      const z0 = Math.floor(z);
      const tx0 = x - x0;
      const tz0 = z - z0;

      const tx = tx0 * tx0 * (3 - 2 * tx0);
      const tz = tz0 * tz0 * (3 - 2 * tz0);

      const a = vegetationHash(x0, z0, seed) * (1 - tx)
        + vegetationHash(x0 + 1, z0, seed) * tx;

      const b = vegetationHash(x0, z0 + 1, seed) * (1 - tx)
        + vegetationHash(x0 + 1, z0 + 1, seed) * tx;

      return a * (1 - tz) + b * tz;
    }

    function createGrassGeometry(): THREE.BufferGeometry {
      const positions: number[] = [];

      for (let blade = 0; blade < 3; blade++) {
        const angle = blade * Math.PI / 3;
        const dx = Math.cos(angle) * 0.32;
        const dz = Math.sin(angle) * 0.32;

        const height = 0.95 + blade * 0.12;

        positions.push(
          -dx, 0, -dz,
           dx, 0, dz,
           dx * 0.35, height, dz * 0.35,

          -dx, 0, -dz,
           dx * 0.35, height, dz * 0.35,
          -dx * 0.35, height * 0.85, -dz * 0.35
        );
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3)
      );
      geometry.computeVertexNormals();

      return geometry;
    }

    function generateVegetation(
      seed: number,
      centerChunkX: number,
      centerChunkZ: number
    ) {
      const activeWorldSize = CHUNK_SIZE * (renderDistance * 2 + 1);
      const rawMinX = (centerChunkX - renderDistance) * CHUNK_SIZE;
      const rawMinZ = (centerChunkZ - renderDistance) * CHUNK_SIZE;
      const rawMaxX = rawMinX + activeWorldSize;
      const rawMaxZ = rawMinZ + activeWorldSize;
      const minX = Number.isFinite(activeMapWidth) ? Math.max(0, rawMinX) : rawMinX;
      const minZ = Number.isFinite(activeMapDepth) ? Math.max(0, rawMinZ) : rawMinZ;
      const maxX = Number.isFinite(activeMapWidth) ? Math.min(activeMapWidth, rawMaxX) : rawMaxX;
      const maxZ = Number.isFinite(activeMapDepth) ? Math.min(activeMapDepth, rawMaxZ) : rawMaxZ;

      for (const child of [...vegetationGroup.children]) {
        const mesh = child as THREE.InstancedMesh;
        mesh.geometry.dispose();

        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(material => material.dispose());
        } else {
          mesh.material.dispose();
        }
      }

      vegetationGroup.clear();

      const trunkGeometry = new THREE.CylinderGeometry(
        0.16, 0.27, 1, 7
      );

      const oakGeometry = new THREE.IcosahedronGeometry(1, 2);
      const pineGeometry = new THREE.ConeGeometry(1, 1, 8, 3);
      const grassGeometry = createGrassGeometry();

      const trunkMaterial = new THREE.MeshStandardMaterial({
        color: 0x795033,
        roughness: 1
      });

      const oakMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1,
        flatShading: true
      });

      const pineMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1,
        flatShading: true
      });

      const grassMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1,
        side: THREE.DoubleSide
      });

      const treeSpacing = renderDistance >= 6 ? 4.0 : renderDistance >= 4 ? 3.2 : 2.5;
      const grassSpacing = renderDistance >= 6 ? 3.2 : renderDistance >= 4 ? 2.4 : 1.6;

      const trunks: THREE.Matrix4[] = [];
      const oaks: THREE.Matrix4[] = [];
      const pines: THREE.Matrix4[] = [];
      const grasses: THREE.Matrix4[] = [];

      const trunkColors: THREE.Color[] = [];
      const oakColors: THREE.Color[] = [];
      const pineColors: THREE.Color[] = [];
      const grassColors: THREE.Color[] = [];

      const dummy = new THREE.Object3D();
      const worldCenterX = centerChunkX * CHUNK_SIZE + CHUNK_SIZE / 2;
      const worldCenterZ = centerChunkZ * CHUNK_SIZE + CHUNK_SIZE / 2;

      function addInstance(
        matrices: THREE.Matrix4[],
        colors: THREE.Color[],
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        rotation: number,
        color: THREE.Color
      ) {
        dummy.position.set(x, y, z);
        dummy.scale.set(sx, sy, sz);
        dummy.rotation.set(0, rotation, 0);
        dummy.updateMatrix();

        matrices.push(dummy.matrix.clone());
        colors.push(color);
      }

      // Trees: clustered forests with open areas between them.
      for (let x = minX + 3; x < maxX - 3; x += treeSpacing) {
        for (let z = minZ + 3; z < maxZ - 3; z += treeSpacing) {
          const gx = Math.floor(x / treeSpacing);
          const gz = Math.floor(z / treeSpacing);

          const random = vegetationHash(gx, gz, seed + 500);
          const patch = vegetationNoise(
            x * 0.035, z * 0.035, seed + 700
          );

          if (patch < 0.62 || random < 0.55) continue;

          // Keep the initial player spawn area clear.
          const dx = x - worldCenterX;
          const dz = z - worldCenterZ;
          if (
            Math.abs(x - 40) < 6 &&
            Math.abs(z - 40) < 6
          ) continue;

          const ground = getTerrainHeight(x, z);
          if (ground > 36) continue;

          const slope =
            Math.abs(getTerrainHeight(x + 1, z) - getTerrainHeight(x - 1, z)) +
            Math.abs(getTerrainHeight(x, z + 1) - getTerrainHeight(x, z - 1));

          if (slope > 5) continue;

          const height = 4.5 + random * 2.5;
          const rotation = vegetationHash(gx, gz, seed + 900) * Math.PI * 2;
          const trunkRadius = 0.85 + random * 0.35;

          addInstance(
            trunks, trunkColors,
            x, ground + height / 2, z,
            trunkRadius, height, trunkRadius,
            rotation,
            new THREE.Color(0.75 + random * 0.25, 0.75, 0.75)
          );

          const isPine = ground > 22 || random > 0.82;

          if (isPine) {
            addInstance(
              pines, pineColors,
              x, ground + height + 0.3, z,
              1.2 + random * 0.45,
              3.4 + random * 1.1,
              1.2 + random * 0.45,
              rotation,
              new THREE.Color(
                0.65 + random * 0.25,
                0.8 + random * 0.2,
                0.65 + random * 0.2
              )
            );
          } else {
            addInstance(
              oaks, oakColors,
              x, ground + height + 0.65, z,
              1.45 + random * 0.55,
              1.35 + random * 0.45,
              1.45 + random * 0.55,
              rotation,
              new THREE.Color(
                0.7 + random * 0.3,
                0.8 + random * 0.2,
                0.65 + random * 0.25
              )
            );
          }
        }
      }

      // Grass tufts: denser in open meadows, sparse beneath forests.
      for (let x = minX + 1; x < maxX - 1; x += grassSpacing) {
        for (let z = minZ + 1; z < maxZ - 1; z += grassSpacing) {
          const gx = Math.floor(x / grassSpacing);
          const gz = Math.floor(z / grassSpacing);

          const random = vegetationHash(gx, gz, seed + 1200);
          const patch = vegetationNoise(
            x * 0.035, z * 0.035, seed + 700
          );

          if (patch < 0.38 || random < 0.48) continue;

          const ground = getTerrainHeight(x, z);
          if (ground > 32) continue;

          const slope =
            Math.abs(getTerrainHeight(x + 1, z) - getTerrainHeight(x - 1, z)) +
            Math.abs(getTerrainHeight(x, z + 1) - getTerrainHeight(x, z - 1));

          if (slope > 4) continue;

          const offsetX = vegetationHash(gx, gz, seed + 1300) * 0.8;
          const offsetZ = vegetationHash(gx, gz, seed + 1400) * 0.8;

          const variation = 0.65 + random * 0.65;

          addInstance(
            grasses, grassColors,
            x + offsetX, ground + 0.18, z + offsetZ,
            variation, variation, variation,
            random * Math.PI * 2,
            new THREE.Color(
              0.65 + random * 0.25,
              0.75 + random * 0.25,
              0.55 + random * 0.2
            )
          );
        }
      }

      function createInstanced(
        geometry: THREE.BufferGeometry,
        material: THREE.Material,
        matrices: THREE.Matrix4[],
        colors: THREE.Color[],
        castShadow: boolean
      ) {
        if (matrices.length === 0) return;

        const mesh = new THREE.InstancedMesh(
          geometry, material, matrices.length
        );

        for (let i = 0; i < matrices.length; i++) {
          mesh.setMatrixAt(i, matrices[i]);
          mesh.setColorAt(i, colors[i]);
        }

        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;

        vegetationGroup.add(mesh);
      }

      createInstanced(trunkGeometry, trunkMaterial, trunks, trunkColors, true);
      createInstanced(oakGeometry, oakMaterial, oaks, oakColors, true);
      createInstanced(pineGeometry, pineMaterial, pines, pineColors, true);
      createInstanced(grassGeometry, grassMaterial, grasses, grassColors, false);

      console.log('Vegetation generated:', {
        trees: trunks.length,
        grassTufts: grasses.length
      });
    }

    // --------------------------------------------------
    // CAMERA
    // --------------------------------------------------

    function updateCamera() {
      camera.position.set(
        player.position.x,
        player.position.y + player.height * 0.9,
        player.position.z
      );

      sky.position.copy(camera.position);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    }

    // --------------------------------------------------
    // STREAMED WORLD
    // --------------------------------------------------

    const loadedChunks = new Map<string, THREE.Mesh>();
    const terrainMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0
    });

    let streamCenterChunkX = Number.NaN;
    let streamCenterChunkZ = Number.NaN;
    let chunkBuildQueue: Array<{ x: number; z: number }> = [];

    function chunkKey(x: number, z: number): string {
      return `${x},${z}`;
    }

    function createChunk(chunkX: number, chunkZ: number) {
      const chunk = new engine.VoxelChunk();
      chunk.generateTerrain(chunkX, chunkZ);

      const rawMesh = chunk.buildMesh();
      const vertexCount = rawMesh.size() / 9;
      const positions = new Float32Array(vertexCount * 3);
      const normals = new Float32Array(vertexCount * 3);
      const colors = new Float32Array(vertexCount * 3);

      for (let i = 0; i < vertexCount; i++) {
        const offset = i * 9;
        for (let j = 0; j < 3; j++) {
          positions[i * 3 + j] = rawMesh.get(offset + j);
          normals[i * 3 + j] = rawMesh.get(offset + 3 + j);
          colors[i * 3 + j] = rawMesh.get(offset + 6 + j);
        }
      }

      rawMesh.delete();
      chunk.delete();

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const terrain = new THREE.Mesh(geometry, terrainMaterial);
      terrain.position.set(chunkX * CHUNK_SIZE, 0, chunkZ * CHUNK_SIZE);
      terrain.receiveShadow = true;
      terrain.userData.chunkX = chunkX;
      terrain.userData.chunkZ = chunkZ;

      worldGroup.add(terrain);
      loadedChunks.set(chunkKey(chunkX, chunkZ), terrain);
    }

    function updateStreaming(force = false) {
      const centerX = Math.floor(player.position.x / CHUNK_SIZE);
      const centerZ = Math.floor(player.position.z / CHUNK_SIZE);

      if (
        !force &&
        centerX === streamCenterChunkX &&
        centerZ === streamCenterChunkZ
      ) return;

      const centerChanged = centerX !== streamCenterChunkX || centerZ !== streamCenterChunkZ;
      streamCenterChunkX = centerX;
      streamCenterChunkZ = centerZ;

      // Queue nearby chunks nearest-first; build only a small number each frame.
      const desired: Array<{ x: number; z: number; distance: number }> = [];
      const minChunkX = Number.isFinite(activeMapWidth) ? 0 : centerX - renderDistance;
      const minChunkZ = Number.isFinite(activeMapDepth) ? 0 : centerZ - renderDistance;
      const maxChunkX = Number.isFinite(activeMapWidth)
        ? Math.ceil(activeMapWidth / CHUNK_SIZE) - 1 : centerX + renderDistance;
      const maxChunkZ = Number.isFinite(activeMapDepth)
        ? Math.ceil(activeMapDepth / CHUNK_SIZE) - 1 : centerZ + renderDistance;
      for (let x = Math.max(minChunkX, centerX - renderDistance);
           x <= Math.min(maxChunkX, centerX + renderDistance); x++) {
        for (let z = Math.max(minChunkZ, centerZ - renderDistance);
             z <= Math.min(maxChunkZ, centerZ + renderDistance); z++) {
          desired.push({
            x,
            z,
            distance: Math.max(Math.abs(x - centerX), Math.abs(z - centerZ))
          });
        }
      }
      desired.sort((a, b) => a.distance - b.distance);

      chunkBuildQueue = desired
        .filter(target => !loadedChunks.has(chunkKey(target.x, target.z)))
        .map(target => ({ x: target.x, z: target.z }));

      // Release meshes and GPU buffers outside the active render window.
      for (const [key, mesh] of loadedChunks) {
        const chunkX = mesh.userData.chunkX as number;
        const chunkZ = mesh.userData.chunkZ as number;
        if (
          Math.abs(chunkX - centerX) > renderDistance ||
          Math.abs(chunkZ - centerZ) > renderDistance
        ) {
          worldGroup.remove(mesh);
          mesh.geometry.dispose();
          loadedChunks.delete(key);
        }
      }

      if (centerChanged || force) generateVegetation(WORLD_DETAIL_VARIATION, centerX, centerZ);

      const targetCount = loadedChunks.size + chunkBuildQueue.length;
      status.textContent =
        `${loadedChunks.size}/${targetCount} CHUNKS | ${chunkBuildQueue.length} QUEUED`;

      console.log('Streaming window updated:', {
        center: [centerX, centerZ],
        loadedChunks: loadedChunks.size,
        queuedChunks: chunkBuildQueue.length,
        renderDistance
      });
    }

    function processChunkQueue(maxPerFrame = 2) {
      for (let i = 0; i < maxPerFrame && chunkBuildQueue.length > 0; i++) {
        const next = chunkBuildQueue.shift()!;
        if (!loadedChunks.has(chunkKey(next.x, next.z))) {
          createChunk(next.x, next.z);
        }
      }
      const total = loadedChunks.size + chunkBuildQueue.length;
      status.textContent = `${loadedChunks.size}/${total} CHUNKS | ${chunkBuildQueue.length} QUEUED`;
    }

    function setRenderDistance(value: number) {
      renderDistance = THREE.MathUtils.clamp(Math.round(value), 1, 8);
      renderDistanceInput.value = String(renderDistance);
      const diameter = renderDistance * 2 + 1;
      distanceValue.textContent = `${diameter} × ${diameter} (${diameter * diameter} chunks)`;
      updateStreaming(true);
    }

    function initializeWorld() {

      for (const mesh of loadedChunks.values()) {
        worldGroup.remove(mesh);
        mesh.geometry.dispose();
      }
      loadedChunks.clear();
      chunkBuildQueue = [];

      for (const child of [...vegetationGroup.children]) {
        const mesh = child as THREE.InstancedMesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(material => material.dispose());
        } else {
          mesh.material.dispose();
        }
      }
      vegetationGroup.clear();

      streamCenterChunkX = Number.NaN;
      streamCenterChunkZ = Number.NaN;
      updateStreaming(true);
    }

    async function applyHeightmap(bitmap: ImageBitmap, label: string) {
      mapStatus.textContent = `READING ${label.toUpperCase()} HEIGHTMAP...`;
      heightmapButton.disabled = true;

      try {
        const maxSpan = 512;
        const scale = Math.min(
          1,
          maxSpan / Math.max(bitmap.width - 1, bitmap.height - 1)
        );
        const targetWidth = Math.max(
          17,
          Math.ceil(((bitmap.width - 1) * scale) / CHUNK_SIZE) * CHUNK_SIZE + 1
        );
        const targetDepth = Math.max(
          17,
          Math.ceil(((bitmap.height - 1) * scale) / CHUNK_SIZE) * CHUNK_SIZE + 1
        );

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetDepth;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Could not decode the heightmap image');

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, targetWidth, targetDepth);

        const pixels = context.getImageData(0, 0, targetWidth, targetDepth).data;
        const values = new engine.FloatVector();
        for (let i = 0; i < pixels.length; i += 4) {
          const luminance = (
            pixels[i] * 0.2126 +
            pixels[i + 1] * 0.7152 +
            pixels[i + 2] * 0.0722
          ) / 255;
          values.push(luminance);
        }

        const maxElevation = THREE.MathUtils.clamp(
          Number(heightmapScaleInput.value) || 56,
          8,
          engine.VoxelChunk.height() - 5
        );
        const imported = engine.VoxelChunk.setHeightmap(
          targetWidth, targetDepth, maxElevation, values
        );
        values.delete();

        if (!imported) throw new Error('The terrain engine rejected this heightmap');

        activeMapWidth = engine.VoxelChunk.mapWidth();
        activeMapDepth = engine.VoxelChunk.mapDepth();
        player.position.set(
          activeMapWidth / 2,
          getTerrainHeight(activeMapWidth / 2, activeMapDepth / 2) + 2,
          activeMapDepth / 2
        );
        player.velocityY = 0;
        player.grounded = true;

        initializeWorld();
        updateCamera();

        mapStatus.textContent =
          `${label.toUpperCase()} HEIGHTMAP ACTIVE · ${targetWidth} × ${targetDepth} SAMPLES · ${activeMapWidth} × ${activeMapDepth} WORLD UNITS`;
      } catch (error) {
        console.error('Heightmap import failed:', error);
        mapStatus.textContent = error instanceof Error
          ? `IMPORT FAILED · ${error.message}`
          : 'HEIGHTMAP IMPORT FAILED';
        throw error;
      } finally {
        bitmap.close();
        heightmapButton.disabled = false;
      }
    }

    heightmapButton.addEventListener('click', () => heightmapFileInput.click());

    heightmapFileInput.addEventListener('change', async () => {
      const file = heightmapFileInput.files?.[0];
      if (!file) return;

      try {
        await applyHeightmap(await createImageBitmap(file), 'Custom');
      } catch (error) {
        console.error('Custom heightmap could not be loaded:', error);
      } finally {
        heightmapFileInput.value = '';
      }
    });

    async function loadDefaultHeightmap() {
      try {
        const response = await fetch('/assets/default-heightmap.jpg.b64');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const encoded = (await response.text()).trim();
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }

        const bitmap = await createImageBitmap(
          new Blob([bytes], { type: 'image/jpeg' })
        );
        await applyHeightmap(bitmap, 'Default');
      } catch (error) {
        console.error('Default heightmap could not be loaded:', error);
        mapStatus.textContent = 'DEFAULT HEIGHTMAP FAILED — IMPORT A MAP';
      }
    }

    void loadDefaultHeightmap();

    // --------------------------------------------------
    // INPUT
    // --------------------------------------------------

    renderer.domElement.addEventListener('click', () => {
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked =
        document.pointerLockElement === renderer.domElement;

      hint.style.display = locked ? 'none' : 'block';
    });

    document.addEventListener('mousemove', event => {
      if (document.pointerLockElement !== renderer.domElement) return;

      yaw -= event.movementX * 0.002;
      pitch -= event.movementY * 0.002;

      pitch = Math.max(
        -Math.PI / 2 + 0.05,
        Math.min(Math.PI / 2 - 0.05, pitch)
      );
    });

    document.addEventListener('keydown', event => {
      keys.add(event.code);

      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
          .includes(event.code)
      ) event.preventDefault();

      if (event.code === 'KeyF' && !event.repeat) {
        flying = !flying;
        player.velocityY = 0;
        player.grounded = !flying;
        flightIndicator.style.display = flying ? 'block' : 'none';
        status.textContent = flying ? 'FREE FLIGHT ENABLED' : 'FLIGHT DISABLED';
      }

      if (event.code === 'Space' && player.grounded && !flying) {
        player.velocityY = JUMP_SPEED;
        player.grounded = false;
      }
    });

    document.addEventListener('keyup', event => {
      keys.delete(event.code);
    });

    window.addEventListener('blur', () => keys.clear());

    // --------------------------------------------------
    // PLAYER PHYSICS
    // --------------------------------------------------

    function updatePlayer(delta: number) {
      // Flight translation stays level with the horizon; looking up/down
      // changes view direction only, never altitude.
      const forward = new THREE.Vector3(
        -Math.sin(yaw), 0, -Math.cos(yaw)
      );

      const right = new THREE.Vector3(
        Math.cos(yaw), 0, -Math.sin(yaw)
      );

      const movement = new THREE.Vector3();

      if (keys.has('KeyW')) movement.add(flying ? forward : new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)));
      if (keys.has('KeyS')) movement.sub(flying ? forward : new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)));
      if (keys.has('KeyD')) movement.add(right);
      if (keys.has('KeyA')) movement.sub(right);

      const fast = keys.has('ControlLeft') || keys.has('ControlRight');

      if (flying) {
        if (keys.has('Space')) movement.y += 1;
        if (keys.has('ShiftLeft') || keys.has('ShiftRight')) movement.y -= 1;

        if (movement.lengthSq() > 0) {
          movement.normalize();
          const speed = fast ? 72 : 24;
          player.position.addScaledVector(movement, speed * delta);
        }

        player.velocityY = 0;
        player.grounded = false;
      } else {
        movement.y = 0;
        if (movement.lengthSq() > 0) {
          movement.normalize();
          const speed = fast ? SPRINT_SPEED : WALK_SPEED;
          const nextX = player.position.x + movement.x * speed * delta;
          const nextZ = player.position.z + movement.z * speed * delta;

          player.position.x = Number.isFinite(activeMapWidth)
            ? THREE.MathUtils.clamp(nextX, 0.5, activeMapWidth - 0.5)
            : nextX;
          player.position.z = Number.isFinite(activeMapDepth)
            ? THREE.MathUtils.clamp(nextZ, 0.5, activeMapDepth - 0.5)
            : nextZ;
        }

        const ground = getTerrainHeight(
          player.position.x,
          player.position.z
        ) + 1;

        player.velocityY -= GRAVITY * delta;
        player.position.y += player.velocityY * delta;

        if (player.position.y <= ground) {
          player.position.y = ground;
          player.velocityY = 0;
          player.grounded = true;
        } else {
          player.grounded = false;
        }
      }

      updateCamera();
    }

    // --------------------------------------------------
    // DAY / NIGHT CYCLE
    // --------------------------------------------------

    const dayDuration = 180;

    function updateSun(elapsed: number) {
      const angle =
        elapsed / dayDuration * Math.PI * 2 + Math.PI / 3;

      sunDirection.set(
        Math.cos(angle),
        Math.sin(angle),
        0.25
      ).normalize();

      const daylight = THREE.MathUtils.clamp(
        (sunDirection.y + 0.12) / 0.75,
        0.08,
        1
      );

      skyUniforms.sunDirection.value.copy(sunDirection);
      skyUniforms.daylight.value = daylight;

      // Move the directional light with the sun.
      sunlight.target.position.copy(player.position);
      sunlight.position.copy(player.position)
        .addScaledVector(sunDirection, 140);

      sunlight.intensity = daylight * 3.2;

      hemisphere.intensity = 0.25 + daylight * 1.3;

      // The visible sun follows the same direction.
      sunMesh.position.copy(player.position)
        .addScaledVector(sunDirection, 180);

      sunMesh.visible = sunDirection.y > -0.08;
      sunHalo.position.copy(sunMesh.position);
      sunHalo.visible = sunMesh.visible;

      // Match fog to the changing sky.
      const dayFog = new THREE.Color(0x9bcce5);
      const nightFog = new THREE.Color(0x101923);

      const fogColor = dayFog.lerp(
        nightFog,
        1 - daylight
      );

      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(fogColor);
      }

      // The sky gradient also shifts toward dusk and night.
      const dayTop = new THREE.Color(0x347eb9);
      const nightTop = new THREE.Color(0x101b39);

      const dayHorizon = new THREE.Color(0xa4d7ef);
      const nightHorizon = new THREE.Color(0x28334e);

      skyUniforms.topColor.value.copy(
        nightTop.lerp(dayTop, daylight)
      );

      skyUniforms.horizonColor.value.copy(
        nightHorizon.lerp(dayHorizon, daylight)
      );
    }

    // --------------------------------------------------
    // GRAPHICS SETTINGS
    // --------------------------------------------------

    renderDistanceInput.value = String(renderDistance);
    distanceValue.textContent = '5 × 5 (25 chunks)';
    renderDistanceInput.addEventListener('input', () => setRenderDistance(Number(renderDistanceInput.value)));
    autoAdjustInput.addEventListener('change', () => {
      performanceReadout.textContent = autoAdjustInput.checked
        ? 'Automatic adjustment enabled' : 'Automatic adjustment disabled';
    });
    terrainQualityInput.addEventListener('change', () => {
      terrainQuality = terrainQualityInput.value as typeof terrainQuality;
      applyTerrainQuality();
    });
    shadowQualityInput.addEventListener('change', () => {
      shadowQuality = shadowQualityInput.value as typeof shadowQuality;
      applyShadowQuality();
    });
    applyTerrainQuality();
    applyShadowQuality();

    // --------------------------------------------------
    // START WORLD
    // --------------------------------------------------

    initializeWorld();

    player.position.y =
      getTerrainHeight(40, 40) + 2;

    player.grounded = true;
    updateCamera();
    updateClouds(0);
    updateSun(0);



    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // --------------------------------------------------
    // MAIN LOOP
    // --------------------------------------------------

    let fpsFrames = 0;
    let fpsElapsed = 0;

    function animate() {
      requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      updatePlayer(delta);
      updateStreaming();
      processChunkQueue(2);
      updateSun(elapsed);
      updateClouds(elapsed);

      fpsFrames++;
      fpsElapsed += delta;
      if (fpsElapsed >= 2) {
        const fps = Math.round(fpsFrames / fpsElapsed);
        performanceReadout.textContent = `Performance: ${fps} FPS · ${loadedChunks.size} chunks loaded`;
        if (autoAdjustInput.checked) {
          if (fps < 42 && renderDistance > 1) setRenderDistance(renderDistance - 1);
          else if (fps > 58 && renderDistance < 8) setRenderDistance(renderDistance + 1);
        }
        fpsFrames = 0;
        fpsElapsed = 0;
      }

      renderer.render(scene, camera);
    }

    animate();

  } catch (error) {
    console.error('World initialization failed:', error);
    status.textContent = 'WORLD GENERATION FAILED — CHECK CONSOLE';
  }
}

initialize();
