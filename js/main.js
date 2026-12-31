import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

import { CONFIG } from './config.js';
import { buildCloud, buildText, buildPortrait } from './shapes.js';
import { Fireworks } from './fireworks.js';

window.__loaded = true;

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeInOut = (t) => {
    t = clamp01(t);
    return t * t * t * (t * (t * 6 - 15) + 10);
};

const isMobile = Math.min(innerWidth, innerHeight) < 700;
const N = isMobile ? CONFIG.PARTICLES_MOBILE : CONFIG.PARTICLES_DESKTOP;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
{
    const cv = document.createElement('canvas');
    cv.width = 2; cv.height = 512;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#080312'); gr.addColorStop(0.55, '#120624'); gr.addColorStop(1, '#030108');
    g.fillStyle = gr; g.fillRect(0, 0, 2, 512);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
}

// Soft Anime Lighting
scene.add(new THREE.AmbientLight(0xfff0f6, 1.25));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(2, 5, 6);
scene.add(keyLight);
const rimPink = new THREE.DirectionalLight(0xff85c4, 0.75);
rimPink.position.set(-4, 3, -3);
scene.add(rimPink);
const rimBlue = new THREE.DirectionalLight(0x70c8ff, 0.70);
rimBlue.position.set(4, 3, -3);
scene.add(rimBlue);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.40, 0.30);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const uScaleU = { value: 1000 };
const uTimeU = { value: 0 };
const uBgScroll = { value: 0 };

function createSakuraFlowerTexture() {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.translate(32, 32);
    for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i / 5) * TAU);
        const g = ctx.createRadialGradient(0, -11, 1, 0, -11, 12);
        g.addColorStop(0, 'rgba(255, 240, 248, 0.95)');
        g.addColorStop(0.65, 'rgba(255, 165, 205, 0.85)');
        g.addColorStop(1, 'rgba(255, 120, 175, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, -11, 7.5, 11, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
    }
    ctx.fillStyle = 'rgba(255, 235, 195, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, TAU);
    ctx.fill();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

const sakuraTex = createSakuraFlowerTexture();

// ------------------------------------------------------------------
// 1. CUTE 3D SAKURA TREE
// ------------------------------------------------------------------
class SakuraTree {
    constructor() {
        this.group = new THREE.Group();
        this.group.position.set(isMobile ? 0.72 : 1.25, -2.0, 0);
        this.group.scale.setScalar(isMobile ? 0.82 : 0.94);
        this.group.visible = false;

        this.branches = [];
        this.blossomTips = [];

        const grow = (start, dir, len, radius, depth) => {
            const end = start.clone().add(dir.clone().multiplyScalar(len));
            this.branches.push({ start, end, radius, depth });
            if (depth >= 2) this.blossomTips.push(end.clone());
            if (depth >= 5) return;

            const children = depth === 0 ? 3 : 2;
            for (let i = 0; i < children; i++) {
                const spread = 0.42 + depth * 0.08;
                const yaw = (i / children) * TAU + depth * 1.4 + (Math.random() - 0.5) * 0.6;
                const newDir = dir.clone();
                newDir.x += Math.cos(yaw) * spread;
                newDir.z += Math.sin(yaw) * spread;
                newDir.y += 0.22 - depth * 0.03;
                newDir.normalize();
                grow(end, newDir, len * (0.72 + Math.random() * 0.1), radius * 0.66, depth + 1);
            }
        };

        grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 1.45, 0.16, 0);

        const ringGeo = new THREE.RingGeometry(1.75, 1.82, 64);
        ringGeo.rotateX(-Math.PI / 2);
        this.ringMat = new THREE.MeshBasicMaterial({ color: 0x45d690, transparent: true, opacity: 0, side: THREE.DoubleSide });
        this.group.add(new THREE.Mesh(ringGeo, this.ringMat));

        this.branchMeshes = [];
        this.branchMat = new THREE.MeshBasicMaterial({ color: 0x45d690, transparent: true, opacity: 0 });
        for (const b of this.branches) {
            const vec = b.end.clone().sub(b.start);
            const len = vec.length();
            const geo = new THREE.CylinderGeometry(b.radius * 0.7, b.radius, len, 7, 1);
            geo.translate(0, len / 2, 0);
            const mesh = new THREE.Mesh(geo, this.branchMat);
            mesh.position.copy(b.start);
            mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.clone().normalize());
            mesh.userData = { depth: b.depth };
            mesh.scale.set(0.001, 0.001, 0.001);
            this.group.add(mesh);
            this.branchMeshes.push(mesh);
        }

        const bCount = isMobile ? 2200 : 4000;
        const bPos = new Float32Array(bCount * 3);
        const bCol = new Float32Array(bCount * 3);
        const bRand = new Float32Array(bCount * 4);
        const pal = [[1.0, 0.72, 0.84], [1.0, 0.56, 0.74], [1.0, 0.85, 0.91], [0.95, 0.45, 0.66]];
        for (let i = 0; i < bCount; i++) {
            const tip = this.blossomTips[i % this.blossomTips.length];
            const a = Math.random() * TAU;
            const r = Math.pow(Math.random(), 0.58) * 0.78;
            const y = (Math.random() - 0.4) * 0.56;
            bPos[i * 3] = tip.x + Math.cos(a) * r;
            bPos[i * 3 + 1] = tip.y + y;
            bPos[i * 3 + 2] = tip.z + Math.sin(a) * r;
            const c = pal[i % pal.length];
            bCol[i * 3] = c[0]; bCol[i * 3 + 1] = c[1]; bCol[i * 3 + 2] = c[2];
            bRand[i * 4]     = Math.random();
            bRand[i * 4 + 1] = 0.7 + Math.random() * 0.75;
            bRand[i * 4 + 2] = (Math.random() - 0.5) * 2.0;
            bRand[i * 4 + 3] = Math.random();
        }
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
        bGeo.setAttribute('aCol', new THREE.BufferAttribute(bCol, 3));
        bGeo.setAttribute('aRand', new THREE.BufferAttribute(bRand, 4));
        this.blossomMat = new THREE.ShaderMaterial({
            uniforms: {
                uScale: uScaleU, uTime: uTimeU, uProg: { value: 0 },
                uAlpha: { value: 0 }, uDisperse: { value: 0 }, uTex: { value: sakuraTex }
            },
            vertexShader: /* glsl */ `
              uniform float uScale, uTime, uProg, uAlpha, uDisperse;
              attribute vec3 aCol; attribute vec4 aRand;
              varying vec3 vC; varying float vA; varying float vDisp;
              void main(){
                float show = smoothstep(aRand.x * 0.72, aRand.x * 0.72 + 0.28, uProg);
                vec3 p = position + vec3(sin(uTime * 1.3 + aRand.x * 20.0) * 0.025, cos(uTime * 1.0 + aRand.x * 15.0) * 0.02, 0.0);

                float d = clamp((uDisperse - aRand.x * 0.25) / 0.75, 0.0, 1.0);
                float de = d * d * (3.0 - 2.0 * d);
                float ang = de * (1.8 + aRand.w * 1.5);
                float cs = cos(ang), sn = sin(ang);
                p.xz = mat2(cs, -sn, sn, cs) * p.xz;
                p.x += aRand.z * de * 2.8;
                p.y += (0.8 + aRand.w * 2.4) * de;
                p.z += (aRand.x - 0.5) * 3.5 * de;

                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                float sz = mix(0.155, 0.055, de);
                gl_PointSize = show * sz * aRand.y * uScale / -mv.z;
                vC = aCol;
                vA = show * uAlpha * (1.0 - de) * 0.9;
                vDisp = de;
              }`,
            fragmentShader: /* glsl */ `
              uniform sampler2D uTex;
              varying vec3 vC; varying float vA; varying float vDisp;
              void main(){
                if (vA <= 0.005) discard;
                vec4 tex = texture2D(uTex, gl_PointCoord);
                float dotMask = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5));
                float a = mix(tex.a, dotMask, vDisp);
                if (a < 0.06) discard;
                vec3 col = mix(tex.rgb * vC * 0.92, vC * 1.35, vDisp);
                gl_FragColor = vec4(col, a * vA);
              }`,
            transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        });
        this.group.add(new THREE.Points(bGeo, this.blossomMat));

        const pCount = isMobile ? 180 : 320;
        this.petalPos = new Float32Array(pCount * 3);
        this.petalVel = [];
        for (let i = 0; i < pCount; i++) {
            this.petalPos[i * 3] = (Math.random() - 0.5) * 4.8;
            this.petalPos[i * 3 + 1] = 1.5 + Math.random() * 3.5;
            this.petalPos[i * 3 + 2] = (Math.random() - 0.5) * 4.8;
            this.petalVel.push({ vy: 0.32 + Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.22, ph: Math.random() * TAU });
        }
        this.petalGeo = new THREE.BufferGeometry();
        this.petalGeo.setAttribute('position', new THREE.BufferAttribute(this.petalPos, 3).setUsage(THREE.DynamicDrawUsage));
        this.petalMat = new THREE.PointsMaterial({
            map: sakuraTex, color: 0xffb7d5, size: 0.15, transparent: true, opacity: 0,
            depthWrite: false, blending: THREE.NormalBlending,
        });
        this.group.add(new THREE.Points(this.petalGeo, this.petalMat));

        this.mode = 'idle'; this.t = 0; this.dispT = 0;
    }

    start() {
        this.mode = 'grow'; this.t = 0; this.dispT = 0;
        this.blossomMat.uniforms.uDisperse.value = 0;
        this.blossomMat.uniforms.uProg.value = 0;
        this.group.visible = true;
    }
    disappear() { if (this.mode !== 'idle') { this.mode = 'disperse'; this.dispT = 0; } }
    hide() { this.mode = 'idle'; this.group.visible = false; }

    update(dt, time) {
        if (!this.group.visible) return;
        this.group.rotation.y = time * 0.16;

        if (this.mode === 'grow') {
            this.t += dt;
            const growP = clamp01(this.t / 3.0);
            for (const m of this.branchMeshes) {
                const d = m.userData.depth;
                const local = easeInOut((growP - d * 0.13) / 0.35);
                m.scale.set(Math.max(0.001, local), Math.max(0.001, local), Math.max(0.001, local));
            }
            const barkP = easeInOut((this.t - 2.8) / 1.8);
            this.branchMat.color.setHex(0x45d690).lerp(new THREE.Color(0x6b4034), barkP);
            this.branchMat.opacity = 1;
            this.ringMat.opacity = (1 - barkP * 0.7) * 0.5;
            this.blossomMat.uniforms.uProg.value = easeInOut((this.t - 3.6) / 2.8);
            this.blossomMat.uniforms.uAlpha.value = 1;
            this.petalMat.opacity = easeInOut((this.t - 5.0) / 1.5) * 0.85;
        } else if (this.mode === 'disperse') {
            this.dispT += dt;
            const p = clamp01(this.dispT / 2.2);
            this.blossomMat.uniforms.uDisperse.value = p;
            const branchFade = Math.max(0, 1 - p * 2.2);
            this.branchMat.opacity = branchFade;
            this.ringMat.opacity = branchFade * 0.15;
            this.petalMat.opacity = branchFade * 0.85;
            if (p >= 1) { this.hide(); return; }
        }

        if (this.petalMat.opacity > 0.01) {
            for (let i = 0; i < this.petalVel.length; i++) {
                const v = this.petalVel[i];
                this.petalPos[i * 3] += (v.vx + Math.sin(time * 1.6 + v.ph) * 0.18) * dt;
                this.petalPos[i * 3 + 1] -= v.vy * dt;
                if (this.petalPos[i * 3 + 1] < 0) {
                    this.petalPos[i * 3] = (Math.random() - 0.5) * 4.2;
                    this.petalPos[i * 3 + 1] = 2.4 + Math.random() * 2.2;
                    this.petalPos[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
                }
            }
            this.petalGeo.attributes.position.needsUpdate = true;
        }
    }
}

const sakuraTree = new SakuraTree();
scene.add(sakuraTree.group);

// ------------------------------------------------------------------
// 2. SWEET 3D PARTICLE HEART (Soft Glow + Crisp "I love you Nour" + Arabic)
// ------------------------------------------------------------------
class SweetParticleHeart {
    constructor() {
        this.group = new THREE.Group();
        this.group.position.set(isMobile ? 0.65 : 1.15, 0.25, 0);
        this.group.visible = false;

        const count = isMobile ? 3600 : 6500;
        const pos = new Float32Array(count * 3);
        const col = new Float32Array(count * 3);
        const rnd = new Float32Array(count * 4);
        // Softer, deeper rose-pink palette so bloom doesn't wash out the text
        const pal = [[0.78, 0.08, 0.26], [0.88, 0.22, 0.42], [0.92, 0.40, 0.56]];

        for (let i = 0; i < count; i++) {
            const isOutline = i < count * 0.60;
            const t = Math.random() * TAU;
            // Keep center slightly hollow so "I love you Nour" stays 100% readable
            const r = isOutline ? (0.93 + Math.random() * 0.08) : (0.42 + Math.pow(Math.random(), 0.7) * 0.52);
            const hx = 16 * Math.pow(Math.sin(t), 3) * r * 0.125;
            const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * r * 0.125;
            const depth = isOutline ? 0.12 : (1.0 - r * 0.6) * 0.45;
            pos[i * 3] = hx; pos[i * 3 + 1] = hy; pos[i * 3 + 2] = (Math.random() - 0.5) * 2.0 * depth;
            const c = pal[isOutline ? (i % 2) : (i % pal.length)];
            col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
            rnd[i * 4] = Math.random(); rnd[i * 4 + 1] = 0.65 + Math.random() * 0.7;
            rnd[i * 4 + 2] = (Math.random() - 0.5) * 2.0; rnd[i * 4 + 3] = Math.random();
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
        geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));

        this.mat = new THREE.ShaderMaterial({
            uniforms: { uScale: uScaleU, uTime: uTimeU, uProg: { value: 0 }, uDisperse: { value: 0 }, uAlpha: { value: 0 } },
            vertexShader: /* glsl */ `
              uniform float uScale, uTime, uProg, uDisperse, uAlpha;
              attribute vec3 aCol; attribute vec4 aRand;
              varying vec3 vC; varying float vA;
              void main(){
                float show = smoothstep(aRand.x * 0.65, aRand.x * 0.65 + 0.35, uProg);
                vec3 p = position * (0.25 + 0.75 * show);
                p += 0.02 * vec3(sin(uTime * 2.2 + aRand.x * 40.0), cos(uTime * 1.9 + aRand.y * 30.0), 0.0);
                float d = clamp((uDisperse - aRand.x * 0.25) / 0.75, 0.0, 1.0);
                float de = d * d * (3.0 - 2.0 * d);
                p.x += aRand.z * de * 3.0;
                p.y += (0.5 + aRand.w * 2.2) * de;
                p.z += (aRand.x - 0.5) * 3.0 * de;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = show * 0.056 * aRand.y * (1.0 - de * 0.5) * uScale / -mv.z;
                vC = aCol * (0.72 + 0.14 * sin(uTime * 4.0 + aRand.x * 60.0));
                vA = show * uAlpha * (1.0 - de) * 0.62;
              }`,
            fragmentShader: /* glsl */ `
              varying vec3 vC; varying float vA;
              void main(){
                float d = length(gl_PointCoord - 0.5);
                if (d > 0.5 || vA <= 0.005) discard;
                float core = smoothstep(0.5, 0.08, d);
                gl_FragColor = vec4(vC * (0.55 + 0.55 * pow(core, 2.0)) * vA, core * vA);
              }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });

        this.group.add(new THREE.Points(geo, this.mat));

        // Crisp "I love you Nour" inside the Heart + Arabic line right below it!
        const cv = document.createElement('canvas');
        cv.width = 1024; cv.height = 512;
        const ctx = cv.getContext('2d');
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

        // Soft dark backdrop shadow so text pops cleanly
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(20, 0, 15, 0.95)';
        ctx.shadowBlur = 16;
        ctx.font = '700 84px Poppins, "Segoe UI", sans-serif';
        ctx.fillText('I love you', 512, 145);

        ctx.font = '700 118px "Great Vibes", Poppins, cursive';
        ctx.fillStyle = '#ffd1e3';
        ctx.fillText('Nour', 512, 265);

        // Arabic: "Mere dil mein bas tum hi ho" right under Nour
        ctx.direction = 'rtl';
        ctx.font = '700 54px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillStyle = '#ff99bb';
        ctx.fillText('في قلبي لا يوجد سواكِ', 512, 395);

        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        this.textMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
        this.textMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), this.textMat);
        this.textMesh.position.set(0, 0.05, 0.58);
        this.group.add(this.textMesh);

        this.mode = 'idle'; this.t = 0; this.dispT = 0;
    }

    start() {
        this.mode = 'grow'; this.t = 0; this.dispT = 0;
        this.mat.uniforms.uProg.value = 0; this.mat.uniforms.uDisperse.value = 0; this.mat.uniforms.uAlpha.value = 1;
        this.textMat.opacity = 0;
        this.group.visible = true;
    }
    disappear() { if (this.mode !== 'idle') { this.mode = 'disperse'; this.dispT = 0; } }
    hide() { this.mode = 'idle'; this.group.visible = false; }

    update(dt, time, pulse) {
        if (!this.group.visible) return;
        this.group.rotation.y = Math.sin(time * 0.65) * 0.20;
        this.group.scale.setScalar(pulse);
        if (this.mode === 'grow') {
            this.t += dt;
            this.mat.uniforms.uProg.value = easeInOut(this.t / 3.0);
            this.textMat.opacity = easeInOut((this.t - 1.0) / 1.2);
        } else if (this.mode === 'disperse') {
            this.dispT += dt;
            const p = clamp01(this.dispT / 2.0);
            this.mat.uniforms.uDisperse.value = p;
            this.textMat.opacity = Math.max(0, 1 - p * 2.2);
            if (p >= 1) this.hide();
        }
    }
}

const sweetHeart = new SweetParticleHeart();
scene.add(sweetHeart.group);

// ------------------------------------------------------------------
// 3. LUXURY FULL 3D PEONY BOUQUET (9 Lush Peonies + Baby's Breath!)
// ------------------------------------------------------------------
class PeonyBouquet {
    constructor() {
        this.group = new THREE.Group();
        this.group.position.set(isMobile ? 0.65 : 1.15, -0.28, 0);
        this.group.rotation.z = -0.24;
        this.group.visible = false;

        this.solidMats = [];

        // 1. Matte Dusty-Pink Paper Wrap
        const outerPaper = new THREE.MeshStandardMaterial({
            color: 0xa67c76, roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide, transparent: true, opacity: 0
        });
        const innerPaper = new THREE.MeshStandardMaterial({
            color: 0xc9a39c, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, transparent: true, opacity: 0
        });
        this.solidMats.push(outerPaper, innerPaper);

        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.30, 2.9, 28, 1, true), outerPaper);
        cone.rotation.x = Math.PI;
        cone.position.y = -0.62;
        this.group.add(cone);

        // Layered back paper sheets
        const fanGeo = new THREE.PlaneGeometry(1.65, 2.25);
        [
            { x: -0.68, y: 0.90, z: -0.45, rx: -0.08, ry:  0.28, rz:  0.42, m: outerPaper },
            { x:  0.68, y: 0.90, z: -0.45, rx: -0.08, ry: -0.28, rz: -0.42, m: outerPaper },
            { x: -0.28, y: 1.24, z: -0.54, rx: -0.10, ry:  0.12, rz:  0.18, m: innerPaper },
            { x:  0.28, y: 1.24, z: -0.54, rx: -0.10, ry: -0.12, rz: -0.18, m: innerPaper },
        ].forEach(f => {
            const m = new THREE.Mesh(fanGeo, f.m);
            m.position.set(f.x, f.y, f.z);
            m.rotation.set(f.rx, f.ry, f.rz);
            this.group.add(m);
        });

        // 2. Satin Ribbon & Flowing Bow
        const ribMat = new THREE.MeshStandardMaterial({
            color: 0xd9668c, roughness: 0.42, metalness: 0.05, transparent: true, opacity: 0
        });
        this.solidMats.push(ribMat);

        const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 12, 32), ribMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = -1.06;
        this.group.add(band);

        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 12), ribMat);
        knot.position.set(0, -1.06, 0.45);
        const loopGeo = new THREE.TorusGeometry(0.21, 0.044, 10, 24);
        const loopL = new THREE.Mesh(loopGeo, ribMat);
        loopL.position.set(-0.22, -1.04, 0.43); loopL.rotation.set(0.2,  0.35,  0.25);
        const loopR = new THREE.Mesh(loopGeo, ribMat);
        loopR.position.set( 0.22, -1.04, 0.43); loopR.rotation.set(0.2, -0.35, -0.25);

        const tailCurveL = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.04, -1.08, 0.45),
            new THREE.Vector3(-0.22, -1.54, 0.47),
            new THREE.Vector3(-0.14, -2.04, 0.43),
        ]);
        const tailCurveR = new THREE.CatmullRomCurve3([
            new THREE.Vector3( 0.04, -1.08, 0.45),
            new THREE.Vector3( 0.24, -1.56, 0.47),
            new THREE.Vector3( 0.18, -2.08, 0.43),
        ]);
        const tailL = new THREE.Mesh(new THREE.TubeGeometry(tailCurveL, 14, 0.032, 6, false), ribMat);
        const tailR = new THREE.Mesh(new THREE.TubeGeometry(tailCurveR, 14, 0.032, 6, false), ribMat);
        this.group.add(knot, loopL, loopR, tailL, tailR);

        // 3. Rich Green Foliage Leaves
        const leafShape = new THREE.Shape();
        leafShape.moveTo(0, 0);
        leafShape.quadraticCurveTo(0.25, 0.28, 0.58, 0.08);
        leafShape.quadraticCurveTo(0.25, -0.22, 0, 0);
        const leafGeo = new THREE.ShapeGeometry(leafShape);
        const leafMat = new THREE.MeshStandardMaterial({
            color: 0x355c3e, roughness: 0.78, side: THREE.DoubleSide, transparent: true, opacity: 0
        });
        this.solidMats.push(leafMat);

        [
            [-1.02, 0.98, -0.15, 2.55], [ 1.02, 1.02, -0.15, 0.55],
            [-0.82, 1.62, -0.20, 2.05], [ 0.84, 1.58, -0.20, 1.05],
            [-0.18, 1.88, -0.22, 1.60], [ 0.24, 1.86, -0.22, 1.38],
            [-1.10, 0.58,  0.02, 2.88], [ 1.10, 0.62,  0.02, 0.22],
            [ 0.00, 1.94, -0.24, 1.50],
        ].forEach(([lx, ly, lz, rotZ]) => {
            const lf = new THREE.Mesh(leafGeo, leafMat);
            lf.position.set(lx, ly, lz);
            lf.rotation.set(0.15, 0, rotZ);
            this.group.add(lf);
        });

        // 4. NINE BIG FLUFFY 3D PEONY BLOOMS (Cupped Petals + Soft Golden Center!)
        const petalGeo = new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 0.92, 0.20, Math.PI * 0.72);
        const pCoreMat  = new THREE.MeshStandardMaterial({ color: 0xa82448, emissive: 0x260510, roughness: 0.72, side: THREE.DoubleSide, transparent: true, opacity: 0 });
        const pMidMat   = new THREE.MeshStandardMaterial({ color: 0xd44b72, emissive: 0x2a0814, roughness: 0.70, side: THREE.DoubleSide, transparent: true, opacity: 0 });
        const pOuterMat = new THREE.MeshStandardMaterial({ color: 0xeb7898, emissive: 0x240a12, roughness: 0.70, side: THREE.DoubleSide, transparent: true, opacity: 0 });
        const pEdgeMat  = new THREE.MeshStandardMaterial({ color: 0xf5adc0, emissive: 0x1e0810, roughness: 0.72, side: THREE.DoubleSide, transparent: true, opacity: 0 });
        const goldCenterMat = new THREE.MeshStandardMaterial({ color: 0xf7d57c, emissive: 0x4a3508, roughness: 0.6, transparent: true, opacity: 0 });
        this.solidMats.push(pCoreMat, pMidMat, pOuterMat, pEdgeMat, goldCenterMat);

        const buildOnePeony = (scale) => {
            const fl = new THREE.Group();
            // Soft golden stamen center
            const center = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), goldCenterMat);
            center.position.z = 0.16;
            fl.add(center);

            const layers = [
                { count: 6,  r: 0.04, tilt: 0.25, s: 0.56, z: 0.15, mat: pCoreMat  },
                { count: 8,  r: 0.10, tilt: 0.48, s: 0.78, z: 0.11, mat: pMidMat   },
                { count: 10, r: 0.17, tilt: 0.74, s: 0.98, z: 0.06, mat: pOuterMat },
                { count: 12, r: 0.23, tilt: 0.96, s: 1.15, z: 0.00, mat: pEdgeMat  },
            ];
            layers.forEach((ly, li) => {
                for (let i = 0; i < ly.count; i++) {
                    const ang = (i / ly.count) * TAU + li * 0.52;
                    const p = new THREE.Mesh(petalGeo, ly.mat);
                    p.position.set(Math.cos(ang) * ly.r, Math.sin(ang) * ly.r, ly.z);
                    p.rotation.set(Math.sin(ang) * ly.tilt, -Math.cos(ang) * ly.tilt, ang + Math.PI * 0.5);
                    p.scale.setScalar(ly.s);
                    fl.add(p);
                }
            });
            fl.scale.setScalar(scale);
            return fl;
        };

        // 9 Peonies arranged in a lush full dome sitting proudly above the cone!
        this.peonies = [];
        [
            { x:  0.00, y: 1.12, z: 0.52, s: 1.14, rx:  0.08, ry:  0.00 }, // Center hero
            { x: -0.58, y: 0.92, z: 0.46, s: 1.02, rx:  0.14, ry: -0.26 }, // Front-left
            { x:  0.58, y: 0.94, z: 0.46, s: 1.02, rx:  0.14, ry:  0.26 }, // Front-right
            { x:  0.00, y: 0.66, z: 0.56, s: 0.96, rx:  0.28, ry:  0.00 }, // Front-bottom (overlaps cone rim!)
            { x: -0.96, y: 1.18, z: 0.22, s: 0.92, rx:  0.05, ry: -0.42 }, // Far-left
            { x:  0.96, y: 1.20, z: 0.22, s: 0.92, rx:  0.05, ry:  0.42 }, // Far-right
            { x: -0.46, y: 1.54, z: 0.24, s: 0.96, rx: -0.14, ry: -0.18 }, // Top-left
            { x:  0.46, y: 1.54, z: 0.24, s: 0.96, rx: -0.14, ry:  0.18 }, // Top-right
            { x:  0.00, y: 1.72, z: 0.12, s: 0.90, rx: -0.22, ry:  0.00 }, // Top crown
        ].forEach((b) => {
            const p = buildOnePeony(b.s);
            p.position.set(b.x, b.y, b.z);
            p.rotation.set(b.rx, b.ry, 0);
            this.group.add(p);
            this.peonies.push({ mesh: p, baseScale: b.s });
        });

        // 5. Cute White Baby's Breath (Gypsophila) pearl buds tucked between peonies
        const pearlGeo = new THREE.SphereGeometry(0.042, 8, 8);
        const pearlMat = new THREE.MeshStandardMaterial({
            color: 0xffeef4, emissive: 0x33222a, roughness: 0.5, transparent: true, opacity: 0
        });
        this.solidMats.push(pearlMat);
        for (let i = 0; i < 28; i++) {
            const ang = (i / 28) * TAU + Math.random() * 0.3;
            const rad = 0.55 + Math.random() * 0.72;
            const pr = new THREE.Mesh(pearlGeo, pearlMat);
            pr.position.set(Math.cos(ang) * rad, 1.18 + Math.sin(ang) * rad * 0.65, 0.35 + (Math.random() - 0.5) * 0.35);
            this.group.add(pr);
        }

        // 6. Delicate Floating Pink Petals drifting above the bouquet
        const pCount = 55;
        this.floatPos = new Float32Array(pCount * 3);
        this.floatData = [];
        for (let i = 0; i < pCount; i++) {
            this.floatPos[i * 3]     = (Math.random() - 0.5) * 2.2;
            this.floatPos[i * 3 + 1] = 1.6 + Math.random() * 1.6;
            this.floatPos[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
            this.floatData.push({ vy: 0.18 + Math.random() * 0.22, ph: Math.random() * TAU });
        }
        this.floatGeo = new THREE.BufferGeometry();
        this.floatGeo.setAttribute('position', new THREE.BufferAttribute(this.floatPos, 3).setUsage(THREE.DynamicDrawUsage));
        this.floatMat = new THREE.PointsMaterial({
            map: sakuraTex, color: 0xe87a9c, size: 0.14, transparent: true, opacity: 0,
            depthWrite: false, blending: THREE.NormalBlending,
        });
        this.group.add(new THREE.Points(this.floatGeo, this.floatMat));

        this.mode = 'idle'; this.t = 0; this.dispT = 0;
    }

    start() {
        this.mode = 'grow'; this.t = 0; this.dispT = 0;
        this.group.visible = true;
    }
    disappear() { if (this.mode !== 'idle') { this.mode = 'disperse'; this.dispT = 0; } }
    hide() { this.mode = 'idle'; this.group.visible = false; }

    update(dt, time) {
        if (!this.group.visible) return;
        this.group.rotation.y = Math.sin(time * 0.55) * 0.24;
        this.group.position.y = -0.28 + Math.sin(time * 1.4) * 0.05;

        const baseGrpScale = isMobile ? 0.72 : 0.86;
        if (this.mode === 'grow') {
            this.t += dt;
            const wrapOp = easeInOut(this.t / 1.5);
            this.group.scale.setScalar(baseGrpScale * (0.45 + 0.55 * wrapOp));
            for (const m of this.solidMats) m.opacity = wrapOp;
            this.peonies.forEach((p, idx) => {
                const bp = easeInOut((this.t - 0.2 - idx * 0.14) / 1.1);
                p.mesh.scale.setScalar(p.baseScale * Math.max(0.01, bp));
            });
            this.floatMat.opacity = easeInOut((this.t - 1.2) / 1.0) * 0.75;
        } else if (this.mode === 'disperse') {
            this.dispT += dt;
            const p = clamp01(this.dispT / 1.8);
            const fade = Math.max(0, 1 - p);
            this.group.scale.setScalar(baseGrpScale * (1 + p * 0.12));
            for (const m of this.solidMats) m.opacity = fade;
            this.floatMat.opacity = fade * 0.75;
            if (p >= 1) { this.hide(); return; }
        }

        for (let i = 0; i < this.floatData.length; i++) {
            const d = this.floatData[i];
            this.floatPos[i * 3]     += Math.sin(time * 1.6 + d.ph) * 0.12 * dt;
            this.floatPos[i * 3 + 1] += d.vy * dt;
            if (this.floatPos[i * 3 + 1] > 3.3) {
                this.floatPos[i * 3]     = (Math.random() - 0.5) * 1.8;
                this.floatPos[i * 3 + 1] = 1.5 + Math.random() * 0.4;
            }
        }
        this.floatGeo.attributes.position.needsUpdate = true;
    }
}

const peonyBouquet = new PeonyBouquet();
scene.add(peonyBouquet.group);
// ------------------------------------------------------------------
// 4. REALISTIC LAYERED 3D ROSE BUILDER
// ------------------------------------------------------------------
function buildPretty3DRose() {
    const rose = new THREE.Group();
    const mats = [];

    const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.34, 0), new THREE.Vector3(0.02, -0.14, 0.01),
        new THREE.Vector3(-0.01, 0.06, 0), new THREE.Vector3(0, 0.20, 0),
    ]);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x22a858, roughness: 0.6, transparent: true, opacity: 0 });
    mats.push(stemMat);
    rose.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 16, 0.016, 8, false), stemMat));

    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.07, 0.06, 0.14, 0.02);
    leafShape.quadraticCurveTo(0.07, -0.04, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71, side: THREE.DoubleSide, roughness: 0.5, transparent: true, opacity: 0 });
    mats.push(leafMat);

    const leaf1 = new THREE.Mesh(leafGeo, leafMat);
    leaf1.position.set(0.01, -0.08, 0); leaf1.rotation.set(0.2, 0.3, 0.45);
    const leaf2 = new THREE.Mesh(leafGeo, leafMat);
    leaf2.position.set(-0.01, -0.18, 0); leaf2.rotation.set(-0.2, Math.PI - 0.3, 0.55);
    rose.add(leaf1, leaf2);

    const petalGeo = new THREE.SphereGeometry(0.11, 12, 10, 0, Math.PI * 0.85, 0.25, Math.PI * 0.62);
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xd9043d, emissive: 0x550018, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0 });
    const outerMat = new THREE.MeshStandardMaterial({ color: 0xff2a66, emissive: 0x660022, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0 });
    mats.push(innerMat, outerMat);

    const head = new THREE.Group();
    head.position.y = 0.24;
    rose.add(head);

    [
        { count: 4, r: 0.02, tilt: 0.18, scale: 0.65, mat: innerMat, y: 0.03 },
        { count: 5, r: 0.04, tilt: 0.45, scale: 0.90, mat: innerMat, y: 0.01 },
        { count: 7, r: 0.06, tilt: 0.78, scale: 1.15, mat: outerMat, y: -0.01 },
    ].forEach((ly, li) => {
        for (let i = 0; i < ly.count; i++) {
            const ang = (i / ly.count) * TAU + li * 0.6;
            const p = new THREE.Mesh(petalGeo, ly.mat);
            p.position.set(Math.cos(ang) * ly.r, ly.y, Math.sin(ang) * ly.r);
            p.rotation.y = -ang; p.rotation.z = ly.tilt; p.scale.setScalar(ly.scale);
            head.add(p);
        }
    });

    return { rose, mats };
}

function makeSpeechPlane(text, glowHex, width = 4.0) {
    const cv = document.createElement('canvas');
    cv.width = 1280; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.font = '700 76px Poppins, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = glowHex; ctx.shadowBlur = 18;
    ctx.fillText(text, 640, 128);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
    return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.2), mat), mat };
}

function findBones(root) {
    const bones = {
        head: null, chest: null,
        armL: null, armR: null, foreL: null, foreR: null,
        handL: null, handR: null,
        legL: null, legR: null, kneeL: null, kneeR: null,
    };
    root.traverse((obj) => {
        if (!obj.isBone) return;
        const n = obj.name.toLowerCase();
        if (!bones.head && n.includes('head') && !n.includes('end')) bones.head = obj;
        if (!bones.chest && (n.includes('chest') || n.includes('spine'))) bones.chest = obj;
        if (!bones.armL && (n.includes('l_upperarm') || n.includes('leftarm') || n.includes('upper_arm.l'))) bones.armL = obj;
        if (!bones.armR && (n.includes('r_upperarm') || n.includes('rightarm') || n.includes('upper_arm.r'))) bones.armR = obj;
        if (!bones.foreL && (n.includes('l_lowerarm') || n.includes('leftforearm') || n.includes('lower_arm.l'))) bones.foreL = obj;
        if (!bones.foreR && (n.includes('r_lowerarm') || n.includes('rightforearm') || n.includes('lower_arm.r'))) bones.foreR = obj;
        if (!bones.handL && (n.includes('l_hand') || n.includes('lefthand'))) bones.handL = obj;
        if (!bones.handR && (n.includes('r_hand') || n.includes('righthand'))) bones.handR = obj;
        if (!bones.legL && (n.includes('l_upperleg') || n.includes('leftupleg') || n.includes('upper_leg.l'))) bones.legL = obj;
        if (!bones.legR && (n.includes('r_upperleg') || n.includes('rightupleg') || n.includes('upper_leg.r'))) bones.legR = obj;
        if (!bones.kneeL && (n.includes('l_lowerleg') || n.includes('leftleg') || n.includes('lower_leg.l'))) bones.kneeL = obj;
        if (!bones.kneeR && (n.includes('r_lowerleg') || n.includes('rightleg') || n.includes('lower_leg.r'))) bones.kneeR = obj;
    });
    return bones;
}

// ------------------------------------------------------------------
// 5. 3D ANIME COUPLE STORY (Spaced Away From Photo, No Coffee!)
// ------------------------------------------------------------------
class AnimeCoupleStory {
    constructor() {
        this.group = new THREE.Group();
        this.group.position.set(0, -0.35, 0);
        this.group.visible = false;

        this.girl = new THREE.Group();
        this.girl.position.x = -0.46;
        this.group.add(this.girl);

        this.boy = new THREE.Group();
        this.boy.position.x = 0.46;
        this.group.add(this.boy);

        this.girlBones = {};
        this.boyBones = {};
        this.isWalking = false;

        const builtRose = buildPretty3DRose();
        this.rose = builtRose.rose;
        this.roseMats = builtRose.mats;
        this.group.add(this.rose);

        const rdCount = 160;
        const rdPos = new Float32Array(rdCount * 3);
        const rdVel = new Float32Array(rdCount * 3);
        const rdCol = new Float32Array(rdCount * 3);
        for (let i = 0; i < rdCount; i++) {
            const isHead = i < 110;
            rdPos[i * 3] = (Math.random() - 0.5) * (isHead ? 0.28 : 0.06);
            rdPos[i * 3 + 1] = isHead ? (0.18 + Math.random() * 0.24) : (-0.30 + Math.random() * 0.48);
            rdPos[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
            const ang = Math.random() * TAU; const spd = 0.25 + Math.random() * 0.75;
            rdVel[i * 3] = Math.cos(ang) * spd; rdVel[i * 3 + 1] = 0.35 + Math.random() * 0.85; rdVel[i * 3 + 2] = Math.sin(ang) * spd;
            if (isHead) { rdCol[i * 3] = 1.0; rdCol[i * 3 + 1] = 0.20; rdCol[i * 3 + 2] = 0.45; }
            else        { rdCol[i * 3] = 0.2; rdCol[i * 3 + 1] = 0.95; rdCol[i * 3 + 2] = 0.55; }
        }
        const rdGeo = new THREE.BufferGeometry();
        rdGeo.setAttribute('position', new THREE.BufferAttribute(rdPos, 3));
        rdGeo.setAttribute('aVel', new THREE.BufferAttribute(rdVel, 3));
        rdGeo.setAttribute('aCol', new THREE.BufferAttribute(rdCol, 3));
        this.roseDotsMat = new THREE.ShaderMaterial({
            uniforms: { uProg: { value: 0 }, uAlpha: { value: 0 }, uScale: uScaleU },
            vertexShader: /* glsl */ `
              uniform float uProg, uAlpha, uScale;
              attribute vec3 aVel, aCol;
              varying vec3 vC; varying float vA;
              void main(){
                vec3 p = position + aVel * uProg;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = 0.075 * (1.0 - uProg * 0.5) * uScale / -mv.z;
                vC = aCol; vA = uAlpha * (1.0 - uProg);
              }`,
            fragmentShader: /* glsl */ `
              varying vec3 vC; varying float vA;
              void main(){
                float d = length(gl_PointCoord - 0.5);
                if (d > 0.5 || vA <= 0.005) discard;
                gl_FragColor = vec4(vC * 1.4, smoothstep(0.5, 0.05, d) * vA);
              }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        this.roseDots = new THREE.Points(rdGeo, this.roseDotsMat);
        this.group.add(this.roseDots);

        this.speechBoy = makeSpeechPlane('I love you Nour ❤️', '#4dc3ff', 3.7);
        this.speechBoy.mesh.position.set(0.55, 2.35, 0.25);
        this.speechGirl = makeSpeechPlane('I loveee you too 😭😭', '#ff4fa3', 4.3);
        this.speechGirl.mesh.position.set(-0.45, 2.35, 0.25);
        this.group.add(this.speechBoy.mesh, this.speechGirl.mesh);

        this.mode = 'idle'; this.t = 0; this.opacity = 0; this.opacityTarget = 0;
    }

    async loadModels() {
        const loader = new GLTFLoader();
        const draco = new DRACOLoader();
        draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
        loader.setDRACOLoader(draco);

        const loadOne = (url, targetHeight) => new Promise((res, rej) => {
            loader.load(url, (gltf) => {
                const model = gltf.scene;
                const box = new THREE.Box3().setFromObject(model);
                const size = box.getSize(new THREE.Vector3());
                const scale = targetHeight / Math.max(size.y, 0.001);
                model.scale.setScalar(scale);
                const box2 = new THREE.Box3().setFromObject(model);
                const center = box2.getCenter(new THREE.Vector3());
                model.position.set(-center.x, -1.65 - box2.min.y, -center.z);
                res(model);
            }, undefined, rej);
        });

        try {
            const [nourModel, hrushiModel] = await Promise.all([
                loadOne('nour.glb', 3.15),
                loadOne('hrushi.glb', 3.35),
            ]);
            this.girl.add(nourModel);
            this.boy.add(hrushiModel);
            this.girlBones = findBones(nourModel);
            this.boyBones = findBones(hrushiModel);
        } catch (err) {
            console.error('GLB Load Error:', err);
            notice('nour.glb ya hrushi.glb load nahi hui. Check kar ki dono files index.html ke same folder me hain.');
        }
    }

    startOpeningWalk() {
        this.mode = 'openingWalk'; this.t = 0; this.opacityTarget = 1;
        this.group.position.set(0, -0.35, 0); this.group.scale.setScalar(1); this.group.rotation.set(0, 0, 0);
        this.group.visible = true;
    }
    startPropose() {
        this.mode = 'propose'; this.t = 0; this.opacityTarget = 1;
        this.roseDotsMat.uniforms.uAlpha.value = 0; this.roseDotsMat.uniforms.uProg.value = 0;
        this.group.visible = true;
    }
    watchSide() { this.mode = 'watchSide'; this.t = 0; this.opacityTarget = 1; this.group.visible = true; }
    leadWalk()  { this.mode = 'leadWalk';  this.t = 0; this.opacityTarget = 1; this.group.visible = true; }
    startHug()  { this.mode = 'hug';       this.t = 0; this.opacityTarget = 1; this.group.visible = true; }
    hide()      { this.opacityTarget = 0;  this.isWalking = false; }

    _poseArms(bones, { lZ = -1.32, rZ = 1.32, lY = -0.06, rY = 0.06, fLY = -0.22, fRY = 0.22 } = {}) {
        if (bones.armL)  bones.armL.rotation.set(0, lY, lZ, 'YXZ');
        if (bones.armR)  bones.armR.rotation.set(0, rY, rZ, 'YXZ');
        if (bones.foreL) bones.foreL.rotation.set(0, fLY, 0);
        if (bones.foreR) bones.foreR.rotation.set(0, fRY, 0);
    }

    _poseLegs(bones, phase, intensity = 0) {
        const s = Math.sin(phase) * intensity;
        const bendL = Math.max(0, -Math.cos(phase)) * 0.45 * intensity;
        const bendR = Math.max(0, Math.cos(phase)) * 0.45 * intensity;
        if (bones.legL)  { bones.legL.rotation.x = s * 0.40; bones.legL.rotation.z = 0; }
        if (bones.legR)  { bones.legR.rotation.x = -s * 0.40; bones.legR.rotation.z = 0; }
        if (bones.kneeL) bones.kneeL.rotation.x = -bendL;
        if (bones.kneeR) bones.kneeR.rotation.x = -bendR;
    }

    update(dt, time) {
        this.opacity += (this.opacityTarget - this.opacity) * (1 - Math.exp(-dt * 2.8));
        this.group.visible = this.opacity > 0.005;
        if (!this.group.visible) { this.isWalking = false; return; }

        this.t += dt;
        this.isWalking = false;
        this.speechBoy.mat.opacity = 0;
        this.speechGirl.mat.opacity = 0;

        if (this.boyBones.chest)  this.boyBones.chest.rotation.x  = Math.sin(time * 2.2) * 0.02;
        if (this.girlBones.chest) this.girlBones.chest.rotation.x = Math.sin(time * 2.2 + 0.8) * 0.02;

        const fadeScale = 0.85 + 0.15 * this.opacity;
        // Positioned cleanly away from the photo/heart/bouquet on the far left!
        const watchX = isMobile ? -2.20 : -3.55;
        const watchY = -0.88;
        const watchScale = isMobile ? 0.50 : 0.62;

        if (this.mode === 'openingWalk') {
            this.isWalking = true;
            for (const rm of this.roseMats) rm.opacity = 0;
            this.roseDotsMat.uniforms.uAlpha.value = 0;

            this.girl.position.set(-0.46, 0, 0);
            this.boy.position.set(0.46, 0, 0);
            this.girl.rotation.y = 0.32;
            this.boy.rotation.y = 0.32;

            const walkBob = Math.abs(Math.sin(this.t * 6.5)) * 0.06;
            this.group.position.set(0, -0.35 + walkBob, 0);
            this.group.scale.setScalar(fadeScale);

            this._poseLegs(this.boyBones, this.t * 6.5, 1);
            this._poseLegs(this.girlBones, this.t * 6.5 + 0.35, 1);

            const outerSwing = Math.sin(this.t * 6.5) * 0.32;
            this._poseArms(this.boyBones,  { lZ: -1.32, lY: -0.06 - outerSwing, fLY: -0.22, rZ: 1.08, rY: 0.28, fRY: 0.25 });
            this._poseArms(this.girlBones, { lZ: -1.08, lY: -0.28, fLY: -0.25, rZ: 1.32, rY: 0.06 + outerSwing, fRY: 0.22 });

        } else if (this.mode === 'propose') {
            const giveP = easeInOut(this.t / 1.8);
            const takeP = easeInOut((this.t - 3.4) / 1.2);
            const dotP  = easeInOut((this.t - 5.8) / 1.5);
            const holdP = easeInOut((this.t - 7.2) / 1.4);
            const moveP = easeInOut((this.t - 8.0) / 1.6);

            const boyStepWalk = Math.sin(clamp01(this.t / 1.8) * Math.PI);
            const coupleWalk = Math.sin(clamp01((this.t - 7.8) / 1.8) * Math.PI);
            if (coupleWalk > 0.1) this.isWalking = true;

            this.boy.position.set(1.35 - giveP * 0.35 - holdP * 0.54, 0, 0);
            this.girl.position.set(-1.15 + holdP * 0.69, 0, 0);
            this.boy.rotation.y = -0.60 + moveP * 1.05;
            this.girl.rotation.y = 0.60 + moveP * 0.10;

            const walkBob = Math.abs(Math.sin(this.t * 6.5)) * 0.06 * coupleWalk;
            this.group.position.set(moveP * watchX, -0.35 + moveP * (watchY + 0.35) + walkBob, 0);
            this.group.scale.setScalar((1 - moveP * (1 - watchScale)) * fadeScale);
            this.group.rotation.y = Math.sin(time * 0.6) * 0.06 * (1 - moveP);

            this._poseLegs(this.boyBones, this.t * 6.5, Math.max(boyStepWalk * 0.7, coupleWalk));
            this._poseLegs(this.girlBones, this.t * 6.5 + 0.35, coupleWalk);

            const outerSwing = Math.sin(this.t * 6.5) * 0.32 * coupleWalk;
            this._poseArms(this.boyBones, {
                lZ: -1.32, lY: -0.06 - outerSwing, fLY: -0.22,
                rZ: 1.32 - giveP * 0.68 + holdP * 0.44,
                rY: 0.06 + giveP * 0.78 * (1 - holdP) + holdP * 0.25,
                fRY: 0.22 + giveP * 0.35 * (1 - holdP),
            });
            this._poseArms(this.girlBones, {
                lZ: -1.32 + takeP * 0.65 - holdP * 0.42,
                lY: -0.06 - takeP * 0.78 * (1 - holdP) - holdP * 0.25,
                fLY: -0.22 - takeP * 0.35 * (1 - holdP),
                rZ: 1.32, rY: 0.06 + outerSwing, fRY: 0.22,
            });

            if (this.girlBones.head) this.girlBones.head.rotation.set(0.04, 0, 0);
            if (this.boyBones.head)  this.boyBones.head.rotation.set(0.04, 0, 0);

            const pBoy = new THREE.Vector3(this.boy.position.x - 0.5, 0.2, 0.4);
            const pGirl = new THREE.Vector3(this.girl.position.x + 0.5, 0.2, 0.4);
            if (this.boyBones.handR) { this.boyBones.handR.getWorldPosition(pBoy); this.group.worldToLocal(pBoy); }
            if (this.girlBones.handL) { this.girlBones.handL.getWorldPosition(pGirl); this.group.worldToLocal(pGirl); }
            this.rose.position.lerpVectors(pBoy, pGirl, takeP);
            this.rose.position.y += 0.12;
            this.rose.rotation.set(0.15, time * 0.5, 0.25 - takeP * 0.45);
            this.roseDots.position.copy(this.rose.position);

            const roseMeshOp = this.opacity * (1 - clamp01(dotP * 2.2));
            for (const rm of this.roseMats) rm.opacity = roseMeshOp;
            this.roseDotsMat.uniforms.uProg.value = dotP;
            this.roseDotsMat.uniforms.uAlpha.value = (dotP > 0.005 && dotP < 0.99) ? this.opacity : 0;

            const bIn = easeInOut((this.t - 1.4) / 0.7);
            const bOut = 1 - easeInOut((this.t - 3.4) / 0.6);
            this.speechBoy.mat.opacity = bIn * bOut * this.opacity;
            this.speechBoy.mesh.position.y = 2.25 + Math.sin(time * 2.5) * 0.05;

            const gIn = easeInOut((this.t - 4.0) / 0.7);
            const gOut = 1 - easeInOut((this.t - 6.1) / 0.6);
            this.speechGirl.mat.opacity = gIn * gOut * this.opacity;
            this.speechGirl.mesh.position.y = 2.25 + Math.sin(time * 2.5 + 1) * 0.05;

        } else if (this.mode === 'watchSide' || this.mode === 'leadWalk') {
            for (const rm of this.roseMats) rm.opacity = 0;
            this.roseDotsMat.uniforms.uAlpha.value = 0;

            const walk = this.mode === 'leadWalk';
            this.isWalking = walk;
            const walkAmt = walk ? 1 : 0;
            const walkBob = walk ? Math.abs(Math.sin(this.t * 6.5)) * 0.06 : 0;

            this.group.position.set(watchX, watchY + walkBob, 0);
            this.group.scale.setScalar(watchScale * fadeScale);
            this.group.rotation.y = Math.sin(time * 0.5) * 0.04;

            this.girl.position.set(-0.46, 0, 0);
            this.boy.position.set(0.46, 0, 0);
            this.girl.rotation.y = 0.65;
            this.boy.rotation.y = 0.45;

            this._poseLegs(this.boyBones, this.t * 6.5, walkAmt);
            this._poseLegs(this.girlBones, this.t * 6.5 + 0.35, walkAmt);

            const outerSwing = Math.sin(this.t * 6.5) * 0.32 * walkAmt;
            this._poseArms(this.boyBones,  { lZ: -1.32, lY: -0.06 - outerSwing, fLY: -0.22, rZ: 1.08, rY: 0.28, fRY: 0.25 });
            this._poseArms(this.girlBones, { lZ: -1.08, lY: -0.28, fLY: -0.25, rZ: 1.32, rY: 0.06 + outerSwing, fRY: 0.22 });

            if (this.girlBones.head) this.girlBones.head.rotation.set(-0.14, 0, 0);
            if (this.boyBones.head)  this.boyBones.head.rotation.set(-0.12, 0, 0);

        } else if (this.mode === 'hug') {
            for (const rm of this.roseMats) rm.opacity = 0;
            this.roseDotsMat.uniforms.uAlpha.value = 0;

            const hugP = easeInOut(this.t / 1.6);
            const stepWalk = Math.sin(clamp01(this.t / 1.6) * Math.PI);

            this.group.position.set(watchX, watchY, 0.35);
            this.group.scale.setScalar(watchScale * 1.08 * fadeScale);

            this.girl.position.set(-0.68 + hugP * 0.44, 0, 0);
            this.boy.position.set(0.68 - hugP * 0.44, 0, 0);
            this.girl.rotation.y = 0.85 + hugP * 0.65;
            this.boy.rotation.y = -0.85 - hugP * 0.65;

            this._poseLegs(this.boyBones, this.t * 6.0, stepWalk * 0.6);
            this._poseLegs(this.girlBones, this.t * 6.0 + 0.4, stepWalk * 0.6);

            this._poseArms(this.boyBones, {
                lZ: -1.32 + hugP * 0.65, rZ: 1.32 - hugP * 0.65,
                lY: -hugP * 1.15, rY: hugP * 1.15,
                fLY: -hugP * 0.85, fRY: hugP * 0.85,
            });
            this._poseArms(this.girlBones, {
                lZ: -1.32 + hugP * 0.70, rZ: 1.32 - hugP * 0.70,
                lY: -hugP * 1.15, rY: hugP * 1.15,
                fLY: -hugP * 0.85, fRY: hugP * 0.85,
            });

            if (this.girlBones.head) this.girlBones.head.rotation.set(0.05, 0, -hugP * 0.12);
            if (this.boyBones.head)  this.boyBones.head.rotation.set(0.08, 0, hugP * 0.12);
            this.group.rotation.y = Math.sin(time * 0.6) * 0.14;
        }
    }
}

const coupleStory = new AnimeCoupleStory();
scene.add(coupleStory.group);

// ------------------------------------------------------------------
// 6. 3D DRONE-DOT BOTTOM CAPTION
// ------------------------------------------------------------------
class DotCaption {
    constructor(scene) {
        this.count = isMobile ? 3800 : 6500;
        this.posA = new Float32Array(this.count * 3);
        this.posB = new Float32Array(this.count * 3);
        this.col = new Float32Array(this.count * 3);
        const rnd4 = new Float32Array(this.count * 4);
        for (let i = 0; i < rnd4.length; i++) rnd4[i] = Math.random();
        for (let i = 0; i < this.count; i++) {
            this.posA[i * 3] = (Math.random() - 0.5) * 8;
            this.posA[i * 3 + 1] = -3.3 + (Math.random() - 0.5) * 1.2;
            this.posA[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
        }
        this.posB.set(this.posA);

        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
        g.setAttribute('aPosA', new THREE.BufferAttribute(this.posA, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aPosB', new THREE.BufferAttribute(this.posB, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aRand', new THREE.BufferAttribute(rnd4, 4));
        this.geo = g;

        this.mat = new THREE.ShaderMaterial({
            uniforms: { uMix: { value: 1 }, uAlpha: { value: 0 }, uTime: uTimeU, uScale: uScaleU, uSize: { value: 0.028 } },
            vertexShader: /* glsl */ `
              uniform float uMix, uAlpha, uTime, uScale, uSize;
              attribute vec3 aPosA, aPosB, aCol; attribute vec4 aRand;
              varying vec3 vC; varying float vA;
              void main(){
                float delay = aRand.x * 0.35;
                float t = clamp((uMix - delay) / 0.65, 0.0, 1.0);
                float e = t*t*t*(t*(t*6.0-15.0)+10.0);
                vec3 p = mix(aPosA, aPosB, e) + (aRand.yzw - 0.5) * 0.8 * sin(e * 3.14159265);
                p += 0.006 * vec3(sin(uTime*1.8 + aRand.x*30.0), cos(uTime*1.5 + aRand.y*30.0), 0.0);
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = uSize * (0.75 + 0.5 * aRand.w) * uScale / -mv.z;
                vC = aCol * (0.9 + 0.1 * sin(uTime * 3.5 + aRand.x * 50.0));
                vA = uAlpha;
              }`,
            fragmentShader: /* glsl */ `
              varying vec3 vC; varying float vA;
              void main(){
                float d = length(gl_PointCoord - 0.5);
                if (d > 0.5 || vA <= 0.005) discard;
                float core = smoothstep(0.5, 0.0, d);
                gl_FragColor = vec4(vC * (0.65 + 1.5 * pow(core, 3.0)) * vA, pow(core, 1.25) * vA);
              }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });

        this.points = new THREE.Points(g, this.mat);
        this.points.frustumCulled = false;
        scene.add(this.points);
        this.alpha = 0; this.alphaTarget = 0; this.mix = 1; this.mixSpeed = 0.30;
    }

    show(text, hexColor = 0xff99cc, yPos = -3.25, speed = 0.35) {
        const W = 2000, H = 280;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d', { willReadFrequently: true });

        const isArabic = /[\u0600-\u06FF]/.test(text);
        if (isArabic) ctx.direction = 'rtl';

        let fs = isArabic ? 108 : 96;
        const family = isArabic ? `"Segoe UI", Tahoma, Arial, sans-serif` : `Poppins, "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
        ctx.font = `700 ${fs}px ${family}`;
        const mw = ctx.measureText(text).width;
        if (mw > W * 0.94) { fs *= (W * 0.94) / mw; ctx.font = `700 ${fs}px ${family}`; }
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, W / 2, H / 2);

        const data = ctx.getImageData(0, 0, W, H).data;
        const pts = [];
        for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 110) pts.push(x, y);

        const f = (v) => Math.pow(v / 255, 2.2);
        const cr = f((hexColor >> 16) & 255), cg = f((hexColor >> 8) & 255), cb = f(hexColor & 255);
        this.posA.set(this.posB);
        const sc = (isMobile ? 5.8 : 8.4) / W, nPts = pts.length / 2;

        for (let i = 0; i < this.count; i++) {
            const pick = Math.floor(Math.random() * nPts);
            this.posB[i * 3]     = ((pts[pick * 2] || W / 2) - W / 2 + (Math.random() - 0.5) * 1.4) * sc;
            this.posB[i * 3 + 1] = yPos - ((pts[pick * 2 + 1] || H / 2) - H / 2 + (Math.random() - 0.5) * 1.4) * sc;
            this.posB[i * 3 + 2] = 0.6 + (Math.random() - 0.5) * 0.08;
            const k = 0.9 + Math.random() * 0.4;
            this.col[i * 3] = cr * k; this.col[i * 3 + 1] = cg * k; this.col[i * 3 + 2] = cb * k;
        }
        this.geo.attributes.aPosA.needsUpdate = true;
        this.geo.attributes.aPosB.needsUpdate = true;
        this.geo.attributes.aCol.needsUpdate = true;
        this.mixSpeed = speed; this.mix = 0; this.alphaTarget = 1;
    }

    hide() { this.alphaTarget = 0; }
    update(dt) {
        if (this.mix < 1) this.mix = Math.min(1, this.mix + dt * this.mixSpeed);
        this.alpha += (this.alphaTarget - this.alpha) * (1 - Math.exp(-dt * 2.5));
        this.mat.uniforms.uMix.value = this.mix;
        this.mat.uniforms.uAlpha.value = this.alpha;
    }
}

const dotCaption = new DotCaption(scene);

// ------------------------------------------------------------------
// 7. MOVING PARALLAX STARFIELD & PORTRAIT DRONE SWARM
// ------------------------------------------------------------------
{
    const n = isMobile ? 120 : 220;
    const pos = new Float32Array(n * 3), rnd4 = new Float32Array(n * 4), col = new Float32Array(n * 3);
    const pal = [[1, 1, 1], [1, 0.8, 0.95], [1, 0.9, 0.7], [0.75, 0.85, 1]];
    for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 20;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 12;
        pos[i * 3 + 2] = -7 + Math.random() * 9;
        for (let k = 0; k < 4; k++) rnd4[i * 4 + k] = Math.random();
        col.set(pal[Math.floor(Math.random() * pal.length)], i * 3);
    }
    const geoS = new THREE.BufferGeometry();
    geoS.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geoS.setAttribute('aRand', new THREE.BufferAttribute(rnd4, 4));
    geoS.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    const mS = new THREE.ShaderMaterial({
        uniforms: { uScale: uScaleU, uTime: uTimeU, uScroll: uBgScroll },
        vertexShader: /* glsl */ `
      uniform float uScale, uTime, uScroll;
      attribute vec4 aRand; attribute vec3 aCol;
      varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position;
        float depthFactor = 0.5 + 0.5 * aRand.z;
        p.x = mod(p.x - uScroll * depthFactor + 10.0, 20.0) - 10.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.16 + 0.28 * aRand.w) * uScale / -mv.z;
        float tw = 0.5 + 0.5 * sin(uTime * (0.7 + aRand.x * 1.8) + aRand.y * 40.0);
        vA = 0.15 + 0.85 * pow(tw, 3.0);
        vC = aCol;
      }`,
        fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main(){
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        float h = exp(-p.y * 22.0) * (1.0 - p.x);
        float v = exp(-p.x * 22.0) * (1.0 - p.y);
        float glow = exp(-length(p) * 7.0) * 0.8;
        float a = clamp(max(h, v) + glow, 0.0, 1.0) * vA;
        gl_FragColor = vec4(vC * a * 1.6, a);
      }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(geoS, mS);
    stars.frustumCulled = false;
    scene.add(stars);
}

const vert = /* glsl */ `
  uniform float uMix, uTime, uSize, uScale, uArc, uAlpha;
  attribute vec3 aPosA, aPosB, aColA, aColB; attribute vec4 aRand;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    float delay = aRand.x * 0.35;
    float t = clamp((uMix - delay) / 0.65, 0.0, 1.0);
    float e = t*t*t*(t*(t*6.0-15.0)+10.0);
    vec3 p = mix(aPosA, aPosB, e) + (aRand.yzw - 0.5) * 2.0 * sin(e * 3.14159265) * uArc;
    p += 0.012 * vec3(sin(uTime*1.3 + aRand.x*40.0), cos(uTime*1.1 + aRand.y*40.0), sin(uTime*1.7 + aRand.z*40.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.75 + 0.5 * aRand.w) * uScale / -mv.z;
    vColor = mix(aColA, aColB, e) * (0.9 + 0.1 * sin(uTime * 3.0 + aRand.x * 60.0));
    vAlpha = uAlpha;
  }`;
const frag = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5 || vAlpha <= 0.005) discard;
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * (0.5 + 1.4 * pow(core, 3.0)) * vAlpha, pow(core, 1.3) * vAlpha);
  }`;

const cloud = buildCloud(N);
const geo = new THREE.BufferGeometry();
const dyn = (arr, size) => new THREE.BufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
geo.setAttribute('aPosA', dyn(new Float32Array(cloud.pos), 3));
geo.setAttribute('aPosB', dyn(new Float32Array(cloud.pos), 3));
geo.setAttribute('aColA', dyn(new Float32Array(cloud.col), 3));
geo.setAttribute('aColB', dyn(new Float32Array(cloud.col), 3));
{
    const r = new Float32Array(N * 4);
    for (let i = 0; i < r.length; i++) r[i] = Math.random();
    geo.setAttribute('aRand', new THREE.BufferAttribute(r, 4));
}
const material = new THREE.ShaderMaterial({
    uniforms: { uMix: { value: 1 }, uTime: uTimeU, uSize: { value: 0.021 }, uScale: uScaleU, uArc: { value: 1.2 }, uAlpha: { value: 0 } },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const drones = new THREE.Points(geo, material);
// Shifted further right & slightly scaled so couple never overlaps Nour's photo!
drones.position.x = isMobile ? 0.72 : 1.35;
drones.scale.setScalar(isMobile ? 0.88 : 0.92);
drones.frustumCulled = false;
scene.add(drones);

const fireworks = new Fireworks(scene);

// ------------------------------------------------------------------
// 8. DIRECT AUTO-PLAY SONG (No top-right button!)
// ------------------------------------------------------------------
const audio = new Audio(CONFIG.AUDIO || 'song.mp3');
audio.loop = true;
audio.volume = 0.75;

const tryPlayMusic = () => {
    audio.play().catch(() => {
        const unlock = () => { audio.play().catch(() => {}); };
        addEventListener('pointerdown', unlock, { once: true });
        addEventListener('keydown', unlock, { once: true });
    });
};

function setCaption(el, text) {
    el.innerHTML = '';
    [...text].forEach((ch, i) => {
        const s = document.createElement('span');
        s.textContent = ch === ' ' ? '\u00a0' : ch;
        s.style.setProperty('--i', i);
        el.appendChild(s);
    });
    el.classList.remove('show');
}
const showCaption = (el) => { void el.offsetWidth; el.classList.add('show'); };
setCaption($('capTop'), CONFIG.TOP_TEXT);
$('capBottom').style.display = 'none';

function notice(msg) { const b = $('err'); b.hidden = false; b.textContent = msg; }

const state = {
    T: 0, running: false, trans: { t0: 0, dur: 1 },
    droneAlpha: 0, droneAlphaTarget: 0,
    sway: 0, swayCur: 0,
    unlimitedFireworks: false, nextFwTime: 0,
};

function morphTo(shape, dur) {
    const a = geo.attributes;
    a.aPosA.array.set(cloud.pos); a.aColA.array.set(cloud.col);
    a.aPosB.array.set(shape.pos); a.aColB.array.set(shape.col);
    a.aPosA.needsUpdate = a.aPosB.needsUpdate = a.aColA.needsUpdate = a.aColB.needsUpdate = true;
    state.trans.t0 = state.T; state.trans.dur = dur;
}

let portraitShape = null, steps = [];

async function prepare() {
    try {
        await Promise.race([
            Promise.all([document.fonts.load('700 100px Poppins'), document.fonts.load('400 100px "Great Vibes"')]),
            new Promise((r) => setTimeout(r, 2500)),
        ]);
    } catch (_) { }

    const modelPromise = coupleStory.loadModels();

    try {
        const img = await new Promise((res, rej) => {
            const im = new Image();
            im.onload = () => res(im); im.onerror = () => rej(new Error('Photo failed to load'));
            im.src = CONFIG.PHOTO;
        });
        portraitShape = buildPortrait(img, N, CONFIG.THEME, CONFIG.PORTRAIT);
    } catch (err) {
        console.warn(err);
        portraitShape = buildText('NOUR', N, CONFIG.THEME);
        notice(location.protocol === 'file:'
            ? 'Please open this using a local server (IntelliJ browser icon) instead of file://'
            : `"${CONFIG.PHOTO}" not found. Place it in the same folder as index.html.`);
    }

    await modelPromise;
    buildTimeline();
}

function buildTimeline() {
    const T = CONFIG.TIMING;
    steps = [];
    const at = (time, fn) => steps.push({ time, fn, done: false });
    let c = 0.2;

    // 1. OPENING: Hand-in-Hand Walk
    at(c, () => coupleStory.startOpeningWalk());
    c += 3.0;

    // 2. PROPOSAL (3D Rose -> "I loveee you too 😭😭" -> Dots -> Walk to Tree)
    at(c, () => coupleStory.startPropose());
    c += 9.8;

    // 3. SAKURA TREE (Pehle tree poora bloom hoga, phir 6.2s par Arabic text start hoga)
    at(c, () => {
        coupleStory.watchSide();
        sakuraTree.start();
    });
    at(c + 6.2, () => dotCaption.show('نور، عام 2026 سيبقى دائماً مميزاً بالنسبة لي', 0xffc2e2, -3.2, 0.35));
    at(c + 10.4, () => dotCaption.show('لقد جعلتِ حياتي مشرقة مثل هذه الشجرة', 0xffa6d8, -3.2, 0.38));
    at(c + 14.6, () => dotCaption.show('وأنا أحبكِ كثيراً جداً', 0xff85c4, -3.2, 0.42));
    at(c + 18.6, () => {
        sakuraTree.disappear();
        dotCaption.hide();
        coupleStory.leadWalk();
    });
    c += 20.8;

    // 4. SWEET 3D PARTICLE HEART (Pehle heart poora banega, phir 3.2s par Arabic text aayega)
    at(c, () => {
        coupleStory.watchSide();
        sweetHeart.start();
    });
    at(c + 3.2, () => dotCaption.show('في قلبي لا يوجد سواكِ', 0xff2a55, -3.25, 0.38));
    at(c + 8.0, () => {
        sweetHeart.disappear();
        dotCaption.hide();
        coupleStory.leadWalk();
    });
    c += 10.2;

    // 5. 3D PEONY BOUQUET (Pehle saare flowers khilenge, phir 2.8s par naya Arabic text aayega)
    at(c, () => {
        coupleStory.watchSide();
        peonyBouquet.start();
    });
    at(c + 2.8, () => dotCaption.show('هذه زهور الفاوانيا الجميلة لأميرتي اللطيفة', 0xffb3c6, -3.25, 0.38));
    at(c + 8.2, () => {
        peonyBouquet.disappear();
        dotCaption.hide();
        coupleStory.leadWalk();
    });
    c += 10.4;

    // 6. FINALE: NOUR PORTRAIT + UNLIMITED FIREWORKS + HUG + NEW ARABIC TEXT
    at(c, () => {
        coupleStory.watchSide();
        state.droneAlphaTarget = 1;
        state.sway = 1;
        morphTo(portraitShape, T.portrait);
    });

    const fw = c + T.portrait + T.fireworksDelay;
    at(fw, () => {
        showCaption($('capTop')); // "Happy New Year my baby"
        dotCaption.show('أنا دائماً معكِ، أحبكِ إلى الأبد', 0xffc2de, -3.2, 0.4); // Replaced old bottom text
        coupleStory.startHug();
        state.unlimitedFireworks = true;
        state.nextFwTime = state.T;
    });
    at(fw + 4.5, () => coupleStory.watchSide());
    at(fw + 6.5, () => { $('replay').hidden = false; });
}
function startShow() {
    $('replay').hidden = true;
    state.T = 0; state.running = true;
    state.unlimitedFireworks = false;
    steps.forEach((s) => (s.done = false));
    audio.currentTime = 0;
    tryPlayMusic();
}
function resetShow() {
    state.running = false;
    state.unlimitedFireworks = false;
    state.T = 0; state.droneAlpha = 0; state.droneAlphaTarget = 0; state.sway = 0;
    sakuraTree.hide(); sweetHeart.hide(); peonyBouquet.hide(); coupleStory.hide(); dotCaption.hide();
    fireworks.clear();
    setCaption($('capTop'), CONFIG.TOP_TEXT);
    audio.pause();
}
$('replay').addEventListener('click', () => { resetShow(); setTimeout(startShow, 500); });

function resize() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
    camera.aspect = aspect;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.userData.z = Math.max(7.6 / 2 / tan, 9.0 / 2 / (tan * aspect));
    camera.updateProjectionMatrix();
    const scale = renderer.domElement.height / (2 * tan);
    uScaleU.value = scale;
    fireworks.setScale(scale);
}
addEventListener('resize', resize);
resize();

const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
});

const clock = new THREE.Clock();
let time = 0;
function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    uTimeU.value = time;

    if (state.running) {
        state.T += dt;
        for (const s of steps) if (!s.done && state.T >= s.time) { s.done = true; s.fn(); }

        if (state.unlimitedFireworks && state.T >= state.nextFwTime) {
            fireworks.launch(-7.5 + Math.random() * 15, 0.5 + Math.random() * 4.2, -6 - Math.random() * 4.5);
            state.nextFwTime = state.T + 0.55 + Math.random() * 0.75;
        }
    }

    if (coupleStory.isWalking) uBgScroll.value += dt * 3.2;

    sakuraTree.update(dt, time);
    const pulse = 1 + 0.05 * Math.pow(Math.max(0, Math.sin(time * 3.2)), 6);
    sweetHeart.update(dt, time, pulse);
    peonyBouquet.update(dt, time);
    coupleStory.update(dt, time);
    dotCaption.update(dt);

    const u = material.uniforms;
    u.uMix.value = clamp01((state.T - state.trans.t0) / state.trans.dur);
    state.droneAlpha += (state.droneAlphaTarget - state.droneAlpha) * (1 - Math.exp(-dt * 2.2));
    u.uAlpha.value = state.droneAlpha;

    state.swayCur += (state.sway - state.swayCur) * (1 - Math.exp(-dt * 1.5));
    drones.rotation.y = Math.sin(time * 0.6) * 0.2 * state.swayCur;

    pointer.sx += (pointer.x - pointer.sx) * 0.04;
    pointer.sy += (pointer.y - pointer.sy) * 0.04;
    camera.position.set(pointer.sx * 0.5, 0.25 - pointer.sy * 0.3, camera.userData.z);
    camera.lookAt(0, 0, 0);

    fireworks.update(dt);
    composer.render();
}
frame();

prepare().then(startShow).catch((e) => {
    console.error(e);
    notice('Error: ' + (e && e.message ? e.message : e));
});