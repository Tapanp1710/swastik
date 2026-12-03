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

  /* ---------- contact shadow (drawn) ---------- */
  function makeCanvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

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
    // full-width canvas: 1.5x keeps edges crisp while shading ~44% fewer pixels than 2x, so frames don't drop mid-spin
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
    // the bright studio env is for glass reflections; photo-textured parts take less of it or they wash out to pastel
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0xef9300, 0.35));

    // photo textures from client/public/jar; the canvas only fades in once they've loaded
    var texturesLoaded = false;
    var loader = new THREE.TextureLoader(new THREE.LoadingManager(function () { texturesLoaded = true; }));
    function photo(name) {
      var t = loader.load("/jar/" + name + ".webp");
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    }
    var pickleMap = photo("pickle");
    pickleMap.wrapS = pickleMap.wrapT = THREE.MirroredRepeatWrapping;
    pickleMap.repeat.set(4, 1.3); // even count round the jar, so the mirrored tiles close without a seam; ~square tiles

    var jar = new THREE.Group();
    var spin = new THREE.Group();     // receives scroll rotation
    jar.add(spin);
    scene.add(jar);

    var V = function (x, y) { return new THREE.Vector2(x, y); };

    // contents (pickle)
    var contentProfile = [V(0, 0.06), V(0.86, 0.06), V(0.97, 0.14), V(1.0, 0.36), V(1.0, 1.98), V(0.94, 2.06), V(0, 2.06)];
    var contentGeo = new THREE.LatheGeometry(contentProfile, 96);
    // Lathe UVs advance per profile point, so the tall wall would get 1/6 of the texture: map by height instead
    var cPos = contentGeo.attributes.position, cUv = contentGeo.attributes.uv;
    for (var ci = 0; ci < cUv.count; ci++) cUv.setY(ci, (cPos.getY(ci) - 0.06) / 2);
    var contents = new THREE.Mesh(
      contentGeo,
      new THREE.MeshPhysicalMaterial({ map: pickleMap, envMapIntensity: 0.4, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 })
    );
    spin.add(contents);

    // oil layer on top
    var oil = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), new THREE.MeshPhysicalMaterial({ color: 0xd9480f, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }));
    oil.rotation.x = -Math.PI / 2; oil.position.y = 2.07; spin.add(oil);

    // glass
    var glassProfile = [V(0, 0), V(0.82, 0), V(0.98, 0.04), V(1.05, 0.18), V(1.08, 0.4), V(1.08, 2.02), V(1.04, 2.22), V(0.94, 2.36), V(0.88, 2.42), V(0.88, 2.62)];
    var glassGeo = new THREE.LatheGeometry(glassProfile, 128);
    var glass = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4, side: THREE.DoubleSide, depthWrite: false
    }));
    glass.renderOrder = 2;
    spin.add(glass);

    // fresnel rim for glass edges
    var rimMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0xfff4d6) } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(uColor*f*0.6, f*0.6); }"
    });
    var glassRim = new THREE.Mesh(glassGeo, rimMat);
    glassRim.scale.setScalar(1.002); glassRim.renderOrder = 3;
    spin.add(glassRim);

    // label art is 4:1, so it wraps 234° of the front to keep its proportions
    var L = Math.PI * 1.3;
    var label = new THREE.Mesh(
      new THREE.CylinderGeometry(1.095, 1.095, 1.12, 128, 1, true, -L / 2, L),
      new THREE.MeshStandardMaterial({ map: photo("label"), envMapIntensity: 0.4, roughness: 0.55, metalness: 0, side: THREE.FrontSide })
    );
    label.position.y = 1.2; label.renderOrder = 4;
    spin.add(label);

    // twine at neck
    var twine = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 12, 96), new THREE.MeshStandardMaterial({ color: 0xc08a4b, roughness: 0.9 }));
    twine.rotation.x = Math.PI / 2; twine.position.y = 2.47; spin.add(twine);

    // lid
    var lid = new THREE.Group();
    var lidMat = new THREE.MeshPhysicalMaterial({ color: 0x9f0319, envMapIntensity: 0.6, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }); // red sampled from lid.webp
    var lidBody = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.38, 96, 1, true), lidMat);
    lid.add(lidBody);
    var lidTop = new THREE.Mesh(new THREE.CircleGeometry(0.97, 96), new THREE.MeshPhysicalMaterial({ map: photo("lid"), envMapIntensity: 0.6, metalness: 0.2, roughness: 0.3, clearcoat: 1 }));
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
      var needH = (4.0 / 2) / Math.tan(fovR); // closed jar plus some lid headroom; the lifted lid may exit the top, which is the screen edge during the hold
      var needW = (2.6 / 2) / (Math.tan(fovR) * camera.aspect);
      var dist = Math.max(needH, needW) * 1.02;
      // laptops (height-limited): frame the jar plus the lifted lid, as before.
      // portrait phones (width-limited, spare height): centre the jar, leaning a little up for the lid.
      var lookY = needW > needH ? 1.5 : Math.tan(fovR) * dist - 0.32;
      camera.position.set(0, lookY + 0.7, dist);
      camera.lookAt(0, lookY, 0);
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
      if (!state.visible && state.ready) return; // render off-screen until ready, so the fade-in is done before the intro plays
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
      // lift and tilt kept low enough that the open lid stays inside the frame
      lid.position.y = lidBaseY + twist * 0.08 + lift * 0.55;
      lid.position.x = lift * 0.3;
      lid.rotation.y = -twist * 2.4;
      lid.rotation.z = -lift * 0.22;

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
      if (!state.ready && texturesLoaded) { state.ready = true; if (onReady) onReady(); }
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
