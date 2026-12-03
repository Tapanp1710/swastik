/* =========================================================
   3D pickle jar (Three.js) — spins 360°, then the lid comes off.
   createJar(canvas, state) → dispose()
   state.progress (spin) and state.lid (0..1) are tweened by the page.
   ========================================================= */
import * as THREE from "three";

export function webglSupported() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) { return false; }
}

export function createJar(canvas, state, onReady) {
  return init(THREE);

  /* ---------- canvas textures ---------- */
  function makeCanvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

  function pickleTexture(THREE) {
    var c = makeCanvas(1024, 512), g = c.getContext("2d");
    var grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, "#C2410C"); grd.addColorStop(0.5, "#B23A0A"); grd.addColorStop(1, "#8E2A06");
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
    var cols = ["#F59F00", "#E8590C", "#FFA94D", "#D9480F", "#FFD43B", "#F08C00"];
    for (var i = 0; i < 230; i++) {
      var x = Math.random() * 1024, y = Math.random() * 512, r = 12 + Math.random() * 30;
      g.save(); g.translate(x, y); g.rotate(Math.random() * Math.PI);
      g.beginPath();
      var pts = 6 + Math.floor(Math.random() * 3);
      for (var k = 0; k < pts; k++) {
        var a = (k / pts) * Math.PI * 2, rr = r * (0.65 + Math.random() * 0.4);
        g[k ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr * 0.75);
      }
      g.closePath();
      g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.85; g.fill();
      g.globalAlpha = 0.35; g.strokeStyle = "#6B1D03"; g.lineWidth = 3; g.stroke();
      g.globalAlpha = 0.35; g.fillStyle = "#FFF3BF"; g.beginPath(); g.ellipse(-r * 0.25, -r * 0.25, r * 0.25, r * 0.12, 0.4, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.globalAlpha = 0.9;
    for (var s = 0; s < 900; s++) {
      g.fillStyle = Math.random() < 0.7 ? "#3B1E08" : "#F2E2B5";
      g.beginPath(); g.arc(Math.random() * 1024, Math.random() * 512, 1.5 + Math.random() * 2.2, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }

  function labelTexture(THREE) {
    var W = 2048, H = 640;
    var c = makeCanvas(W, H), g = c.getContext("2d");
    function draw() {
      g.clearRect(0, 0, W, H);
      var grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, "#FFDFA3"); grd.addColorStop(0.5, "#FFCD7C"); grd.addColorStop(1, "#EF9300");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // raspberry bands with scallops
      g.fillStyle = "#8C0037"; g.fillRect(0, 0, W, 70); g.fillRect(0, H - 70, W, 70);
      for (var x = 0; x < W + 40; x += 56) {
        g.beginPath(); g.arc(x, 70, 28, 0, Math.PI); g.fill();
        g.beginPath(); g.arc(x, H - 70, 28, Math.PI, 0); g.fill();
      }
      g.fillStyle = "#FFFADA";
      for (var d = 20; d < W; d += 56) { g.beginPath(); g.arc(d, 35, 7, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(d, H - 35, 7, 0, Math.PI * 2); g.fill(); }
      // central white badge
      var cx = W / 2, cy = H / 2;
      g.fillStyle = "#FFFADA";
      roundRect(g, cx - 560, cy - 200, 1120, 400, 200); g.fill();
      g.lineWidth = 10; g.strokeStyle = "#E94584"; g.stroke();
      g.lineWidth = 3; g.setLineDash([14, 12]); roundRect(g, cx - 528, cy - 170, 1056, 340, 170); g.stroke(); g.setLineDash([]);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "#8C0037"; g.font = "800 190px Fraunces, Georgia, serif";
      g.fillText("SWASTIK", cx, cy - 22);
      g.fillStyle = "#6E002B"; g.font = "600 58px Poppins, Arial, sans-serif";
      g.fillText("H O M E   F O O D", cx, cy + 112);
      // side decorations
      [cx - 790, cx + 790].forEach(function (sx, idx) {
        g.save(); g.translate(sx, cy); g.rotate(idx ? 0.5 : -0.5);
        g.fillStyle = "#D7261E"; g.beginPath(); g.moveTo(-90, 0); g.bezierCurveTo(-40, -50, 60, -40, 110, 30); g.bezierCurveTo(40, 0, -40, 20, -90, 22); g.closePath(); g.fill();
        g.strokeStyle = "#2F7A1F"; g.lineWidth = 14; g.lineCap = "round"; g.beginPath(); g.moveTo(-90, 10); g.quadraticCurveTo(-120, -10, -112, -50); g.stroke();
        g.restore();
        g.fillStyle = "#6E002B"; g.font = "600 40px Poppins, Arial, sans-serif";
        g.fillText(idx ? "NO PRESERVATIVES" : "HOMEMADE", sx, cy + 130);
        g.font = "500 44px 'Noto Sans Telugu', sans-serif";
        g.fillText(idx ? "స్వచ్ఛమైనది" : "ఇంటి రుచి", sx, cy - 120);
      });
    }
    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    draw();
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(); t.needsUpdate = true; });
    return t;
  }

  function lidTopTexture(THREE) {
    var c = makeCanvas(512, 512), g = c.getContext("2d");
    var grd = g.createRadialGradient(220, 200, 20, 256, 256, 256);
    grd.addColorStop(0, "#E94584"); grd.addColorStop(1, "#8C0037");
    g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "rgba(255,240,200,.6)"; g.lineWidth = 6;
    g.beginPath(); g.arc(256, 256, 200, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#FFFADA"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "800 150px Fraunces, Georgia, serif"; g.fillText("S", 256, 268);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function shadowTexture(THREE) {
    var c = makeCanvas(256, 256), g = c.getContext("2d");
    var grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grd.addColorStop(0, "rgba(90,0,35,.45)"); grd.addColorStop(0.5, "rgba(90,0,35,.15)"); grd.addColorStop(1, "rgba(90,0,35,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    var t = new THREE.CanvasTexture(c); return t;
  }

  /* ---------- scene ---------- */
  function init(THREE) {
    var small = window.matchMedia("(max-width: 767px)").matches;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    // studio environment for reflections (built in-code, no HDR download)
    var pmrem = new THREE.PMREMGenerator(renderer);
    var env = new THREE.Scene();
    env.background = new THREE.Color(0xfffada);
    function panel(color, x, y, z, w, h) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    }
    panel(new THREE.Color(6, 6, 5.5), 4, 5, 6, 6, 3);
    panel(new THREE.Color(4, 3, 1.6), -6, 2, -3, 4, 6);
    panel(new THREE.Color(3, 3, 3), 0, -4, 4, 8, 2);
    panel(new THREE.Color(5, 4.5, 4), -5, 4, 5, 2, 5);
    scene.environment = pmrem.fromScene(env, 0.035).texture;

    var key = new THREE.DirectionalLight(0xfff1d6, 2.4); key.position.set(4, 6, 6); scene.add(key);
    var rim = new THREE.DirectionalLight(0xffa94d, 2.0); rim.position.set(-5, 3, -4); scene.add(rim);
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0xef9300, 0.6));

    var jar = new THREE.Group();
    var spin = new THREE.Group();     // receives scroll rotation
    jar.add(spin);
    scene.add(jar);

    var V = function (x, y) { return new THREE.Vector2(x, y); };

    // contents (pickle)
    var contentProfile = [V(0, 0.06), V(0.86, 0.06), V(0.97, 0.14), V(1.0, 0.36), V(1.0, 1.98), V(0.94, 2.06), V(0, 2.06)];
    var contents = new THREE.Mesh(
      new THREE.LatheGeometry(contentProfile, 96),
      new THREE.MeshPhysicalMaterial({ map: pickleTexture(THREE), roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 })
    );
    spin.add(contents);

    // oil layer on top
    var oil = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), new THREE.MeshPhysicalMaterial({ color: 0xd9480f, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }));
    oil.rotation.x = -Math.PI / 2; oil.position.y = 2.07; spin.add(oil);

    // glass
    var glassProfile = [V(0, 0), V(0.82, 0), V(0.98, 0.04), V(1.05, 0.18), V(1.08, 0.4), V(1.08, 2.02), V(1.04, 2.22), V(0.94, 2.36), V(0.88, 2.42), V(0.88, 2.62)];
    var glassGeo = new THREE.LatheGeometry(glassProfile, 128);
    var glass = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false
    }));
    glass.renderOrder = 2;
    spin.add(glass);

    // fresnel rim for glass edges
    var rimMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0xfff4d6) } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(uColor*f*0.9, f*0.9); }"
    });
    var glassRim = new THREE.Mesh(glassGeo, rimMat);
    glassRim.scale.setScalar(1.002); glassRim.renderOrder = 3;
    spin.add(glassRim);

    // label wraps ~200° of the front
    var L = Math.PI * 1.12;
    var label = new THREE.Mesh(
      new THREE.CylinderGeometry(1.095, 1.095, 1.12, 128, 1, true, -L / 2, L),
      new THREE.MeshStandardMaterial({ map: labelTexture(THREE), roughness: 0.55, metalness: 0, side: THREE.FrontSide })
    );
    label.position.y = 1.2; label.renderOrder = 4;
    spin.add(label);

    // twine at neck
    var twine = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 12, 96), new THREE.MeshStandardMaterial({ color: 0xc08a4b, roughness: 0.9 }));
    twine.rotation.x = Math.PI / 2; twine.position.y = 2.47; spin.add(twine);

    // lid
    var lid = new THREE.Group();
    var lidMat = new THREE.MeshPhysicalMaterial({ color: 0x8c0037, metalness: 0.45, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
    var lidBody = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.38, 96, 1, true), lidMat);
    lid.add(lidBody);
    var lidTop = new THREE.Mesh(new THREE.CircleGeometry(0.97, 96), new THREE.MeshPhysicalMaterial({ map: lidTopTexture(THREE), metalness: 0.35, roughness: 0.3, clearcoat: 1 }));
    lidTop.rotation.x = -Math.PI / 2; lidTop.position.y = 0.19; lid.add(lidTop);
    [0.19, -0.19].forEach(function (y) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.035, 12, 96), lidMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = y; lid.add(ring);
    });
    // knurled ridges
    var ridgeGeo = new THREE.BoxGeometry(0.03, 0.28, 0.03);
    for (var i = 0; i < 72; i++) {
      var a = (i / 72) * Math.PI * 2;
      var ridge = new THREE.Mesh(ridgeGeo, lidMat);
      ridge.position.set(Math.sin(a) * 0.98, 0, Math.cos(a) * 0.98);
      lid.add(ridge);
    }
    var lidBaseY = 2.68;
    lid.position.y = lidBaseY;
    spin.add(lid);

    // soft contact shadow (doesn't rotate)
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: shadowTexture(THREE), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.02;
    scene.add(shadow);

    // floating spice particles around the jar
    var specks = new THREE.Group();
    var speckCols = [0xffc83d, 0xf2711c, 0xd7261e, 0x4e8f28, 0xffe08a];
    for (var s = 0; s < (small ? 18 : 34); s++) {
      var geo = s % 3 === 0 ? new THREE.IcosahedronGeometry(0.06 + Math.random() * 0.05, 0) : new THREE.SphereGeometry(0.04 + Math.random() * 0.04, 10, 10);
      var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: speckCols[s % speckCols.length], roughness: 0.5 }));
      var ang = Math.random() * Math.PI * 2, rad = 1.6 + Math.random() * 1.4;
      m.userData = { ang: ang, rad: rad, y: Math.random() * 3.2, speed: 0.15 + Math.random() * 0.35, bob: Math.random() * 6 };
      specks.add(m);
    }
    scene.add(specks);

    /* ---------- sizing ---------- */
    var wrap = canvas.parentElement;
    function resize() {
      var w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      var fovR = THREE.MathUtils.degToRad(camera.fov / 2);
      var needH = (4.4 / 2) / Math.tan(fovR); // jar plus the lid lifted mid-spin
      var needW = (3.4 / 2) / (Math.tan(fovR) * camera.aspect);
      var dist = Math.max(needH, needW) * 1.08;
      camera.position.set(0, 2.5, dist);
      camera.lookAt(0, 1.8, 0);
      camera.updateProjectionMatrix();
    }
    var ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    /* ---------- interaction ---------- */
    function onPointer(e) {
      state.tx = (e.clientX / window.innerWidth) * 2 - 1;
      state.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }
    window.addEventListener("pointermove", onPointer, { passive: true });
    var io = new IntersectionObserver(function (en) { state.visible = en[0].isIntersecting; }, { threshold: 0 });
    io.observe(wrap);
    var raf = 0;

    /* ---------- loop ---------- */
    var clock = new THREE.Clock();
    var TAU = Math.PI * 2;
    function smooth(t) { return t * t * (3 - 2 * t); }
    function tick() {
      raf = requestAnimationFrame(tick);
      if (!state.visible) return;
      var t = clock.getElapsedTime();
      var p = state.progress;

      // 360° spin, already eased by the page's timeline (+ a gentle idle sway before it starts)
      spin.rotation.y = p * TAU + Math.sin(t * 0.6) * 0.12 * (1 - Math.min(1, p * 8));

      // pointer tilt
      state.mx += (state.tx - state.mx) * 0.05;
      state.my += (state.ty - state.my) * 0.05;
      jar.rotation.x = state.my * 0.12;
      jar.rotation.z = -state.mx * 0.08;
      jar.position.y = Math.sin(t * 1.4) * 0.06;

      // lid opens after the spin (state.lid 0..1): unscrews on the thread, then lifts and tips off
      var l = state.lid || 0;
      var twist = smooth(Math.min(1, l / 0.55));
      var lift = smooth(Math.max(0, (l - 0.35) / 0.65));
      lid.position.y = lidBaseY + twist * 0.08 + lift * 0.8;
      lid.position.x = lift * 0.22;
      lid.rotation.y = -twist * 2.4;
      lid.rotation.z = -lift * 0.3;

      // slight zoom pulse
      var sc = 1 + Math.sin(p * Math.PI) * 0.06;
      jar.scale.setScalar(sc);
      shadow.scale.setScalar(1 - lift * 0.05 + Math.sin(t * 1.4) * -0.03);

      specks.children.forEach(function (m) {
        var d = m.userData;
        var a = d.ang + t * d.speed + p * 3;
        m.position.set(Math.cos(a) * d.rad, d.y + Math.sin(t + d.bob) * 0.2, Math.sin(a) * d.rad);
        m.rotation.x = t * d.speed * 2; m.rotation.y = t * d.speed;
      });

      renderer.render(scene, camera);
      if (!state.ready) { state.ready = true; if (onReady) onReady(); }
    }
    tick();

    return function dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
      if (scene.environment) scene.environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }
}
