(function (global) {
  "use strict";

  var STYLE_ID = "depth-card-style-v1";
  var injected = false;

  var CSS = [
    ".dc-scene{position:relative;display:flex;align-items:center;justify-content:center;",
    "perspective:var(--dc-perspective,1000px);perspective-origin:50% 45%;",
    "touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;overflow:visible}",
    ".dc-scene.dc-dragging{cursor:grabbing}",
    ".dc-card{position:relative;width:var(--dc-width,520px);max-width:92vw;aspect-ratio:var(--dc-ratio,16/9);",
    "transform-style:preserve-3d;will-change:transform}",
    ".dc-layer{position:absolute;pointer-events:none}",
    ".dc-frame{inset:0;border-radius:var(--dc-radius,20px);background:#fff;",
    "border:1px solid rgba(255,255,255,.95);",
    "box-shadow:0 30px 60px rgba(28,38,58,.20),0 8px 20px rgba(28,38,58,.10);transform:translateZ(-60px)}",
    ".dc-bg{inset:var(--dc-border,8px);border-radius:calc(var(--dc-radius,20px) - 6px);",
    "overflow:hidden;background:var(--dc-bgcolor,#0c2430);will-change:transform}",
    ".dc-art{position:absolute;left:var(--dc-osl,-6%);top:var(--dc-ost,-4%);",
    "width:var(--dc-osw,112%);height:var(--dc-osh,108%);object-fit:cover;",
    "object-position:center;display:block}",
    ".dc-pop{inset:var(--dc-border,8px);will-change:transform;",
    "filter:drop-shadow(var(--dc-shadow,0 16px 16px rgba(8,16,34,.36)))}",
    ".dc-pop .dc-art{filter:none}"
  ].join("");

  function injectCss() {
    if (injected || document.getElementById(STYLE_ID)) { injected = true; return; }
    var s = document.createElement("style");
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
    injected = true;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function applyVars(scene, o) {
    scene.style.setProperty("--dc-width", o.width + "px");
    scene.style.setProperty("--dc-ratio", o.ratio);
    scene.style.setProperty("--dc-perspective", o.perspective + "px");
    scene.style.setProperty("--dc-border", o.border + "px");
    scene.style.setProperty("--dc-radius", o.radius + "px");
    scene.style.setProperty("--dc-osl", -o.overscanX + "%");
    scene.style.setProperty("--dc-ost", -o.overscanY + "%");
    scene.style.setProperty("--dc-osw", (100 + 2 * o.overscanX) + "%");
    scene.style.setProperty("--dc-osh", (100 + 2 * o.overscanY) + "%");
    scene.style.setProperty("--dc-bgcolor", o.bgColor);
    scene.style.setProperty("--dc-shadow", o.shadow);
  }

  function mount(container, options) {
    if (typeof container === "string") { container = document.querySelector(container); }
    if (!container) { throw new Error("DepthCard: container not found"); }
    injectCss();

    var o = Object.assign({
      background: "",
      foreground: "",
      width: 520,
      ratio: "16 / 9",
      perspective: 1000,
      bgZ: -52,
      lift: 110,
      fgScale: 1.0,
      amp: 14,
      border: 8,
      radius: 20,
      maxSlide: 32,
      autoSway: true,
      draggable: true,
      overscanX: 6,
      overscanY: 4,
      bgColor: "#0c2430",
      shadow: "0 16px 16px rgba(8,16,34,.36)"
    }, options || {});

    var P = o.perspective;
    var BG_Z = o.bgZ;
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var scene = document.createElement("div");
    scene.className = "dc-scene";
    applyVars(scene, o);

    var card = document.createElement("div");
    card.className = "dc-card";
    card.innerHTML =
      '<div class="dc-layer dc-frame"></div>' +
      '<div class="dc-layer dc-bg"><img class="dc-art" alt="" draggable="false"></div>' +
      '<div class="dc-layer dc-pop"><img class="dc-art" alt="" draggable="false"></div>';

    scene.appendChild(card);
    container.appendChild(scene);

    var bgLayer = card.querySelector(".dc-bg");
    var popLayer = card.querySelector(".dc-pop");
    var imgs = card.querySelectorAll("img");
    imgs[0].src = o.background;
    imgs[1].src = o.foreground;

    var tx = 0, ty = 0, cx = 0, cy = 0, slide = 0, slideTarget = 0;
    var dragging = false, lastInput = 0, startX = 0, startY = 0, lastX = 0, baseX = 0, baseY = 0, velX = 0;
    var raf = 0, alive = true;

    function setTarget(nx, ny) {
      tx = clamp(nx, -1.25, 1.25);
      ty = clamp(ny, -1.1, 1.1);
      lastInput = performance.now();
    }

    function onDown(e) {
      if (!o.draggable) return;
      dragging = true;
      startX = e.clientX; startY = e.clientY; lastX = e.clientX; velX = 0;
      baseX = tx; baseY = ty;
      scene.classList.add("dc-dragging");
      scene.setPointerCapture(e.pointerId);
    }

    function onMove(e) {
      if (dragging) {
        var dx = e.clientX - startX, dy = e.clientY - startY;
        velX = e.clientX - lastX; lastX = e.clientX;
        setTarget(baseX + dx / 155, baseY + dy / 190);
        slideTarget = clamp(dx * 0.22 + velX * 1.4, -o.maxSlide, o.maxSlide);
      } else {
        var r = scene.getBoundingClientRect();
        setTarget((e.clientX - (r.left + r.width / 2)) / (r.width * 0.38),
                  (e.clientY - (r.top + r.height / 2)) / (r.height * 0.38));
      }
    }

    function onUp() {
      if (!dragging) return;
      dragging = false;
      scene.classList.remove("dc-dragging");
      slideTarget = clamp(velX * 3, -o.maxSlide, o.maxSlide);
      lastInput = performance.now();
    }

    function onLeave() { if (!dragging) { tx = 0; ty = 0; } }

    scene.addEventListener("pointerdown", onDown);
    scene.addEventListener("pointermove", onMove);
    scene.addEventListener("pointerup", onUp);
    scene.addEventListener("pointercancel", onUp);
    scene.addEventListener("pointerleave", onLeave);

    function tick(t) {
      if (!alive) return;
      if (!dragging) {
        if (o.autoSway && !reduceMotion && t - lastInput > 2200) {
          var s = t * 0.001;
          tx = Math.sin(s * 0.85) * 0.62;
          ty = Math.cos(s * 0.68) * 0.42;
          slideTarget = Math.sin(s * 0.85) * 5;
        } else {
          tx *= 0.96; ty *= 0.96; slideTarget *= 0.90;
        }
      }
      cx += (tx - cx) * 0.11;
      cy += (ty - cy) * 0.11;
      slide += (slideTarget - slide) * 0.16;

      var rx = -cy * o.amp;
      var ry = cx * o.amp * 1.15;
      // 透视补偿：前景位于 Z=lift 时被放大 P/(P-lift)，背景位于 Z=BG_Z 时缩小 P/(P-BG_Z)
      // 让前景 DOM 缩放 k 后，屏幕尺寸与背景保持 fgScale 倍关系
      var k = o.fgScale * (P - o.lift) / (P - BG_Z);

      card.style.transform = "rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg)";
      bgLayer.style.transform = "translate3d(" + (-slide * 0.35).toFixed(1) + "px,0," + BG_Z + "px)";
      popLayer.style.transform = "translate3d(" + (cx * 6 + slide).toFixed(1) + "px," +
        (cy * 5).toFixed(1) + "px," + o.lift + "px) scale(" + k.toFixed(4) + ")";
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    return {
      element: scene,
      update: function (patch) {
        Object.assign(o, patch || {});
        P = o.perspective; BG_Z = o.bgZ;
        applyVars(scene, o);
        if (patch && patch.background) imgs[0].src = patch.background;
        if (patch && patch.foreground) imgs[1].src = patch.foreground;
      },
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        scene.removeEventListener("pointerdown", onDown);
        scene.removeEventListener("pointermove", onMove);
        scene.removeEventListener("pointerup", onUp);
        scene.removeEventListener("pointercancel", onUp);
        scene.removeEventListener("pointerleave", onLeave);
        scene.remove();
      }
    };
  }

  global.DepthCard = { mount: mount };
})(window);
