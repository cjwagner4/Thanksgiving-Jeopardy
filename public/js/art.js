// Original fall illustrations, drawn as inline SVG so they stay crisp and cost no extra requests.
// injectArt() adds one hidden sprite to the page; icon(name) places a copy anywhere.

const SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
  <defs>
    <linearGradient id="g-pumpkin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f29a45"/><stop offset="1" stop-color="#d0631d"/></linearGradient>
    <linearGradient id="g-pumpkin-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4802f"/><stop offset="1" stop-color="#b8501a"/></linearGradient>
    <linearGradient id="g-crust" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3cf8e"/><stop offset="1" stop-color="#d9a35c"/></linearGradient>
    <linearGradient id="g-horn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9a35c"/><stop offset="1" stop-color="#8a5a33"/></linearGradient>
  </defs>

  <symbol id="i-maple" viewBox="0 0 64 64">
    <path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"
      d="M32 4 36.5 15 42.5 11 41 23.5 51 18.5 48 27 58.5 29 50.5 35 54.5 41.5 42 41 40 47 34 41.5 34 58 30 58 30 41.5 24 47 22 41 9.5 41.5 13.5 35 5.5 29 16 27 13 18.5 23 23.5 21.5 11 27.5 15Z"/>
    <path d="M32 54V22M32 36l-9-7M32 36l9-7M32 44l-7 1M32 44l7 1" stroke="#000" stroke-opacity=".22" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  </symbol>

  <symbol id="i-oak" viewBox="0 0 64 64">
    <path fill="currentColor"
      d="M32 4c5 3 3 7 8 9s2 6 7 8 0 6 4 9-3 5 1 9-7 3-9 8-4 4-6 8l-1 5h-6l-1-5c-2-4-4-3-6-8s-13-4-9-8-3-5 1-9-3-6 4-9 2-6 7-8 3-6 6-9z"/>
    <path d="M32 9v49M32 22l-7-3M32 22l7-3M32 32l-9-3M32 32l9-3M32 42l-8-2M32 42l8-2" stroke="#000" stroke-opacity=".22" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </symbol>

  <symbol id="i-pumpkin" viewBox="0 0 64 64">
    <path d="M30 17c0-6 3-9 7-9l1 3c-3 1-4 3-4 7z" fill="#6b4a2b"/>
    <path d="M36 14c6-6 14-5 17-1-6 3-11 4-17 1z" fill="#6f8a4a"/>
    <path d="M37 13c3 4 8 4 10 1" stroke="#6f8a4a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="19" cy="39" rx="13" ry="20" fill="url(#g-pumpkin-side)"/>
    <ellipse cx="45" cy="39" rx="13" ry="20" fill="url(#g-pumpkin-side)"/>
    <ellipse cx="32" cy="39" rx="14" ry="21.5" fill="url(#g-pumpkin)"/>
    <path d="M26 24c-3 4-4 10-3 16" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M32 18v42M19 20c-4 6-4 32 0 38M45 20c4 6 4 32 0 38" stroke="#a9471a" stroke-opacity=".45" stroke-width="1.4" fill="none"/>
  </symbol>

  <symbol id="i-pie" viewBox="0 0 64 64">
    <path d="M30 18c-2-3 1-5-1-8M36 18c-2-3 1-5-1-8" stroke="#c9a27a" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".8"/>
    <path d="M5 33h54l-6 15c-6 4-36 4-42 0z" fill="#9c6a45"/>
    <path d="M7 37h50" stroke="#7d5235" stroke-width="1.5"/>
    <ellipse cx="32" cy="32" rx="27" ry="9.5" fill="#d9772a"/>
    <ellipse cx="32" cy="32" rx="27" ry="9.5" fill="none" stroke="url(#g-crust)" stroke-width="5"/>
    <ellipse cx="32" cy="32" rx="27" ry="9.5" fill="none" stroke="#c48a47" stroke-width="5" stroke-dasharray="2 5" stroke-linecap="round"/>
    <path d="M24 30c1-6 6-9 8-12 2 3 7 6 8 12-5 3-11 3-16 0z" fill="#fffaf1"/>
    <path d="M28 26c2 2 6 2 8 0" stroke="#e9dccb" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </symbol>

  <symbol id="i-acorn" viewBox="0 0 64 64">
    <path d="M33 12c1-4 4-6 7-6" stroke="#6b4a2b" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M18 34c0 13 7 22 14 24 7-2 14-11 14-24z" fill="#c7843f"/>
    <path d="M24 38c0 8 3 13 6 15" stroke="#fff" stroke-opacity=".3" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M13 32c0-11 9-18 19-18s19 7 19 18c-6 3-32 3-38 0z" fill="#7a5130"/>
    <path d="M18 24h28M15 29h34M24 18l-3 13M32 15v16M40 18l3 13" stroke="#5c3b21" stroke-width="1.3" fill="none"/>
  </symbol>

  <symbol id="i-wheat" viewBox="0 0 64 64">
    <path d="M32 60V14" stroke="#c99a45" stroke-width="2.4" stroke-linecap="round"/>
    <g fill="#e2b25a">
      <ellipse cx="32" cy="10" rx="3.2" ry="6"/>
      <ellipse cx="26.5" cy="19" rx="3" ry="6" transform="rotate(-30 26.5 19)"/><ellipse cx="37.5" cy="19" rx="3" ry="6" transform="rotate(30 37.5 19)"/>
      <ellipse cx="26.5" cy="28" rx="3" ry="6" transform="rotate(-30 26.5 28)"/><ellipse cx="37.5" cy="28" rx="3" ry="6" transform="rotate(30 37.5 28)"/>
      <ellipse cx="26.5" cy="37" rx="3" ry="6" transform="rotate(-30 26.5 37)"/><ellipse cx="37.5" cy="37" rx="3" ry="6" transform="rotate(30 37.5 37)"/>
    </g>
    <path d="M32 46c-6-1-10-5-12-9M32 50c5-1 9-5 11-9" stroke="#8aa05a" stroke-width="2" fill="none" stroke-linecap="round"/>
  </symbol>

  <symbol id="i-turkey" viewBox="0 0 120 120">
    <g transform="translate(60 74)">
      <g fill="#9b2d30"><ellipse rx="12" ry="40" cy="-34" transform="rotate(-72)"/><ellipse rx="12" ry="40" cy="-34" transform="rotate(-24)"/><ellipse rx="12" ry="40" cy="-34" transform="rotate(24)"/><ellipse rx="12" ry="40" cy="-34" transform="rotate(72)"/></g>
      <g fill="#e07b2a"><ellipse rx="12" ry="40" cy="-34" transform="rotate(-48)"/><ellipse rx="12" ry="40" cy="-34" transform="rotate(48)"/></g>
      <ellipse rx="12" ry="42" cy="-36" fill="#e9b44c"/>
      <g fill="#f2c96b"><ellipse rx="8" ry="26" cy="-24" transform="rotate(-50)"/><ellipse rx="8" ry="26" cy="-24" transform="rotate(50)"/></g>
      <g fill="#d4691f"><ellipse rx="8" ry="26" cy="-24" transform="rotate(-25)"/><ellipse rx="8" ry="26" cy="-24" transform="rotate(25)"/></g>
      <ellipse rx="8" ry="27" cy="-25" fill="#9b2d30"/>
    </g>
    <path d="M50 102l-3 10M47 112h-5M47 112h4M70 102l3 10M73 112h5M73 112h-4" stroke="#e08a2e" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="60" cy="82" rx="23" ry="24" fill="#7a4a2b"/>
    <ellipse cx="60" cy="90" rx="13" ry="14" fill="#a46a3f"/>
    <circle cx="60" cy="54" r="14" fill="#8a5632"/>
    <circle cx="54.5" cy="51" r="3" fill="#2b1a12"/><circle cx="65.5" cy="51" r="3" fill="#2b1a12"/>
    <circle cx="55.4" cy="50" r="1" fill="#fff"/><circle cx="66.4" cy="50" r="1" fill="#fff"/>
    <circle cx="50" cy="58" r="2.6" fill="#e07b6a" opacity=".55"/><circle cx="70" cy="58" r="2.6" fill="#e07b6a" opacity=".55"/>
    <path d="M55.5 56h9L60 63z" fill="#f0b23e"/>
    <path d="M61.5 59c4 4 4 10 0 13-3-3-3-8-1-12z" fill="#c73535"/>
  </symbol>

  <symbol id="i-cornucopia" viewBox="0 0 200 140">
    <path d="M70 52c30-18 78-24 104-12 12 6 18 0 16-8 10 10 4 26-14 28-30 4-58 16-82 46z" fill="url(#g-horn)"/>
    <path d="M96 46l-6 52M116 41l-6 44M136 38l-4 32M156 38l-2 22M174 41v12" stroke="#7a4d2a" stroke-opacity=".5" stroke-width="2" fill="none"/>
    <path d="M84 50c22-8 52-12 80-8M78 62c26-10 56-14 86-10M80 76c22-10 46-14 70-14" stroke="#f3d29a" stroke-opacity=".45" stroke-width="2" fill="none"/>
    <ellipse cx="78" cy="76" rx="14" ry="27" transform="rotate(12 78 76)" fill="#6e4524"/>
    <ellipse cx="80" cy="76" rx="9" ry="21" transform="rotate(12 80 76)" fill="#3a2416"/>
    <g transform="translate(58 46)"><path d="M0 0c-12-6-26-2-30 10 12 4 24 2 30-10z" fill="#6f8a4a"/></g>
    <g fill="#7b3f73"><circle cx="64" cy="58" r="7"/><circle cx="74" cy="62" r="7"/><circle cx="68" cy="70" r="7"/><circle cx="58" cy="68" r="7"/><circle cx="64" cy="79" r="6.5"/></g>
    <g fill="#a864a0" opacity=".6"><circle cx="62" cy="56" r="2.2"/><circle cx="72" cy="60" r="2.2"/><circle cx="56" cy="66" r="2.2"/></g>
    <circle cx="40" cy="86" r="15" fill="#b83a34"/>
    <path d="M34 78c-2 3-3 7-2 11" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M40 72c0-4 2-7 5-8" stroke="#6b4a2b" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M44 70c6-6 12-4 14-1-5 3-9 3-14 1z" fill="#6f8a4a"/>
    <g transform="translate(46 80) scale(1.05)"><use href="#i-pumpkin" width="56" height="56"/></g>
    <g transform="translate(8 92) rotate(-20)"><use href="#i-wheat" width="40" height="40" /></g>
    <g transform="translate(0 70) rotate(-35)"><use href="#i-wheat" width="40" height="40" /></g>
    <use href="#i-maple" x="104" y="96" width="30" height="30" color="#c4572a"/>
    <use href="#i-oak" x="22" y="112" width="26" height="26" color="#d69a2d"/>
  </symbol>
</svg>`;

let injected = false;
export function injectArt() {
  if (injected || document.getElementById("art-sprite")) return;
  const holder = document.createElement("div");
  holder.id = "art-sprite";
  holder.innerHTML = SPRITE;
  document.body.prepend(holder);
  injected = true;
}

export function icon(name, { cls = "", color, label } = {}) {
  const a11y = label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`;
  const style = color ? ` style="color:${color}"` : "";
  return `<svg class="art art-${name} ${cls}" ${a11y}${style}><use href="#i-${name}"/></svg>`;
}

// One illustration per category, by what the label is about, so custom categories still get one.
const CAT_ICONS = [
  [/grate|thank|bless/i, "wheat"],
  [/proud|win|brag/i, "maple"],
  [/forward|future|next|hope|plan/i, "acorn"],
  [/dish|food|eat|recipe|side|dessert|pie/i, "pie"],
  [/memor|remember|story|year/i, "oak"],
  [/tradition|ritual|always/i, "turkey"],
  [/hot ?take|opinion|controvers|spicy/i, "pumpkin"],
];
const FALLBACK = ["maple", "pumpkin", "acorn", "wheat", "oak", "pie", "turkey"];
export function catIcon(label, i = 0) {
  return (CAT_ICONS.find(([re]) => re.test(label)) || [null, FALLBACK[i % FALLBACK.length]])[1];
}

const LEAF_COLORS = ["#c4572a", "#e07b2a", "#e9b44c", "#9b2d30", "#b8862f", "#d4691f"];
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Gentle leaves drifting down behind the page. */
export function fallingLeaves(count = 10, { duration = 0, layer } = {}) {
  if (reduceMotion()) return () => {};
  const box = document.createElement("div");
  box.className = "leaf-fall" + (layer ? ` ${layer}` : "");
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i++) {
    const kind = i % 3 === 0 ? "oak" : "maple";
    const el = document.createElement("span");
    el.className = "leaf-drop";
    const size = 16 + Math.random() * 22;
    el.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;color:${LEAF_COLORS[i % LEAF_COLORS.length]};` +
      `animation-duration:${9 + Math.random() * 9}s,${3 + Math.random() * 3}s;animation-delay:${-Math.random() * 14}s,0s;`;
    el.innerHTML = icon(kind);
    box.appendChild(el);
  }
  document.body.appendChild(box);
  const stop = () => box.remove();
  if (duration) setTimeout(stop, duration);
  return stop;
}

/** A burst of leaves from the middle of the screen, for a correct answer or a win. */
export function leafBurst(count = 28, origin) {
  if (reduceMotion()) return;
  const box = document.createElement("div");
  box.className = "leaf-burst";
  box.setAttribute("aria-hidden", "true");
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2.4;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 120 + Math.random() * 220;
    const size = 14 + Math.random() * 18;
    el.className = "leaf-pop";
    el.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;color:${LEAF_COLORS[i % LEAF_COLORS.length]};` +
      `--dx:${Math.cos(angle) * dist}px;--dy:${Math.sin(angle) * dist * 0.8 + 140}px;--rot:${(Math.random() - 0.5) * 720}deg;` +
      `animation-delay:${Math.random() * 0.08}s`;
    el.innerHTML = icon(i % 4 === 0 ? "oak" : "maple");
    box.appendChild(el);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2200);
}
