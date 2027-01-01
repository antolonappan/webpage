// The redesigned pages. Each part runs only where its markup exists.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const ratio = () => Math.min(devicePixelRatio || 1, 2);

  // One clock drives both animations. Each is drawn only while it is on screen.
  const scenes = [];
  let paused = still, frame = 0, last = 0, clock = 0;
  const tick = (now) => {
    frame = 0;
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    clock += dt;
    scenes.forEach((scene) => { if (scene.seen) scene.draw(dt); });
    wake();
  };
  const wake = () => {
    if (frame || paused || !scenes.some((scene) => scene.seen)) return;
    frame = requestAnimationFrame(tick);
  };
  const addScene = (element, draw) => {
    const scene = { draw, seen: false };
    scenes.push(scene);
    const seen = new IntersectionObserver(([entry]) => {
      scene.seen = entry.isIntersecting;
      if (!frame) last = performance.now();
      wake();
    });
    seen.observe(element);
    const size = new ResizeObserver(() => draw(0));
    size.observe(element);
  };
  document.querySelectorAll("[data-pause]").forEach((button) => {
    button.textContent = paused ? "Play" : "Pause";
    button.addEventListener("click", () => {
      paused = !paused;
      button.textContent = paused ? "Play" : "Pause";
      last = performance.now();
      if (paused) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      wake();
    });
  });

  // ---- Sky: temperature in colour, polarization as short turning lines ----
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
    for (let m = 0; m < 300; m += 1) {
      const k = 3 + 30 * random() ** 0.8;
      const a = random() * TAU;
      const kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a));
      if (!kx && !ky) continue;
      const kk = Math.hypot(kx, ky), phase = random() * TAU, angle = 2 * Math.atan2(ky, kx);
      const t = 1 / (1 + kk / 12);
      const e = Math.exp(-(((kk - 12) / 7) ** 2));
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

  // bend() holds two masses: one follows the pointer, one sits behind the portrait
  // and wraps the sky around it, like an Einstein ring.
  const fragment = `
    precision highp float;
    uniform sampler2D sky; uniform vec2 drift, lens; uniform vec3 face; uniform float beta, dpr, cell;
    vec2 bend(vec2 p){
      vec2 d = p - lens; float r2 = dot(d, d);
      vec2 f = p - face.xy; float s2 = max(dot(f, f), 1.), R2 = max(face.z * face.z, 1.);
      return p - 66. * d / sqrt(r2 + 900.) * exp(-r2 / 30000.)
               - f * (1.7 * R2 / s2) * exp(-s2 / (R2 * 5.)); }
    vec3 at(vec2 p){ return (texture2D(sky, (bend(p) + drift) / 1640.).rgb - .5) * 6.07; }
    vec3 ramp(float t){
      vec3 a = vec3(.16,.27,.42), b = vec3(.56,.67,.75), c = vec3(.96,.93,.85), d = vec3(.87,.69,.56), e = vec3(.62,.24,.20);
      return t < -.9 ? mix(a, b, clamp((t + 2.1) / 1.2, 0., 1.)) : t < 0. ? mix(b, c, (t + .9) / .9)
        : t < .9 ? mix(c, d, t / .9) : mix(d, e, clamp((t - .9) / 1.2, 0., 1.)); }
    void main(){
      vec2 p = gl_FragCoord.xy / dpr;
      vec3 col = ramp(at(p).r);
      vec2 mid = (floor(p / cell) + .5) * cell;
      vec2 qu = at(mid).gb;
      float turn = .5 * atan(qu.y, qu.x + 1e-5) + beta;
      float len = cell * .46 * clamp(length(qu) / 1.6, .16, 1.);
      vec2 v = p - mid; float c = cos(turn), s = sin(turn);
      vec2 w = vec2(c * v.x + s * v.y, c * v.y - s * v.x);
      float d = length(vec2(max(abs(w.x) - len, 0.), w.y));
      col = mix(col, vec3(.086,.125,.184), 1. - smoothstep(.8, 1.6, d));
      gl_FragColor = vec4(col, 1.);
    }`;

  const skyPainter = (canvas) => {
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeSky(512));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const at = {};
    ["drift", "lens", "face", "beta", "dpr", "cell"].forEach((name) => { at[name] = gl.getUniformLocation(program, name); });
    return ({ w, h, lens, face, beta }) => {
      const dpr = ratio();
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      gl.uniform2f(at.drift, clock * 6, clock * 2);
      gl.uniform2f(at.lens, lens.x, h - lens.y);
      gl.uniform3f(at.face, face.x, h - face.y, face.r);
      gl.uniform1f(at.beta, beta);
      gl.uniform1f(at.dpr, dpr);
      gl.uniform1f(at.cell, w < 560 ? 21 : 25);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  };

  const view = document.querySelector("[data-sky]");
  if (view) {
    const canvas = view.querySelector("canvas");
    const portrait = view.querySelector("[data-portrait]");
    const eBar = document.querySelector("[data-e]");
    const paint = skyPainter(canvas);
    // Without WebGL the map photograph behind the canvas shows instead.
    if (!paint) canvas.hidden = true;
    const lens = { x: 0, y: 0, tx: 0, ty: 0, held: false, placed: false };

    const drawSky = (dt) => {
      const w = view.clientWidth, h = view.clientHeight;
      if (!w || !paint) return;
      const box = view.getBoundingClientRect(), p = portrait.getBoundingClientRect();
      const face = { x: p.left + p.width / 2 - box.left, y: p.top + p.height / 2 - box.top, r: p.width / 2 };
      if (!lens.held) {
        lens.tx = w * (0.5 + 0.36 * Math.sin(clock * 0.27 + 2));
        lens.ty = h * (0.5 + 0.32 * Math.sin(clock * 0.41 + 1));
      }
      const ease = lens.placed ? 1 - Math.exp(-dt * 7) : 1;
      lens.placed = true;
      lens.x += (lens.tx - lens.x) * ease;
      lens.y += (lens.ty - lens.y) * ease;
      // The lines turn 9 degrees a second. A share sin²(2 beta) of the E-mode power becomes B-mode.
      const beta = clock * 9 * Math.PI / 180;
      eBar.style.width = `${100 * Math.cos(2 * beta) ** 2}%`;
      paint({ w, h, lens, face, beta });
    };
    const follow = (event) => {
      const box = view.getBoundingClientRect();
      lens.held = true;
      lens.tx = event.clientX - box.left;
      lens.ty = event.clientY - box.top;
      if (paused) {
        lens.placed = false;
        drawSky(0);
      }
    };
    view.addEventListener("pointermove", follow);
    view.addEventListener("pointerdown", follow);
    ["pointerleave", "pointercancel"].forEach((name) => view.addEventListener(name, () => { lens.held = false; }));
    addScene(view, drawSky);
  }

  // ---- Typewriter line. The full text keeps its space, so nothing moves while it types. ----
  const typed = document.querySelector("[data-typed]");
  if (typed && !still) {
    const text = typed.textContent;
    const done = document.createElement("span"), rest = document.createElement("span"), caret = document.createElement("span");
    rest.className = "rest";
    caret.className = "caret";
    rest.textContent = text;
    typed.setAttribute("aria-label", text);
    typed.setAttribute("role", "text");
    typed.replaceChildren(done, caret, rest);
    let count = 0;
    const type = () => {
      count += 1;
      done.textContent = text.slice(0, count);
      rest.textContent = text.slice(count);
      if (count < text.length) setTimeout(type, text[count - 1] === "," ? 260 : 24 + 34 * Math.random());
      else setTimeout(() => caret.remove(), 1800);
    };
    setTimeout(type, 700);
  }

  // ---- Journey: two rays from the same patch of sky, revealed by scrolling ----
  const path = document.querySelector("[data-journey]");
  if (path) {
    const ctx = path.getContext("2d");
    const stepItems = [...document.querySelectorAll("[data-steps] > li")];
    const colour = { cold: "#1d3354", sky: "#ece3d0", hot: "#9e3d33", night: "#16202f", rule: "#d8cdb6" };
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const patches = [[-0.5, -0.4, 0.34, 1], [0.35, -0.55, 0.26, 0], [0.1, 0.1, 0.36, 1], [-0.55, 0.45, 0.3, 0], [0.6, 0.35, 0.3, 1], [-0.05, 0.8, 0.24, 0], [-0.95, 0.05, 0.2, 0], [0.75, -0.15, 0.16, 0]];
    const galaxies = [[0, 0, 1], [-0.95, -0.45, 0.6], [0.95, 0.4, 0.66], [-0.5, 0.8, 0.5], [0.45, -0.85, 0.46], [-1.5, 0.35, 0.36], [1.55, -0.3, 0.36]];
    let shown = still ? 1 : 0;

    const oval = (x, y, rx, ry, turn, fill) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const drawJourney = () => {
      const w = path.clientWidth, h = path.clientHeight, dpr = ratio();
      if (!w) return;
      path.width = w * dpr;
      path.height = h * dpr;
      ctx.scale(dpr, dpr);
      const base = h * 0.5, r = Math.min(h * 0.27, w * 0.11), narrow = w < 560;
      const sourceX = Math.max(r, w * 0.1), massX = w * 0.37, dishX = w * 0.9, t = Math.min(h * 0.25, w * 0.11);
      const near = (x) => Math.exp(-(((x - massX) / (w * 0.1)) ** 2));
      const from = sourceX + r + 12, to = dishX - t * 0.9;
      // Both rays curve around the mass, towards it, and meet at the telescope.
      const y = (x, side) => base + side * h * (0.075 * (1 - smooth(w * 0.55, to, x) * 0.35) + 0.27 * near(x));

      // The well the mass makes.
      [1.5, 1.08, 0.7].forEach((s, i) => oval(massX, base, w * 0.1 * s, h * 0.235 * s, 0, ["#f6f1e5", "#f1eadb", "#e9dfc9"][i]));
      galaxies.forEach(([a, b, s], i) => {
        const x = massX + a * r * 0.42, gy = base + b * r * 0.42, turn = a * 0.9 - 0.5 + clock * (i % 2 ? -0.16 : 0.12);
        oval(x, gy, s * r * 0.3, s * r * 0.14, turn, colour.cold);
        oval(x, gy, s * r * 0.11, s * r * 0.07, turn, "#fff");
      });

      // Source: hot and cold patches on the last-scattering surface.
      ctx.save();
      ctx.beginPath();
      ctx.arc(sourceX, base, r, 0, TAU);
      ctx.fillStyle = colour.sky;
      ctx.fill();
      ctx.clip();
      patches.forEach(([a, b, s, hot], i) => {
        const size = s * r * (1 + 0.08 * Math.sin(clock * 0.9 + i * 1.7));
        oval(sourceX + a * r, base + b * r, size, size * 0.78, a, hot ? "#c98a70" : "#6f8ba3");
      });
      ctx.restore();

      // Telescope dish, facing the light.
      ctx.save();
      ctx.translate(dishX, base);
      ctx.fillStyle = colour.night;
      ctx.beginPath();
      ctx.moveTo(t * 0.02, t * 0.1);
      ctx.lineTo(t * 0.3, t * 0.1);
      ctx.lineTo(t * 0.55, t * 1.7);
      ctx.lineTo(-t * 0.25, t * 1.7);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-t * 0.1, 0, t * 0.5, t, 0, -TAU / 4, TAU / 4);
      ctx.fill();
      oval(-t * 0.1, 0, t * 0.22, t, 0, colour.night);
      oval(-t * 0.12, 0, t * 0.17, t * 0.9, 0, colour.sky);
      ctx.strokeStyle = colour.night;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-t * 0.12, -t * 0.86);
      ctx.lineTo(-t * 0.66, 0);
      ctx.lineTo(-t * 0.12, t * 0.86);
      ctx.stroke();
      oval(-t * 0.66, 0, t * 0.08, t * 0.1, 0, colour.night);
      ctx.restore();

      // Light: each line is the polarization direction at that point, swelling as the wave passes.
      const n = narrow ? 20 : Math.round((to - from) / 17);
      const head = from + (to - from) * shown;
      const size = h * 0.06;
      ctx.lineCap = "round";
      [-1, 1].forEach((side) => {
        for (let i = 0; i <= n; i += 1) {
          const x = mix(from, to, i / n), lit = x <= head + 1;
          const amount = smooth(w * 0.54, w * 0.74, x);
          const turn = Math.PI / 2 + amount * Math.PI / 4;
          const wave = still ? 1 : 0.4 + 0.6 * Math.abs(Math.sin(i * 0.33 - clock * 1.9));
          const len = size * (lit ? wave : 0.4);
          ctx.strokeStyle = lit ? `rgb(${mix(29, 158, amount)},${mix(51, 61, amount)},${mix(84, 51, amount)})` : colour.rule;
          ctx.lineWidth = lit ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(turn) * len, y(x, side) - Math.sin(turn) * len);
          ctx.lineTo(x + Math.cos(turn) * len, y(x, side) + Math.sin(turn) * len);
          ctx.stroke();
        }
        if (shown > 0 && shown < 1) oval(head, y(head, side), 7, 7, 0, colour.hot);
      });
      stepItems.forEach((item, i) => item.style.setProperty("--p", Math.max(0, Math.min(1, shown * 4 - i)).toFixed(3)));
    };
    const followScroll = () => {
      if (still) return;
      const box = path.getBoundingClientRect();
      if (!box.height) return;
      const next = Math.max(0, Math.min(1, (innerHeight * 0.9 - box.top) / (innerHeight * 0.7)));
      if (next !== shown) {
        shown = next;
        if (paused) drawJourney();
      }
    };
    addEventListener("scroll", followScroll, { passive: true });
    addScene(path, () => {
      followScroll();
      drawJourney();
    });
  }

  // ---- Papers on the home page: pick a spot, read about that paper ----
  const details = document.querySelector("[data-details]");
  if (details) {
    const section = details.closest("section");
    const spots = [...section.querySelectorAll(".spot")];
    const articles = [...details.querySelectorAll("[data-detail]")];
    const steppers = [...section.querySelectorAll("[data-step]")];
    let current = 0;
    const show = (index) => {
      current = index;
      const id = articles[index].dataset.detail;
      articles.forEach((article, i) => { article.hidden = i !== index; });
      spots.forEach((spot) => {
        spot.classList.toggle("is-on", spot.dataset.paperId === id);
        spot.setAttribute("aria-pressed", String(spot.dataset.paperId === id));
      });
      steppers.forEach((button) => { button.disabled = !articles[index + Number(button.dataset.step)]; });
    };
    spots.forEach((spot) => spot.addEventListener("click", () => {
      show(articles.findIndex((article) => article.dataset.detail === spot.dataset.paperId));
    }));
    steppers.forEach((button) => button.addEventListener("click", () => show(current + Number(button.dataset.step))));
    show(0);
  }

  // ---- Publications page: search, filter by topic, jump from a spot ----
  const search = document.getElementById("paper-search");
  if (search) {
    const entries = [...document.querySelectorAll("[data-entry]")];
    const yearGroups = [...document.querySelectorAll("[data-year]")];
    const map = document.querySelector(".map-band [data-map]");
    const laneButtons = [...map.querySelectorAll("[data-lane]")];
    const spots = [...map.querySelectorAll(".spot")];
    const count = document.querySelector("[data-count]");
    const none = document.querySelector("[data-none]");
    const firstAuthor = document.getElementById("first-author");
    let lane = "";
    const apply = () => {
      const query = search.value.trim().toLowerCase();
      entries.forEach((entry) => {
        entry.hidden = !((!firstAuthor.checked || "first" in entry.dataset) && (!lane || entry.dataset.topics.split(" ").includes(lane)) && (!query || entry.dataset.search.includes(query)));
      });
      yearGroups.forEach((group) => { group.hidden = !group.querySelector("[data-entry]:not([hidden])"); });
      const total = entries.filter((entry) => !entry.hidden).length;
      count.textContent = total === 1 ? "1 paper" : `${total} papers`;
      none.hidden = total > 0;
      map.classList.toggle("has-lane", Boolean(lane));
      laneButtons.forEach((button) => {
        const on = button.dataset.lane === lane;
        button.setAttribute("aria-pressed", String(on));
        button.closest(".lane").classList.toggle("is-lane", on);
      });
    };
    search.addEventListener("input", apply);
    firstAuthor.addEventListener("change", apply);
    laneButtons.forEach((button) => button.addEventListener("click", () => {
      lane = lane === button.dataset.lane ? "" : button.dataset.lane;
      apply();
    }));
    spots.forEach((spot) => spot.addEventListener("click", () => {
      const entry = entries.find((item) => item.dataset.entry === spot.dataset.paperId);
      if (entry.hidden) {
        lane = "";
        search.value = "";
        firstAuthor.checked = false;
        apply();
      }
      spots.forEach((other) => other.classList.toggle("is-on", other.dataset.paperId === spot.dataset.paperId));
      entry.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      entry.focus({ preventScroll: true });
      entry.classList.remove("is-found");
      void entry.offsetWidth;
      entry.classList.add("is-found");
    }));
  }

  // ---- Chapter contents: closed on small screens, and marks the part being read ----
  const contents = document.querySelector("[data-contents]");
  if (contents) {
    if (matchMedia("(max-width: 1000px)").matches) contents.open = false;
    const links = [...contents.querySelectorAll("a")];
    const parts = links.map((link) => document.getElementById(link.hash.slice(1)));
    const mark = () => {
      let now = -1;
      parts.forEach((part, i) => { if (part.getBoundingClientRect().top < 140) now = i; });
      links.forEach((link, i) => link.classList.toggle("is-now", i === now));
    };
    addEventListener("scroll", mark, { passive: true });
    mark();
  }

  // ---- Tutorial lines draw themselves the first time they are seen ----
  if (!still) {
    document.querySelectorAll("[data-track]").forEach((track) => {
      track.classList.add("is-waiting");
      const seen = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        track.classList.remove("is-waiting");
        seen.disconnect();
      }, { threshold: 0.2 });
      seen.observe(track);
    });
  }
})();
