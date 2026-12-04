// Ангийн баннерын тайван хөдөлгөөн. SVG-ийн data-a нэртэй хэсгүүдийг хугацаагаар нь шинэчилнэ.
// Хөдөлгөөнгүй үед SVG файл өөрөө бэлэн зураг тул энд юу ч өөрчлөхгүй.
(() => {
  const part = (svg, name) => svg.querySelector(`[data-a="${name}"]`);
  const set = (element, attributes) => Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  const polar = (cx, cy, r, degrees) => [cx + r * Math.cos(degrees * Math.PI / 180), cy - r * Math.sin(degrees * Math.PI / 180)];
  const arc = (cx, cy, r, start, end) => {
    const [x1, y1] = polar(cx, cy, r, start), [x2, y2] = polar(cx, cy, r, end);
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${end - start > 180 ? 1 : 0} 0 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };
  const ease = (p) => (1 - Math.cos(Math.PI * Math.min(Math.max(p, 0), 1))) / 2;
  // 0 → 1 → 0 гэж жигд хэлбэлзэнэ.
  const swing = (t, period) => (1 - Math.cos(2 * Math.PI * t / period)) / 2;
  const signed = (n) => `${n < 0 ? "−" : n > 0 ? "+" : ""}${Math.abs(n)}`;
  const fixed = (value, digits = 2) => value.toFixed(digits).replace("-", "−").replace(/^−(0\.0+)$/, "$1");

  const SCENES = {
    default: (svg) => (t) => {
      const turn = (t * 36) % 360, angle = (t * 45) % 360;
      part(svg, "wheel").setAttribute("transform", `rotate(${-turn} 320 180)`);
      const [x, y] = polar(320, 180, 134, angle);
      set(part(svg, "radius"), { d: `M320 180L${x} ${y}` });
      set(part(svg, "end"), { cx: x, cy: y });
      set(part(svg, "arc"), { d: arc(320, 180, 66, angle - 40, angle) });
      const [rx, ry] = polar(320, 180, 82, angle - 14), [ax, ay] = polar(320, 180, 96, angle - 30);
      part(svg, "rlabel").setAttribute("transform", `translate(${rx - 399} ${ry - 202})`);
      const [bx, by] = polar(320, 180, 92, 20);
      part(svg, "alabel").setAttribute("transform", `translate(${ax - bx} ${ay - by})`);
    },
    6: (svg) => (t) => {
      const count = Math.floor(t / 1.1) % 8 + 1;
      for (let k = 0; k < 8; k += 1) part(svg, `s${k}`).style.opacity = k < count ? "1" : "0";
      part(svg, "num").textContent = count;
      part(svg, "percent").textContent = `${count * 12.5}%`;
    },
    7: (svg) => (t) => {
      const hop = 1.2, cycle = t % (hop * 6 + 1.6);
      const index = Math.min(Math.floor(cycle / hop), 6);
      const move = index < 6 ? ease((cycle - index * hop) / (hop * 0.75) - 0.25) : 0;
      const place = -3 + index + move, x = 320 + place * 64;
      part(svg, "hop").setAttribute("transform", `translate(${x - 448} ${-46 * Math.sin(Math.PI * move)})`);
      set(part(svg, "mark"), { cx: 320 + Math.round(place) * 64 });
      part(svg, "where").textContent = `x = ${signed(Math.round(place))}`;
    },
    8: (svg) => (t) => {
      const c = t % 9;
      // 0–2.6с хазайсан, x = 4 гарч ирээд 4.6с гэхэд тэнцвэржинэ, дараа нь аажим буцна.
      const level = c < 2.6 ? 0 : c < 4.6 ? ease((c - 2.6) / 2) : c < 7.6 ? 1 : 1 - ease((c - 7.6) / 1.4);
      const wobble = c < 2.6 ? Math.sin(c * 4) * 0.8 : 0;
      const tilt = ((1 - level) * 8 + wobble) * Math.PI / 180;
      const dx = 170 * (1 - Math.cos(tilt)), dy = 170 * Math.sin(tilt);
      set(part(svg, "beam"), { d: `M${150 + dx} ${110 - dy}L${490 - dx} ${110 + dy}` });
      part(svg, "left").setAttribute("transform", `translate(${dx} ${-dy})`);
      part(svg, "right").setAttribute("transform", `translate(${-dx} ${dy})`);
      part(svg, "solve").style.opacity = String(c < 2 ? 0 : c < 2.8 ? ease((c - 2) / 0.8) : c < 7.6 ? 1 : 1 - ease(c - 7.6));
    },
    9: (svg) => (t) => {
      // b-г нэг орны нарийвчлалтай авснаар дэлгэц дээрх тооцоо яг таарна.
      const b = Math.round((8 - 3 * swing(t, 10)) * 10) / 10, c = Math.hypot(6, b), tip = 296 - b * 30;
      const direction = Math.atan2(6, b);
      set(part(svg, "sun"), { cx: 296 + 80 * Math.cos(direction), cy: 114 - 80 * Math.sin(direction) });
      set(part(svg, "shade"), { d: `M${tip} 294L296 114V294Z` });
      set(part(svg, "hyp"), { d: `M${tip} 294L296 114` });
      set(part(svg, "base"), { d: `M${tip} 294L296 294` });
      set(part(svg, "b"), { x: (tip + 296) / 2 });
      set(part(svg, "c"), { x: (tip + 296) / 2 - 34 });
      part(svg, "b").textContent = `b = ${b.toFixed(1)}`;
      part(svg, "c").textContent = `c = ${c.toFixed(1)}`;
      part(svg, "calc").textContent = `36 + ${Number((b * b).toFixed(2))} = ${Number((c * c).toFixed(2))}`;
    },
    10: (svg) => {
      const ridge = part(svg, "ridge"), length = ridge.getTotalLength();
      return (t) => {
        const point = ridge.getPointAtLength(length * swing(t, 16));
        set(part(svg, "point"), { cx: point.x, cy: point.y });
        set(part(svg, "drop"), { d: `M${point.x} ${point.y}L${point.x} 276` });
      };
    },
    11: (svg) => (t) => {
      // Бүхэл градусаар: харагдаж буй α, sin α, cos α хоорондоо яг таарна.
      const degrees = Math.floor((40 + t * 40) % 360), r = degrees * Math.PI / 180;
      const [x, y] = polar(210, 180, 134, degrees);
      set(part(svg, "tri"), { d: `M210 180L${x} 180L${x} ${y}Z` });
      set(part(svg, "ray"), { d: `M210 180L${x} ${y}` });
      set(part(svg, "cos"), { d: `M210 180L${x} 180` });
      set(part(svg, "sin"), { d: `M${x} 180L${x} ${y}` });
      set(part(svg, "point"), { cx: x, cy: y });
      set(part(svg, "arc"), { d: arc(210, 180, 36, 0, Math.max(degrees, 0.1)) });
      const [ax, ay] = polar(210, 180, 56, degrees / 2);
      set(part(svg, "alpha"), { x: ax, y: ay + 8 });
      part(svg, "deg").textContent = `α = ${degrees}°`;
      part(svg, "sinv").textContent = `sin α = ${fixed(Math.sin(r))}`;
      part(svg, "cosv").textContent = `cos α = ${fixed(Math.cos(r))}`;
    },
    12: (svg) => {
      // Муруйн цэгүүдээс талбайг хуримтлуулан тооцно (1 нэгж = 50px, тэнхлэг y = 250).
      const top = part(svg, "top"), length = top.getTotalLength();
      const points = Array.from({ length: 241 }, (_, i) => top.getPointAtLength(length * i / 240));
      const areas = [0];
      for (let i = 1; i < points.length; i += 1) areas.push(areas[i - 1] + (points[i].x - points[i - 1].x) * (500 - points[i].y - points[i - 1].y) / 5000);
      return (t) => {
        const c = t % 10, x = 168 + 212 * ease(c / 7);
        let i = points.findIndex((point) => point.x >= x);
        if (i < 0) i = points.length - 1;
        set(part(svg, "clip"), { width: Math.max(x - 168, 0) });
        part(svg, "value").textContent = `S = ${areas[i].toFixed(1)}`;
      };
    }
  };

  // Баннер харагдаж, зогсоогоогүй, хөдөлгөөн багасгах тохиргоогүй үед л хөдөлнө.
  window.bannerMotion = (banner, button) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = null, time = 0, last = null, handle = 0, visible = true, paused = false;
    const running = () => frame && visible && !paused && !reduced.matches && !document.hidden;
    const tick = (now) => {
      handle = 0;
      if (!running()) return;
      if (last !== null) time += Math.min(now - last, 100) / 1000;
      last = now;
      frame(time);
      handle = requestAnimationFrame(tick);
    };
    const update = () => {
      button.hidden = reduced.matches || !frame;
      button.textContent = paused ? "▶ Үргэлжлүүлэх" : "❚❚ Зогсоох";
      button.setAttribute("aria-pressed", String(paused));
      banner.dataset.motion = running() ? "on" : "off";
      if (running() && !handle) { last = null; handle = requestAnimationFrame(tick); }
    };
    button.addEventListener("click", () => { paused = !paused; update(); });
    reduced.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; update(); }, { threshold: 0.15 }).observe(banner);
    }
    return {
      show(key, svg) {
        time = 0;
        last = null;
        frame = null;
        if (svg && SCENES[key] && !reduced.matches) {
          frame = SCENES[key](svg);
          frame(0);
        } else if (svg && SCENES[key]) {
          // Хөдөлгөөн дараа нь асаахад бэлэн байлгана; зургийг өөрчлөхгүй.
          let scene = null;
          frame = (t) => (scene ||= SCENES[key](svg))(t);
        }
        update();
      }
    };
  };
})();
