// 将管面沿八字曲线卷起，再按深度绘制，以保留交叉处的遮挡与金属反光。
function sculpture(canvas, frame) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 735, 690);
  const clock = frame / 30;
  const yaw = -.34 + .18 * Math.sin(clock * .72);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const grid = [], faces = [], around = 120, across = 26, tau = Math.PI * 2;
  for (let i = 0; i < around; i++) {
    const t = tau * i / around, st = Math.sin(t), ct = Math.cos(t);
    const center = [1.69 * st, 1.1 * Math.sin(2 * t), .76 * ct];
    const dx = 1.69 * ct, dy = 2.2 * Math.cos(2 * t), dz = -.76 * st;
    const planar = Math.hypot(dx, dy), len = Math.hypot(planar, dz);
    const normal = [-dy / planar, dx / planar, 0];
    const tangent = [-dz * dx / (planar * len), -dz * dy / (planar * len), planar / len];
    const ring = [];
    for (let j = 0; j < across; j++) {
      const u = tau * j / across;
      const n = normal.map((v, k) => v * Math.cos(u) + tangent[k] * Math.sin(u));
      const [x, y, z] = center.map((v, k) => v + .44 * n[k]);
      const rx = x * cos + z * sin, rz = -x * sin + z * cos;
      const scale = 128 * (1 + .045 * rz), tilt = -.66;
      ring.push({x: 365 + (rx * Math.cos(tilt) - y * Math.sin(tilt)) * scale,
        y: 340 + (rx * Math.sin(tilt) + y * Math.cos(tilt)) * scale, z: rz,
        nx: n[0] * cos + n[2] * sin, ny: n[1], nz: -n[0] * sin + n[2] * cos});
    }
    grid.push(ring);
  }
  for (let i = 0; i < around; i++) for (let j = 0; j < across; j++) {
    const next = (i + 1) % around, side = (j + 1) % across;
    const p = [grid[i][j], grid[next][j], grid[next][side], grid[i][side]];
    const mean = key => p.reduce((sum, v) => sum + v[key], 0) / 4;
    const nz = mean('nz');
    if (nz < -.16) continue;
    const nx = mean('nx'), ny = mean('ny');
    const light = .5 + .5 * Math.sin(nx * 4.5 - ny * 3.6 + nz * 2.1 + .23 * Math.sin(clock));
    const rim = (1 - Math.max(0, nz)) ** 2, copper = Math.max(0, nx * .6 + ny * .54 + .2);
    const glint = light ** 5, base = light * .44 + rim * .29;
    const rgb = [32 + 105 * base + 126 * glint + 97 * copper, 54 + 114 * base + 100 * glint + 8 * copper, 79 + 145 * base + 81 * glint - 33 * copper];
    faces.push({p, z: mean('z'), color: `rgb(${rgb.map(Math.round).join(' ')})`});
  }
  faces.sort((a, b) => a.z - b.z);
  for (const {p, color} of faces) {
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (const point of p.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = color;
    ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
  }
}
