import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for consistent textures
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

export function createAsphaltTextures() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rc = makeCanvas(size, size);
  const rctx = rc.getContext('2d');
  const bc = makeCanvas(size, size);
  const bctx = bc.getContext('2d');
  const rand = mulberry32(101);

  // Mid-dark weathered asphalt (bright enough to read clearly under dusk sun + ACES)
  ctx.fillStyle = '#4e5058';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle macro variation patches (resurfaced / weathered concrete-asphalt tone)
  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 56;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const light = rand() > 0.5;
    g.addColorStop(0, light ? 'rgba(112, 114, 122, 0.16)' : 'rgba(42, 44, 50, 0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Crisp aggregate stone speckles (both dark basalt and light quartz flecks)
  for (let i = 0; i < 24000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const isBrightFlecks = rand() < 0.16;
    const v = isBrightFlecks ? 102 + Math.floor(rand() * 34) : 56 + Math.floor(rand() * 44);
    const warm = isBrightFlecks ? 4 : 0;
    const sz = rand() < 0.72 ? 1.6 : 2.6;
    ctx.fillStyle = `rgb(${v + warm},${v},${v + 4})`;
    ctx.fillRect(x, y, sz, sz);

    const rv = isBrightFlecks ? 145 + Math.floor(rand() * 40) : 185 + Math.floor(rand() * 60);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, sz, sz);

    const bv = isBrightFlecks ? 175 : 95 + Math.floor(rand() * 65);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Worn tire track sheen bands along road direction (smoother roughness catches dusk sunset!)
  for (const bandX of [size * 0.26, size * 0.74]) {
    const grad = ctx.createLinearGradient(bandX - 44, 0, bandX + 44, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(28,30,36,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(bandX - 44, 0, 88, size);

    const rgrad = rctx.createLinearGradient(bandX - 44, 0, bandX + 44, 0);
    rgrad.addColorStop(0, 'rgba(200,200,200,0)');
    rgrad.addColorStop(0.5, 'rgba(115,115,115,0.55)');
    rgrad.addColorStop(1, 'rgba(200,200,200,0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(bandX - 44, 0, 88, size);
  }

  // Subtle tar-sealed cracks
  ctx.strokeStyle = 'rgba(30, 31, 36, 0.58)';
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 7; k++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += (rand() - 0.5) * 30;
      y += (rand() - 0.5) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return {
    map: toTexture(c, 3, 12, true),
    roughnessMap: toTexture(rc, 3, 12, false),
    bumpMap: toTexture(bc, 3, 12, false),
  };
}

export function createSidewalkTextures() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rc = makeCanvas(size, size);
  const rctx = rc.getContext('2d');
  const bc = makeCanvas(size, size);
  const bctx = bc.getContext('2d');
  const rand = mulberry32(202);

  ctx.fillStyle = '#aba49a';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#c4c4c4';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, 0, size, size);

  const tiles = 8;
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 158 + Math.floor((rand() - 0.5) * 26);
      const warm = Math.floor((rand() - 0.25) * 12);
      const x0 = tx * step;
      const y0 = ty * step;

      // Base tile fill
      ctx.fillStyle = `rgb(${shade + warm},${shade},${shade - 6})`;
      ctx.fillRect(x0 + 3, y0 + 3, step - 6, step - 6);

      // Subtle bevel highlight (top & left) and shadow (bottom & right)
      ctx.fillStyle = 'rgba(255, 250, 240, 0.22)';
      ctx.fillRect(x0 + 3, y0 + 3, step - 6, 2.5);
      ctx.fillRect(x0 + 3, y0 + 3, 2.5, step - 6);
      ctx.fillStyle = 'rgba(40, 35, 32, 0.22)';
      ctx.fillRect(x0 + 3, y0 + step - 5.5, step - 6, 2.5);
      ctx.fillRect(x0 + step - 5.5, y0 + 3, 2.5, step - 6);

      const rshade = 178 + Math.floor((rand() - 0.5) * 34);
      rctx.fillStyle = `rgb(${rshade},${rshade},${rshade})`;
      rctx.fillRect(x0 + 3, y0 + 3, step - 6, step - 6);

      bctx.fillStyle = '#d4d4d4';
      bctx.fillRect(x0 + 3, y0 + 3, step - 6, step - 6);
    }
  }

  // Crisp grout lines (clear brick/paver rhythm)
  ctx.strokeStyle = 'rgba(46, 42, 40, 0.72)';
  ctx.lineWidth = 4;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 5;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i * step, 0);
    bctx.lineTo(i * step, size);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i * step);
    bctx.lineTo(size, i * step);
    bctx.stroke();
  }

  for (let i = 0; i < 7500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * 0.14;
    ctx.fillStyle = rand() < 0.5 ? `rgba(255,252,244,${a})` : `rgba(34,30,26,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }

  return {
    map: toTexture(c, 2, 16, true),
    roughnessMap: toTexture(rc, 2, 16, false),
    bumpMap: toTexture(bc, 2, 16, false),
  };
}

export function createBuildingFacadeTextures(styleIndex = 0) {
  const w = 512;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const ec = makeCanvas(w, h);
  const ectx = ec.getContext('2d');
  const rc = makeCanvas(w, h);
  const rctx = rc.getContext('2d');
  const rand = mulberry32(300 + styleIndex * 77);

  const palettes = [
    { wall: '#a89282', trim: '#594b42', brick: true },
    { wall: '#959ba3', trim: '#4b525c', brick: false },
    { wall: '#b3a18d', trim: '#5e5347', brick: false },
    { wall: '#8f7d75', trim: '#493f3c', brick: true },
  ];
  const pal = palettes[styleIndex % palettes.length];

  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, w, h);

  if (pal.brick) {
    // Brick/tile masonry pattern with subtle mortar depth
    const bh = 16;
    const bw = 36;
    for (let y = 0; y < h; y += bh) {
      const offset = (Math.floor(y / bh) % 2) * (bw / 2);
      for (let x = -bw; x < w + bw; x += bw) {
        const d = (rand() - 0.5) * 32;
        ctx.fillStyle = `rgba(${d > 0 ? 255 : 0},${d > 0 ? 240 : 0},${d > 0 ? 225 : 0},${Math.abs(d) / 255})`;
        ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
      }
      ctx.fillStyle = 'rgba(36,30,26,0.34)';
      ctx.fillRect(0, y, w, 2);
    }
  } else {
    // Architectural concrete panel joints & vertical rain streaks
    ctx.strokeStyle = 'rgba(38,42,48,0.42)';
    ctx.lineWidth = 2.5;
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,242,0.14)';
      ctx.fillRect(0, y + 2, w, 2);
    }
    for (let x = 0; x < w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  }

  // Subtle weathering & ambient occlusion under floor ledges
  for (let r = 0; r < 3; r++) {
    const bandY = 12 + r * 114;
    const ao = ctx.createLinearGradient(0, bandY, 0, bandY + 18);
    ao.addColorStop(0, 'rgba(22, 18, 16, 0.28)');
    ao.addColorStop(1, 'rgba(22, 18, 16, 0)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, bandY, w, 18);
  }

  for (let i = 0; i < 6500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(20,18,16,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Upper floor windows (3 rows x 4 cols) with realistic dusk reflection & interior depth
  const cols = 4;
  const rows = 3;
  const marginX = 32;
  const gapX = (w - marginX * 2) / cols;
  const winW = gapX * 0.62;
  const winH = 74;

  for (let r = 0; r < rows; r++) {
    const wy = 34 + r * 114;
    for (let col = 0; col < cols; col++) {
      const wx = marginX + col * gapX + (gapX - winW) * 0.5;
      // Window recess shadow & outer frame + sill
      ctx.fillStyle = 'rgba(18, 16, 18, 0.48)';
      ctx.fillRect(wx - 6, wy - 6, winW + 12, winH + 14);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(wx - 4, wy - 4, winW + 8, winH + 8);
      ctx.fillStyle = '#d4cabd';
      ctx.fillRect(wx - 6, wy + winH + 2, winW + 12, 5);

      const lit = rand() < 0.54;
      if (lit) {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + winH);
        if (rand() < 0.72) {
          wg.addColorStop(0, '#ffe4b0');
          wg.addColorStop(0.65, '#e8a862');
          wg.addColorStop(1, '#9c663d');
        } else {
          wg.addColorStop(0, '#e3f3ff');
          wg.addColorStop(0.7, '#9ec3de');
          wg.addColorStop(1, '#58708a');
        }
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, winW, winH);

        const eg = ectx.createLinearGradient(wx, wy, wx, wy + winH);
        eg.addColorStop(0, '#ffd48a');
        eg.addColorStop(0.75, '#c48040');
        eg.addColorStop(1, '#50321a');
        ectx.fillStyle = eg;
        ectx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
      } else {
        // Reflective sunset twilight glass (reflects peach-orange horizon + deep blue upper sky)
        const g = ctx.createLinearGradient(wx, wy, wx, wy + winH);
        g.addColorStop(0, '#3a4b70');
        g.addColorStop(0.55, '#68546d');
        g.addColorStop(1, '#c47b5a');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, winW, winH);
      }

      // Diagonal glass specular reflection streak
      ctx.fillStyle = 'rgba(255, 240, 220, 0.22)';
      ctx.beginPath();
      ctx.moveTo(wx + winW * 0.14, wy);
      ctx.lineTo(wx + winW * 0.38, wy);
      ctx.lineTo(wx + winW * 0.12, wy + winH);
      ctx.lineTo(wx, wy + winH);
      ctx.closePath();
      ctx.fill();

      // Glossy glass roughness
      rctx.fillStyle = '#181818';
      rctx.fillRect(wx, wy, winW, winH);

      // Mullions & curtains/blinds
      ctx.fillStyle = pal.trim;
      ctx.fillRect(wx + winW * 0.48, wy, 3, winH);
      ctx.fillRect(wx, wy + winH * 0.55, winW, 3);
      if (lit && rand() < 0.5) {
        ctx.fillStyle = 'rgba(55, 38, 28, 0.42)';
        ctx.fillRect(wx, wy, winW, winH * 0.3);
        ectx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ectx.fillRect(wx, wy, winW, winH * 0.3);
      }
    }
  }

  // Ground floor storefront band (bottom 144px) with realistic glass reflection & interior silhouettes
  ctx.fillStyle = '#423c3a';
  ctx.fillRect(0, h - 144, w, 144);
  // Lower wainscoting / concrete base below glass
  ctx.fillStyle = '#635c58';
  ctx.fillRect(0, h - 26, w, 26);

  // Storefront showcase interior gradient (warm overhead lamps, darker lower counter)
  const sg = ctx.createLinearGradient(0, h - 124, 0, h - 26);
  sg.addColorStop(0, '#ffe3b2');
  sg.addColorStop(0.35, '#d6975c');
  sg.addColorStop(0.75, '#6e4c3a');
  sg.addColorStop(1, '#3b2c27');
  ctx.fillStyle = sg;
  ctx.fillRect(28, h - 124, 280, 98);

  // Interior shelves / product silhouettes inside shop window
  ctx.fillStyle = 'rgba(46, 30, 22, 0.48)';
  ctx.fillRect(34, h - 72, 268, 8);
  ctx.fillRect(34, h - 50, 268, 24);
  for (let px = 44; px < 290; px += 26) {
    const ph = 14 + Math.floor(rand() * 18);
    ctx.fillRect(px, h - 72 - ph, 16, ph);
  }
  // Warm ceiling pendant lamp glow spots
  for (const lx of [84, 168, 252]) {
    const lg = ctx.createRadialGradient(lx, h - 114, 3, lx, h - 114, 42);
    lg.addColorStop(0, 'rgba(255, 248, 220, 0.9)');
    lg.addColorStop(0.5, 'rgba(255, 200, 120, 0.35)');
    lg.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 42, h - 124, 84, 70);
  }

  // Diagonal exterior twilight glass reflections over showcase
  ctx.fillStyle = 'rgba(185, 215, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(64, h - 124);
  ctx.lineTo(126, h - 124);
  ctx.lineTo(74, h - 26);
  ctx.lineTo(36, h - 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 210, 170, 0.16)';
  ctx.beginPath();
  ctx.moveTo(196, h - 124);
  ctx.lineTo(234, h - 124);
  ctx.lineTo(192, h - 26);
  ctx.lineTo(164, h - 26);
  ctx.closePath();
  ctx.fill();

  // Emissive map for storefront (stronger near top interior lights, darker at bottom counter)
  const seg = ectx.createLinearGradient(0, h - 124, 0, h - 26);
  seg.addColorStop(0, '#ffd48a');
  seg.addColorStop(0.5, '#b8743a');
  seg.addColorStop(1, '#322016');
  ectx.fillStyle = seg;
  ectx.fillRect(32, h - 120, 272, 90);
  rctx.fillStyle = '#141414';
  rctx.fillRect(28, h - 124, 280, 98);

  // Storefront aluminum vertical mullions & transom bar
  ctx.fillStyle = '#252325';
  for (let x = 28; x <= 308; x += 70) {
    ctx.fillRect(x, h - 124, 5, 98);
    ectx.fillStyle = '#000';
    ectx.fillRect(x, h - 124, 5, 98);
  }
  ctx.fillRect(28, h - 102, 280, 4);
  ectx.fillStyle = '#000';
  ectx.fillRect(28, h - 102, 280, 4);

  // Door on right side with glass window & handle
  ctx.fillStyle = '#332d2c';
  ctx.fillRect(344, h - 124, 126, 124);
  ctx.fillStyle = sg;
  ctx.fillRect(360, h - 110, 94, 72);
  ctx.fillStyle = 'rgba(200, 225, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(372, h - 110);
  ctx.lineTo(404, h - 110);
  ctx.lineTo(380, h - 38);
  ctx.lineTo(360, h - 38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d8dce2';
  ctx.fillRect(352, h - 66, 5, 22);
  ectx.fillStyle = '#c88c4a';
  ectx.fillRect(364, h - 106, 86, 64);
  rctx.fillStyle = '#141414';
  rctx.fillRect(360, h - 110, 94, 72);

  return {
    map: toTexture(c, 1, 1, true),
    emissiveMap: toTexture(ec, 1, 1, true),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

export function createShopSignTexture(text, bgColor, fgColor = '#fff8ee', vertical = false) {
  const w = vertical ? 128 : 384;
  const h = vertical ? 384 : 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  // Border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    ctx.font = '900 58px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    const chars = [...text];
    const step = (h - 60) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 34 + step * (idx + 0.5));
    });
  } else {
    ctx.font = '900 58px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(text, w / 2, h / 2 + 4);
  }

  return toTexture(c, 1, 1, true);
}

export function createAwningTexture(colorA, colorB = '#f2ede4') {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  // Fabric shade gradient
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  return toTexture(c, 2, 1, true);
}

export function createVendingMachineTexture(accent = '#d83a34') {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  const ec = makeCanvas(256, 512);
  const ectx = ec.getContext('2d');

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, 256, 512);

  // Illuminated product showcase
  ctx.fillStyle = '#eef7ff';
  ctx.fillRect(18, 24, 220, 250);
  ectx.fillStyle = '#d9f0ff';
  ectx.fillRect(22, 28, 212, 242);

  const canColors = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#ffb703', '#6a4c93', '#43aa8b'];
  for (let row = 0; row < 3; row++) {
    const ry = 46 + row * 78;
    ctx.fillStyle = '#b9c6d4';
    ctx.fillRect(22, ry + 48, 212, 10);
    for (let col = 0; col < 6; col++) {
      const cx = 32 + col * 33;
      ctx.fillStyle = canColors[(row * 6 + col) % canColors.length];
      ctx.fillRect(cx, ry, 22, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(cx + 4, ry + 4, 5, 36);
    }
  }

  // Price buttons & coin slot
  ctx.fillStyle = '#22252b';
  ctx.fillRect(24, 294, 208, 42);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(178, 304, 42, 22);
  ectx.fillStyle = '#ff9f1c';
  ectx.fillRect(178, 304, 42, 22);

  // Pickup flap
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(26, 370, 204, 102);
  ctx.strokeStyle = '#606674';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 370, 204, 102);

  return {
    map: toTexture(c, 1, 1, true),
    emissiveMap: toTexture(ec, 1, 1, true),
  };
}

export function createCrateTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rand = mulberry32(404);

  ctx.fillStyle = '#a47849';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#9c6e3f' : '#ab7f4e';
    ctx.fillRect(0, i * 42.6, 256, 40);
    ctx.fillStyle = '#5e3f20';
    ctx.fillRect(0, i * 42.6 + 40, 256, 2.6);
  }
  // Wood grain streaks
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(60,35,15,0.16)' : 'rgba(255,220,170,0.1)';
    ctx.fillRect(rand() * 256, rand() * 256, 24 + rand() * 48, 1.5);
  }
  // Frame slats & diagonal brace
  ctx.strokeStyle = '#7c552d';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 234, 234);
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(234, 234);
  ctx.stroke();

  return toTexture(c, 1, 1, true);
}

export function createDrumTexture(baseColor = '#2d689c') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rand = mulberry32(505);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal ribs
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 74, 256, 14);
  ctx.fillRect(0, 168, 256, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 70, 256, 4);
  ctx.fillRect(0, 164, 256, 4);

  // Rust & scuffing
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() < 0.6 ? 'rgba(130, 58, 24, 0.25)' : 'rgba(20, 20, 24, 0.2)';
    ctx.fillRect(rand() * 256, rand() * 256, 4 + rand() * 14, 2 + rand() * 8);
  }
  return toTexture(c, 1, 1, true);
}

export function createSignboardTexture(label = '注意') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#d64035';
  ctx.fillRect(0, 0, 256, 56);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = '#fff';
  ctx.font = '900 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('本日特賣', 128, 30);
  ctx.fillStyle = '#222';
  ctx.font = '900 66px sans-serif';
  ctx.fillText(label, 128, 152);
  return toTexture(c, 1, 1, true);
}
