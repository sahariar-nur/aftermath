// Canvas 2D projection of the same three services. All geometry is generated once.
const tau = Math.PI * 2;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => clamp(v) ** 2 * (3 - 2 * clamp(v));
const ice = ['#73b6ff', '#e3f5ff'];
const amber = ['#ff852c', '#ffce82'];
const mint = ['#49ecba', '#c5ffe8'];

function architecture(site, random) {
  const towers = [];
  const floor = new Path2D();
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const radius = Math.hypot(i, j);
      if (radius > 4.4) continue;
      const x = (i - j) * 20;
      const y = (i + j) * 9;
      for (let k = 0; k < 38; k++) {
        floor.rect(x + random() * 38 - 19, y + random() * 16 - 8, 1.2, 1.2);
      }
      if (radius > 2 && random() < .25) continue;
      const height = radius ? (30 + random() ** 2 * 175) * Math.exp(-radius * .29) : site.height;
      const w = radius ? 7 + random() * 7 : 18;
      const windows = new Path2D(), ribs = new Path2D(), face = new Path2D();
      face.moveTo(-w, -w * .45);
      face.lineTo(-w, -height - w * .45);
      face.lineTo(0, -height);
      face.lineTo(0, 0);
      face.closePath();
      for (let column = -w; column <= w; column += 3) {
        const edge = .45 * Math.abs(column);
        for (let h = 0; h < height; h += 4) {
          if (random() < (column > 0 ? .35 : .7)) windows.rect(column, -h - edge, 1.3, 1.6);
        }
      }
      for (const column of [-w, 0, w]) {
        const edge = .45 * Math.abs(column);
        ribs.moveTo(column, -edge);
        ribs.lineTo(column, -height - edge);
      }
      ribs.lineTo(0, -height - w * .9);
      ribs.lineTo(-w, -height - w * .45);
      ribs.lineTo(0, -height);
      ribs.lineTo(w, -height - w * .45);
      const angle = random() * tau;
      towers.push({x, y, face, windows, ribs, height, service: radius === 0, angle});
    }
  }
  return {...site, towers: towers.sort((a, b) => a.y - b.y), floor};
}

// Rasterize repeated paths once per palette. Blitting avoids rebuilding thousands
// of tiny rectangles per frame on the software renderer.
function sprite(item, palette) {
  item.cache ??= new Map();
  if (item.cache.has(palette)) return item.cache.get(palette);
  const tile = document.createElement('canvas');
  const half = item.floor ? 220 : 20;
  const top = item.floor ? 110 : Math.ceil(item.height + 22);
  tile.width = half * 4;
  tile.height = (top + (item.floor ? 110 : 3)) * 2;
  const pen = tile.getContext('2d');
  pen.scale(2,2);
  pen.translate(half,top);
  pen.fillStyle = palette[0];
  if (item.floor) pen.fill(item.floor);
  else {
    pen.globalAlpha = .095;
    pen.fill(item.face);
    pen.strokeStyle = palette[0];
    pen.globalAlpha = .44;
    pen.stroke(item.ribs);
    pen.fillStyle = palette[1];
    pen.globalAlpha = .82;
    pen.fill(item.windows);
  }
  const paint = ctx => ctx.drawImage(tile,-half,-top,tile.width/2,tile.height/2);
  item.cache.set(palette,paint);
  return paint;
}

export function city(canvas, nodes, edges) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('A fresh canvas is required for the 2D projection');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 71;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const districts = new Map(nodes.map(({id}, i) => [id, architecture({
    x: 250 * (i + 1), y: [0, 55, -16][i], height: [164, 247, 190][i],
    delay: .18 + (2 - i) * .37
  }, random)]));
  const arcs = edges.map(({from, to}) => [districts.get(from), districts.get(to)]);
  function haze(x, y, r, color, intensity) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.globalAlpha = intensity;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  let last;
  return (t, front, recovery, intro=1, reverse=false) => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!w || !h) return;
    if (motion.matches) {
      t = 0;
      front = front > 0 ? 1.65 : -.4;
      recovery = recovery > 0 ? 1 : 0;
    }
    if (last && last.t === t && last.front === front && last.recovery === recovery && last.reverse === reverse &&
        last.w === w && last.h === h && last.ratio === ratio) return;
    last = {t, front, recovery, reverse, w, h, ratio};
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
    const scale = Math.min(w / 940, h / 460);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h * .61);
    ctx.scale(scale, scale);
    ctx.translate(-500, 0);
    ctx.globalCompositeOperation = 'source-over';
    const restored = recovery > .15;
    const origin = districts.get('redis');
    if (front > 0 && front < 1.65) {
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = reverse ? ice[0] : amber[0];
        ctx.globalAlpha = (.38 - .1 * k) * (1 - front / 1.65);
        ctx.lineWidth = 1.4;
        const radius = front * (490 - k * 22);
        ctx.beginPath();
        ctx.ellipse(origin.x, origin.y, radius, radius * .38, 0, 0, tau);
        ctx.stroke();
      }
    }
    for (const site of districts.values()) {
      const elapsed = front - site.delay;
      const color = restored ? mint : elapsed > 0 ? amber : ice;
      haze(site.x, site.y - 80, 110, color[0], .09 + .15 * Math.exp(-Math.abs(elapsed) * 12));
      ctx.save();
      ctx.translate(site.x, site.y);
      ctx.globalAlpha = .4;
      sprite(site,ice)(ctx);
      for (const tower of site.towers) {
        const fracture = tower.service ? smooth(elapsed / .25) : 0;
        ctx.save();
        ctx.translate(tower.x, tower.y);
        ctx.globalAlpha = tower.service ? 1 : .78 + .15 * Math.sin(t * 1.8 + tower.angle);
        const paint = sprite(tower, tower.service ? color : ice);
        if (fracture) {
          // Split only the service tower into narrow, reversible sections.
          for (let i=0; i<6; i++) {
            const step=(tower.height+25)/6;
            ctx.save();
            ctx.beginPath();
            ctx.rect(-36,3-(i+1)*step,72,step);
            ctx.clip();
            ctx.translate(Math.sin(i*4)*fracture*9,0);
            paint(ctx);
            ctx.restore();
          }
        } else paint(ctx);
        ctx.restore();
      }
      ctx.restore();
    }
    for (const [a, b] of arcs) {
      for (let i = 0; i <= 130; i++) {
        const u = i / 130;
        const x = a.x + u * (b.x - a.x);
        const y = a.y + u * (b.y - a.y) - 40;
        const arrival = a.delay + u * (b.delay - a.delay);
        const color = restored ? mint : front > arrival ? amber : ice;
        const crest = Math.exp(-Math.abs(front - arrival) * 35);
        const phase = front<0 ? t*.74+arrival*2.7 : (front-arrival)*2.7*(reverse ? -1 : 1);
        const pulse = Math.exp(-6*(phase-Math.floor(phase)));
        ctx.globalAlpha = .42 + .55 * pulse;
        ctx.fillStyle = reverse && pulse>.45 ? ice[1] : color[1];
        const size = 1.6 + 3.4 * pulse + 1.1 * crest;
        for (let lane = 0; lane < 5; lane++) {
          ctx.fillRect(x, y - Math.sin(u * Math.PI) * (92 + lane * 7), size, size);
        }
      }
    }
  };
}
