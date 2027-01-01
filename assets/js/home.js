(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const TAU = Math.PI * 2;

  // ---- Sky: temperature in colour, polarization as short lines ----
  const view = document.querySelector("[data-sky]");
  const canvas = view.querySelector("canvas");
  const slider = document.getElementById("sky-beta");
  const betaOut = document.querySelector("[data-beta-out]");
  const eBar = document.querySelector("[data-e]");
  const ebText = document.querySelector("[data-eb-text]");
  const pause = document.querySelector("[data-sky-pause]");

  // Rotating by beta turns a share sin²(2 beta) of the E-mode power into B-mode.
  const showBeta = (degrees) => {
    const b = Math.sin(2 * degrees * Math.PI / 180) ** 2;
    const percent = Math.round(b * 100);
    betaOut.textContent = `${Math.round(degrees * 2) / 2}°`;
    eBar.style.width = `${100 - b * 100}%`;
    ebText.textContent = percent === 0 ? "All of the pattern is E-mode."
      : percent === 100 ? "All of it now looks like B-mode."
      : `${percent}% of its power now looks like B-mode.`;
  };

  // A periodic Gaussian random patch: T, plus the Q and U of a pure E-mode field.
  const makeSky = (n) => {
    let seed = 20;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const fields = [0, 1, 2].map(() => new Float32Array(n * n));
    const cx = new Float32Array(n), sx = new Float32Array(n);
    for (let m = 0; m < 260; m += 1) {
      const k = 1.5 + 15 * random() ** 0.8;
      const a = random() * TAU;
      const kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a));
      if (!kx && !ky) continue;
      const kk = Math.hypot(kx, ky), phase = random() * TAU, angle = 2 * Math.atan2(ky, kx);
      const t = 1 / (1 + kk / 6);
      const e = Math.exp(-(((kk - 6) / 3.5) ** 2));
      const q = -e * Math.cos(angle), u = -e * Math.sin(angle);
      for (let x = 0; x < n; x += 1) {
        cx[x] = Math.cos(TAU * kx * x / n);
        sx[x] = Math.sin(TAU * kx * x / n);
      }
      for (let y = 0; y < n; y += 1) {
        const c = Math.cos(TAU * ky * y / n + phase), s = Math.sin(TAU * ky * y / n + phase);
        for (let x = 0, i = y * n; x < n; x += 1, i += 1) {
          const w = cx[x] * c - sx[x] * s;
          fields[0][i] += t * w;
          fields[1][i] += q * w;
          fields[2][i] += u * w;
        }
      }
    }
    const rms = (f) => Math.sqrt(f.reduce((sum, v) => sum + v * v, 0) / f.length);
    const pol = (rms(fields[1]) + rms(fields[2])) / 2;
    const scale = [rms(fields[0]), pol, pol];
    const pixels = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i += 1) {
      for (let f = 0; f < 3; f += 1) {
        pixels[i * 4 + f] = Math.max(0, Math.min(255, 127.5 + 42 * fields[f][i] / scale[f]));
      }
      pixels[i * 4 + 3] = 255;
    }
    return pixels;
  };

  const fragment = `
    precision highp float;
    uniform sampler2D sky; uniform vec2 drift, lens; uniform float beta, pull, dpr, cell;
    vec2 bend(vec2 p){ vec2 d = p - lens; float r2 = dot(d, d);
      return p - pull * d / sqrt(r2 + 900.) * exp(-r2 / 26000.); }
    vec3 at(vec2 p){ return (texture2D(sky, (bend(p) + drift) / 760.).rgb - .5) * 6.07; }
    vec3 ramp(float t){
      vec3 a = vec3(.16,.28,.78), b = vec3(.45,.70,.93), c = vec3(.96,.97,.96), d = vec3(1.,.74,.60), e = vec3(1.,.36,.22);
      return t < -.9 ? mix(a, b, clamp((t + 2.1) / 1.2, 0., 1.)) : t < 0. ? mix(b, c, (t + .9) / .9)
        : t < .9 ? mix(c, d, t / .9) : mix(d, e, clamp((t - .9) / 1.2, 0., 1.)); }
    void main(){
      vec2 p = gl_FragCoord.xy / dpr;
      vec3 col = ramp(at(p).r);
      vec2 mid = (floor(p / cell) + .5) * cell;
      vec2 qu = at(mid).gb;
      float turn = .5 * atan(qu.y, qu.x + 1e-5) + beta;
      float len = cell * .46 * clamp(length(qu) / 1.7, .12, 1.);
      vec2 v = p - mid; float c = cos(turn), s = sin(turn);
      vec2 w = vec2(c * v.x + s * v.y, c * v.y - s * v.x);
      float d = length(vec2(max(abs(w.x) - len, 0.), w.y));
      col = mix(col, vec3(.047,.078,.27), 1. - smoothstep(.75, 1.55, d));
      gl_FragColor = vec4(col, 1.);
    }`;

  let beta = 0, paused = still.matches, onScreen = true, frame = 0, last = 0, clock = 0;
  let intro = still.matches ? 1 : 0;
  const lens = { x: 0, y: 0, tx: 0, ty: 0, held: false };

  const setUpSky = () => {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return null;
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeSky(256));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const at = (name) => gl.getUniformLocation(program, name);
    const u = { drift: at("drift"), lens: at("lens"), beta: at("beta"), pull: at("pull"), dpr: at("dpr"), cell: at("cell") };
    return () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = view.clientWidth, h = view.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      gl.uniform2f(u.drift, clock * 7, clock * 2.5);
      gl.uniform2f(u.lens, lens.x, h - lens.y);
      gl.uniform1f(u.beta, beta * Math.PI / 180);
      gl.uniform1f(u.pull, 62);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.cell, w < 560 ? 19 : 23);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  };
  const ready = setUpSky();
  const draw = ready || (() => {});
  // Without WebGL the map photograph behind the canvas shows instead.
  if (!ready) canvas.hidden = true;

  const tick = (now) => {
    frame = 0;
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    clock += dt;
    if (intro < 1) {
      intro = Math.min(1, intro + dt / 2.4);
      beta = 45 * (1 - intro) ** 3;
      slider.value = beta;
      showBeta(beta);
    }
    if (!lens.held) {
      lens.tx = view.clientWidth * (0.5 + 0.3 * Math.sin(clock * 0.31));
      lens.ty = view.clientHeight * (0.48 + 0.26 * Math.sin(clock * 0.43 + 1));
    }
    const ease = 1 - Math.exp(-dt * 7);
    lens.x += (lens.tx - lens.x) * ease;
    lens.y += (lens.ty - lens.y) * ease;
    draw();
    wake();
  };
  const wake = () => {
    if (!frame && !paused && onScreen) frame = requestAnimationFrame(tick);
  };

  lens.x = lens.tx = view.clientWidth * 0.5;
  lens.y = lens.ty = view.clientHeight * 0.6;
  slider.addEventListener("input", () => {
    intro = 1;
    beta = Number(slider.value);
    showBeta(beta);
    draw();
  });
  const follow = (event) => {
    const box = view.getBoundingClientRect();
    lens.held = true;
    lens.tx = event.clientX - box.left;
    lens.ty = event.clientY - box.top;
    if (paused) {
      lens.x = lens.tx;
      lens.y = lens.ty;
      draw();
    }
  };
  view.addEventListener("pointermove", follow);
  view.addEventListener("pointerdown", follow);
  ["pointerleave", "pointercancel"].forEach((name) => view.addEventListener(name, () => { lens.held = false; }));
  const setPaused = (value) => {
    paused = value;
    pause.textContent = paused ? "Play" : "Pause";
    if (paused) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    last = performance.now();
    wake();
  };
  pause.addEventListener("click", () => {
    if (intro < 1) {
      intro = 1;
      beta = 0;
      slider.value = 0;
      showBeta(0);
      draw();
    }
    setPaused(!paused);
  });
  const skySeen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    last = performance.now();
    wake();
  });
  skySeen.observe(view);
  const skySize = new ResizeObserver(() => draw());
  skySize.observe(view);
  slider.value = 0;
  showBeta(0);
  setPaused(paused);

  // ---- Journey: polarization carried along the line of sight, driven by scroll ----
  const path = document.querySelector("[data-journey]");
  const ctx = path.getContext("2d");
  const colour = { cold: "#1a2fb0", sky: "#cfe6f7", hot: "#ff5533", night: "#0c1445" };
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const patches = [[-0.5, -0.4, 0.34, 1], [0.35, -0.55, 0.26, 0], [0.1, 0.1, 0.36, 1], [-0.55, 0.45, 0.3, 0], [0.6, 0.35, 0.3, 1], [-0.05, 0.8, 0.24, 0], [-0.95, 0.05, 0.2, 0], [0.75, -0.15, 0.16, 0]];
  const galaxies = [[0, 0, 1], [-0.9, 0.25, 0.6], [0.85, 0.3, 0.66], [-0.35, 0.75, 0.5], [0.45, 0.85, 0.44], [-1.35, 0.8, 0.34], [1.4, 0.8, 0.34]];
  let shown = still.matches ? 1 : 0;

  const oval = (x, y, rx, ry, turn, fill) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const drawJourney = () => {
    const w = path.clientWidth, h = path.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    path.width = w * dpr;
    path.height = h * dpr;
    ctx.scale(dpr, dpr);
    const base = h * 0.6, r = h * 0.3, narrow = w < 560;
    const sourceX = Math.max(r, w * 0.1), massX = w * 0.355, dishX = w * 0.875;
    const y = (x) => base - h * 0.34 * Math.exp(-(((x - massX) / (w * 0.085)) ** 2));

    // Source: hot and cold patches on the last-scattering surface.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sourceX, base, r, 0, TAU);
    ctx.fillStyle = colour.sky;
    ctx.fill();
    ctx.clip();
    patches.forEach(([a, b, s, hot]) => oval(sourceX + a * r, base + b * r, s * r, s * r * 0.78, a, hot ? "#ff8d70" : "#5a78dc"));
    ctx.restore();

    // Mass: a cluster of galaxies that deflects the path.
    galaxies.forEach(([a, b, s]) => {
      const x = massX + a * h * 0.13, gy = base + h * 0.1 + b * h * 0.13, turn = a * 0.9 - 0.5;
      oval(x, gy, s * h * 0.085, s * h * 0.042, turn, colour.cold);
      oval(x, gy, s * h * 0.032, s * h * 0.02, turn, "#fff");
    });

    // Telescope dish, facing the light.
    const t = h * 0.3;
    ctx.save();
    ctx.translate(dishX, base);
    ctx.fillStyle = colour.night;
    ctx.beginPath();
    ctx.moveTo(t * 0.02, t * 0.1);
    ctx.lineTo(t * 0.3, t * 0.1);
    ctx.lineTo(t * 0.5, t * 1.15);
    ctx.lineTo(-t * 0.2, t * 1.15);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-t * 0.1, 0, t * 0.5, t * 0.85, 0, -TAU / 4, TAU / 4);
    ctx.fill();
    oval(-t * 0.1, 0, t * 0.2, t * 0.85, 0, colour.night);
    oval(-t * 0.12, 0, t * 0.15, t * 0.76, 0, colour.sky);
    ctx.strokeStyle = colour.night;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-t * 0.12, -t * 0.72);
    ctx.lineTo(-t * 0.62, 0);
    ctx.lineTo(-t * 0.12, t * 0.72);
    ctx.stroke();
    oval(-t * 0.62, 0, t * 0.08, t * 0.1, 0, colour.night);
    ctx.restore();

    // Light: each line is the polarization direction at that point.
    const from = sourceX + r + 12, to = dishX - t * 0.85;
    const n = narrow ? 18 : Math.round((to - from) / 21);
    const head = from + (to - from) * shown;
    const len = h * (narrow ? 0.062 : 0.075);
    ctx.lineCap = "round";
    for (let i = 0; i <= n; i += 1) {
      const x = mix(from, to, i / n), lit = x <= head + 1;
      const amount = smooth(w * 0.52, w * 0.74, x);
      const turn = Math.PI / 2 + amount * Math.PI / 4;
      ctx.strokeStyle = lit ? `rgb(${mix(26, 255, amount)},${mix(47, 85, amount)},${mix(176, 51, amount)})` : "#c9d3ee";
      ctx.lineWidth = lit ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(turn) * len, y(x) - Math.sin(turn) * len);
      ctx.lineTo(x + Math.cos(turn) * len, y(x) + Math.sin(turn) * len);
      ctx.stroke();
    }
    if (shown > 0 && shown < 1) oval(head, y(head), 7, 7, 0, colour.hot);
  };
  const followScroll = () => {
    if (still.matches) return;
    const box = path.getBoundingClientRect();
    const next = Math.max(0, Math.min(1, (innerHeight * 0.92 - box.top) / (innerHeight * 0.62)));
    if (next !== shown) {
      shown = next;
      drawJourney();
    }
  };
  addEventListener("scroll", followScroll, { passive: true });
  const journeySize = new ResizeObserver(() => {
    followScroll();
    drawJourney();
  });
  journeySize.observe(path);

  // ---- Papers: filter by topic ----
  const buttons = [...document.querySelectorAll("[data-filter]")];
  const rows = [...document.querySelectorAll(".paper-list li")];
  buttons.forEach((button) => button.addEventListener("click", () => {
    const key = button.dataset.filter;
    const apply = () => {
      buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      rows.forEach((row) => { row.hidden = key !== "all" && !row.dataset.topics.split(" ").includes(key); });
    };
    if (document.startViewTransition && !still.matches) document.startViewTransition(apply);
    else apply();
  }));
})();
