import * as THREE from 'three';

// Background fireworks (CPU simulation, sirf ek baar chalate hain)
const MAX = 7000;
const PALETTE = [0xffd27a, 0xff5c8a, 0x7ad7ff, 0xffffff, 0xff9a4d, 0xb48cff];

const vert = /* glsl */ `
  attribute vec3 aColor; attribute float aAlpha; attribute float aSize;
  uniform float uScale; varying vec3 vC; varying float vA;
  void main(){
    vC = aColor; vA = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aAlpha > 0.003 ? aSize * uScale / -mv.z : 0.0;
  }`;
const frag = /* glsl */ `
  varying vec3 vC; varying float vA;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vC * (0.5 + 1.6 * pow(core, 3.0)), vA * pow(core, 1.4));
  }`;

function lin(h) {
    const f = (v) => Math.pow(v / 255, 2.2);
    return [f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)];
}

export class Fireworks {
    constructor(scene) {
        this.pos = new Float32Array(MAX * 3);
        this.col = new Float32Array(MAX * 3);
        this.alpha = new Float32Array(MAX);
        this.size = new Float32Array(MAX);
        this.vel = new Float32Array(MAX * 3);
        this.life = new Float32Array(MAX);
        this.maxLife = new Float32Array(MAX).fill(1);
        this.cursor = 0;
        this.rockets = [];
        this.active = false;

        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
        this.geo = g;
        this.material = new THREE.ShaderMaterial({
            uniforms: { uScale: { value: 1000 } },
            vertexShader: vert, fragmentShader: frag,
            transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        });
        this.points = new THREE.Points(g, this.material);
        this.points.frustumCulled = false;
        this.points.renderOrder = -1; // drones ke peeche
        scene.add(this.points);
    }

    setScale(v) { this.material.uniforms.uScale.value = v; }

    clear() {
        this.alpha.fill(0); this.life.fill(0); this.rockets.length = 0; this.cursor = 0;
        this.geo.attributes.aAlpha.needsUpdate = true;
    }

    _spawn(x, y, z, vx, vy, vz, c, life, size) {
        const i = this.cursor; this.cursor = (this.cursor + 1) % MAX;
        const j = i * 3;
        this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
        this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
        this.col[j] = c[0]; this.col[j + 1] = c[1]; this.col[j + 2] = c[2];
        this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.alpha[i] = 1;
    }

    launch(x, targetY, z = -7, hex = null) {
        this.rockets.push({ x, y: -4.5, z, vy: 6.5 + Math.random() * 1.5, ty: targetY, hex: hex ?? PALETTE[Math.floor(Math.random() * PALETTE.length)] });
    }

    _burst(x, y, z, hex) {
        const c = lin(hex), c2 = lin(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
        const base = 3.4 + Math.random() * 1.6;
        const style = Math.random();
        const n = 520;
        for (let k = 0; k < n; k++) {
            let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
            if (style < 0.3) { // ring
                const a = Math.random() * Math.PI * 2;
                dx = Math.cos(a); dy = Math.sin(a) * 0.35; dz = Math.sin(a) * 0.9;
            }
            const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
            const sp = style > 0.7 ? base * (0.35 + 0.65 * Math.random()) : base * (0.92 + 0.08 * Math.random());
            const cc = (style > 0.55 && k % 3 === 0) ? c2 : c;
            this._spawn(x, y, z, dx * sp, dy * sp, dz * sp, cc, 1.9 + Math.random() * 1.0, 0.11);
        }
    }

    update(dt) {
        // rockets
        for (let r = this.rockets.length - 1; r >= 0; r--) {
            const k = this.rockets[r];
            k.y += k.vy * dt;
            const warm = lin(0xffc766);
            for (let s = 0; s < 3; s++) {
                this._spawn(k.x + (Math.random() - 0.5) * 0.04, k.y - Math.random() * 0.15, k.z, (Math.random() - 0.5) * 0.3, -0.6 - Math.random() * 0.6, 0, warm, 0.5 + Math.random() * 0.3, 0.06);
            }
            if (k.y >= k.ty) { this._burst(k.x, k.y, k.z, k.hex); this.rockets.splice(r, 1); }
        }
        // particles
        const drag = Math.exp(-1.1 * dt);
        for (let i = 0; i < MAX; i++) {
            if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
            this.life[i] -= dt;
            const j = i * 3;
            this.vel[j] *= drag; this.vel[j + 1] = this.vel[j + 1] * drag - 1.4 * dt; this.vel[j + 2] *= drag;
            this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
            const a = Math.max(0, this.life[i] / this.maxLife[i]);
            this.alpha[i] = Math.pow(a, 1.5);
        }
        this.geo.attributes.position.needsUpdate = true;
        this.geo.attributes.aAlpha.needsUpdate = true;
        this.geo.attributes.aColor.needsUpdate = true;
        this.geo.attributes.aSize.needsUpdate = true;
    }
}