// swarmRebuild.ts
// Original 1:1 Real-DOM Full-Page Swarm Live Rebuild Engine for TomatoX (xujiuran.top)
// Supports full-document scanning, scroll-chasing reconstruction, and TOUR auto-scroll.
// Dynamically imported on demand — zero initial bundle cost on normal page loads.

type TaskKind = 'shell' | 'rect' | 'media' | 'line' | 'text';
type ToolMode = 'pointer' | 'crosshair' | 'pen' | 'ibeam';

interface SavedStyle {
  visibility: string;
  clipPath: string;
  opacity: string;
  transition: string;
}

interface BlueprintTask {
  id: number;
  el: HTMLElement;
  kind: TaskKind;
  parentId: number | null;
  isFixed: boolean;
  docX: number;
  docY: number;
  w: number;
  h: number;
  isLargeHeading: boolean;
  charCount: number;
  claimed: boolean;
  done: boolean;
}

interface AgentCursor {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  el: HTMLDivElement;
  iconEl: HTMLDivElement;
  badgeEl: HTMLDivElement;
  mode: ToolMode;
  task: BlueprintTask | null;
  phase: 'intro' | 'idle' | 'move' | 'work' | 'flock';
  startX: number;
  startY: number;
  elapsed: number;
  duration: number;
  wireEl: HTMLDivElement | null;
  caretEl: HTMLDivElement | null;
  lastTickStep: number;
}

class SwarmAudio {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastTick = 0;
  private readonly scale = [329.63, 369.99, 415.3, 493.88, 554.37, 659.25, 830.61]; // E major pentatonic

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private panForX(ctx: AudioContext, x: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      const norm = (x / Math.max(1, window.innerWidth)) * 2 - 1;
      panner.pan.value = Math.max(-0.75, Math.min(0.75, norm * 0.7));
      panner.connect(ctx.destination);
      return panner;
    }
    return ctx.destination;
  }

  public keyClick(x: number, pitchBoost = 0) {
    const nowMs = performance.now();
    if (nowMs - this.lastTick < 24) return;
    this.lastTick = nowMs;

    const ctx = this.ensure();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.panForX(ctx, x);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 260 + pitchBoost * 180 + Math.random() * 90;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.024);

    gain.gain.setValueAtTime(0.03, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.026);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.028);
  }

  public chime(x: number, sizeRatio: number) {
    const ctx = this.ensure();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.panForX(ctx, x);
    const idx = Math.min(
      this.scale.length - 1,
      Math.max(0, Math.floor((1 - Math.min(1, sizeRatio)) * this.scale.length))
    );
    const freq = this.scale[idx];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.036, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public completeChord() {
    const ctx = this.ensure();
    if (!ctx) return;

    const t = ctx.currentTime;
    [329.63, 415.3, 493.88, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.045);

      gain.gain.setValueAtTime(0.001, t + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.034, t + i * 0.045 + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.045 + 0.68);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.7);
    });
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

interface ThemePalette {
  bg: string;
  bgSecondary: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  magenta: string;
  amber: string;
  crimson: string;
}

function readThemePalette(): ThemePalette {
  const cs = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: pick('--bg-primary', '#040907'),
    bgSecondary: pick('--bg-secondary', '#0a1410'),
    border: pick('--border-primary', '#1e342b'),
    text: pick('--text-primary', '#f2f7f4'),
    textMuted: pick('--text-tertiary', '#6e8d80'),
    accent: pick('--algo-green', '#39ff14'),
    onAccent: pick('--algo-on-green', '#020302'),
    magenta: pick('--algo-magenta', '#ff3cf7'),
    amber: pick('--algo-amber', '#ffb800'),
    crimson: pick('--algo-crimson', '#ff2e54'),
  };
}

function isTransparent(color: string): boolean {
  if (!color || color === 'transparent') return true;
  const m = color.match(/rgba?\([^)]*,\s*([0-9.]+)\)/);
  return m ? parseFloat(m[1]) < 0.03 : false;
}

function hasVisibleBox(cs: CSSStyleDeclaration): boolean {
  const hasBg = !isTransparent(cs.backgroundColor) || (cs.backgroundImage !== 'none' && cs.backgroundImage !== '');
  const hasBorder =
    (parseFloat(cs.borderTopWidth) > 0 && !isTransparent(cs.borderTopColor)) ||
    (parseFloat(cs.borderBottomWidth) > 0 && !isTransparent(cs.borderBottomColor)) ||
    (parseFloat(cs.borderLeftWidth) > 0 && !isTransparent(cs.borderLeftColor));
  return hasBg || hasBorder;
}

function scanFullPageBlueprint(): BlueprintTask[] {
  const vw = window.innerWidth;
  const sx = window.scrollX;
  const sy = window.scrollY;
  const tasks: BlueprintTask[] = [];
  const elToTaskId = new Map<HTMLElement, number>();
  let nextId = 1;
  const MAX_TASKS = 420;

  const isRenderable = (el: HTMLElement): DOMRect | null => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 1) return null;
    if (rect.right < 0 || rect.left > vw) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) {
      return null;
    }
    return rect;
  };

  const addTask = (
    el: HTMLElement,
    kind: TaskKind,
    rect: DOMRect,
    parentId: number | null,
    isFixed = false
  ) => {
    if (elToTaskId.has(el)) return elToTaskId.get(el)!;
    const cs = getComputedStyle(el);
    const fontSize = parseFloat(cs.fontSize) || 14;
    const textLen = (el.innerText || '').trim().length;
    const id = nextId++;
    elToTaskId.set(el, id);
    tasks.push({
      id,
      el,
      kind,
      parentId,
      isFixed,
      docX: Math.round(isFixed ? rect.left : rect.left + sx),
      docY: Math.round(isFixed ? rect.top : rect.top + sy),
      w: Math.round(rect.width),
      h: Math.max(2, Math.round(rect.height)),
      isLargeHeading: fontSize >= 24,
      charCount: Math.max(4, Math.min(72, textLen || 12)),
      claimed: false,
      done: false,
    });
    return id;
  };

  const findNearestParentTask = (el: HTMLElement): number | null => {
    let cur = el.parentElement;
    while (cur && cur !== document.body) {
      const pid = elToTaskId.get(cur);
      if (pid !== undefined) return pid;
      cur = cur.parentElement;
    }
    return null;
  };

  // 1. Sticky Header & its controls
  const header = document.querySelector('header') as HTMLElement | null;
  if (header) {
    const hRect = isRenderable(header);
    if (hRect) {
      const headerId = addTask(header, 'shell', hRect, null, true);
      const headerItems = header.querySelectorAll<HTMLElement>(
        '[data-brand-home], nav li a, #quick-search-btn, header a[aria-label="GitHub"], .lang-toggle-btn, .festive-toggle-btn, .theme-toggle-btn, #mobile-search-btn, #mobile-menu-btn'
      );
      headerItems.forEach((item) => {
        const r = isRenderable(item);
        if (!r) return;
        const kind: TaskKind = item.hasAttribute('data-brand-home') ? 'media' : 'rect';
        addTask(item, kind, r, headerId, true);
      });
    }
  }

  // 2. Full Main Document (entire page height, not just first screen!)
  const main = document.querySelector('main') as HTMLElement | null;
  if (main) {
    // Structural containers & cards across all sections
    const containers = main.querySelectorAll<HTMLElement>(
      'section > div, section > div > div, section > div > div > div, article, pre, blockquote, aside > div, table'
    );
    containers.forEach((el) => {
      if (tasks.length >= MAX_TASKS - 140) return;
      if (el.closest('#tomatox-swarm-host')) return;
      if (el.classList.contains('algo-code-line')) return;
      const r = isRenderable(el);
      if (!r) return;
      const cs = getComputedStyle(el);
      if (!hasVisibleBox(cs)) return;
      if (r.width < 44 || r.height < 20) return;
      // Skip giant full-section wrappers so child cards build individually
      if (r.height > 920 && r.width > vw * 0.85) return;
      addTask(el, 'shell', r, findNearestParentTask(el), false);
    });

    // Atomic visual elements across the whole page
    const leaves = main.querySelectorAll<HTMLElement>(
      'h1, h1 > span, h2, h3, p, hr, img, .algo-code-line, a, button, li'
    );
    leaves.forEach((el) => {
      if (tasks.length >= MAX_TASKS - 20) return;
      if (el.closest('#tomatox-swarm-host')) return;
      if (elToTaskId.has(el)) return;
      if (el.tagName.toLowerCase() === 'h1' && el.querySelectorAll(':scope > span').length >= 2) {
        return;
      }
      if (el.closest('.algo-code-line') && !el.classList.contains('algo-code-line')) return;

      const r = isRenderable(el);
      if (!r) return;
      const cs = getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      const parentId = findNearestParentTask(el);

      if (tag === 'hr') {
        addTask(el, 'line', r, parentId, false);
      } else if (tag === 'img') {
        addTask(el, 'media', r, parentId, false);
      } else if (tag === 'a' || tag === 'button') {
        if (hasVisibleBox(cs)) {
          addTask(el, 'rect', r, parentId, false);
        } else if ((el.innerText || '').trim().length > 0 && r.height < 64 && !el.closest('li')) {
          addTask(el, 'text', r, parentId, false);
        }
      } else if (el.classList.contains('algo-code-line')) {
        addTask(el, 'text', r, parentId, false);
      } else if (tag === 'li') {
        // Capture news/list rows cleanly as single text/row tasks instead of exploding into 10 sub-spans
        if (r.height <= 96 && (el.innerText || '').trim().length > 0) {
          addTask(el, 'text', r, parentId, false);
        }
      } else if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'span') {
        if (el.closest('li')) return;
        if ((el.innerText || '').trim().length > 0) {
          addTask(el, 'text', r, parentId, false);
        }
      }
    });

    // Catch loose top-level hero rows (e.g. greeting wordmark row)
    const looseItems = main.querySelectorAll<HTMLElement>('.algo-stage .space-y-5 > div');
    looseItems.forEach((el) => {
      if (elToTaskId.has(el) || tasks.length >= MAX_TASKS - 10) return;
      const r = isRenderable(el);
      if (!r) return;
      const hasTaskedChild = Array.from(elToTaskId.keys()).some((k) => el.contains(k));
      if (!hasTaskedChild) {
        addTask(el, hasVisibleBox(getComputedStyle(el)) ? 'rect' : 'media', r, findNearestParentTask(el), false);
      }
    });
  }

  // 3. Footer at the bottom of the page
  const footer = document.querySelector('footer') as HTMLElement | null;
  if (footer) {
    const fRect = isRenderable(footer);
    if (fRect) {
      addTask(footer, 'shell', fRect, null, false);
    }
  }

  // Sort top-to-bottom in vertical bands, shells before leaves
  const kindOrder: Record<TaskKind, number> = { shell: 0, line: 1, rect: 2, media: 3, text: 4 };
  tasks.sort((a, b) => {
    const bandA = Math.floor(a.docY / 100);
    const bandB = Math.floor(b.docY / 100);
    if (bandA !== bandB) return bandA - bandB;
    if (kindOrder[a.kind] !== kindOrder[b.kind]) return kindOrder[a.kind] - kindOrder[b.kind];
    return a.docX - b.docX;
  });

  return tasks;
}

function cursorSvg(mode: ToolMode, color: string): string {
  if (mode === 'crosshair') {
    return `<svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <line x1="9" y1="1" x2="9" y2="17" stroke="${color}" stroke-width="1.6"/>
      <line x1="1" y1="9" x2="17" y2="9" stroke="${color}" stroke-width="1.6"/>
      <circle cx="9" cy="9" r="2.2" fill="#000" stroke="${color}" stroke-width="1.2"/>
    </svg>`;
  }
  if (mode === 'pen') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 2L19 14L12 22L5 14L12 2Z" fill="${color}" stroke="#000" stroke-width="1.4"/>
      <circle cx="12" cy="12" r="2" fill="#000"/>
    </svg>`;
  }
  if (mode === 'ibeam') {
    return `<svg width="16" height="18" viewBox="0 0 16 18" fill="none">
      <path d="M4 2H12M4 16H12M8 2V16" stroke="${color}" stroke-width="1.8" stroke-linecap="square"/>
    </svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 20 20" fill="none">
    <path d="M3 2L17 9.5L10.5 11.2L8.2 17.5L3 2Z" fill="${color}" stroke="#000" stroke-width="1.3" stroke-linejoin="miter"/>
  </svg>`;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

class SwarmRebuildSession {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private wireLayerEl: HTMLDivElement;
  private guidesEl: HTMLDivElement;
  private cursorsEl: HTMLDivElement;
  private progressEl: HTMLSpanElement;
  private statusEl: HTMLSpanElement;
  private tourBtn: HTMLButtonElement;
  private soundBtn: HTMLButtonElement;
  private palette: ThemePalette;
  private audio = new SwarmAudio();
  private tasks: BlueprintTask[] = [];
  private taskById = new Map<number, BlueprintTask>();
  private savedStyles = new Map<HTMLElement, SavedStyle>();
  private agents: AgentCursor[] = [];
  private speed = 1;
  private tourActive = false;
  private rafId: number | null = null;
  private lastTs = 0;
  private mouseX = window.innerWidth * 0.5;
  private mouseY = window.innerHeight * 0.5;
  private completedCount = 0;
  private finished = false;
  private destroyed = false;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundWheel: () => void;
  private boundBeforePrep: () => void;

  constructor() {
    this.palette = readThemePalette();
    this.tasks = scanFullPageBlueprint();
    this.tasks.forEach((t) => this.taskById.set(t.id, t));

    // Hide all targets across the entire page (scrolling stays 100% unlocked!)
    this.hideAllTargets();

    this.host = document.createElement('div');
    this.host.id = 'tomatox-swarm-host';
    this.host.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;';
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      .swarm-overlay {
        position: fixed;
        inset: 0;
        font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        color: ${this.palette.text};
        pointer-events: none;
        opacity: 0;
        transition: opacity 240ms cubic-bezier(0.16, 1, 0.3, 1);
      }
      .swarm-overlay.visible { opacity: 1; }
      .ruler-top {
        position: fixed;
        top: 0; left: 20px; right: 0; height: 20px;
        background: color-mix(in oklab, ${this.palette.bgSecondary} 92%, transparent);
        border-bottom: 1px solid ${this.palette.border};
        z-index: 40;
        overflow: hidden;
        user-select: none;
      }
      .ruler-left {
        position: fixed;
        top: 20px; left: 0; bottom: 0; width: 20px;
        background: color-mix(in oklab, ${this.palette.bgSecondary} 92%, transparent);
        border-right: 1px solid ${this.palette.border};
        z-index: 40;
        overflow: hidden;
        user-select: none;
      }
      .ruler-corner {
        position: fixed;
        top: 0; left: 0; width: 20px; height: 20px;
        background: ${this.palette.bgSecondary};
        border-right: 1px solid ${this.palette.border};
        border-bottom: 1px solid ${this.palette.border};
        z-index: 45;
        display: flex; align-items: center; justify-content: center;
        font-size: 9px; color: ${this.palette.accent};
      }
      .tick-h {
        position: absolute; bottom: 0; width: 1px;
        background: ${this.palette.border};
      }
      .tick-h.major { height: 10px; background: ${this.palette.textMuted}; }
      .tick-h.minor { height: 5px; }
      .tick-label-h {
        position: absolute; top: 2px; font-size: 8px;
        color: ${this.palette.textMuted}; padding-left: 3px;
      }
      .tick-v {
        position: absolute; right: 0; height: 1px;
        background: ${this.palette.border};
      }
      .tick-v.major { width: 10px; background: ${this.palette.textMuted}; }
      .tick-v.minor { width: 5px; }
      .wires { position: fixed; inset: 0; z-index: 20; }
      .figma-box {
        position: fixed;
        border: 1.5px solid #38bdf8;
        background: rgba(56, 189, 248, 0.06);
      }
      .figma-box .h-dot {
        position: absolute;
        width: 5px; height: 5px;
        background: #ffffff;
        border: 1.2px solid #38bdf8;
      }
      .figma-box .h-tl { top: -3px; left: -3px; }
      .figma-box .h-tr { top: -3px; right: -3px; }
      .figma-box .h-bl { bottom: -3px; left: -3px; }
      .figma-box .h-br { bottom: -3px; right: -3px; }
      .figma-line {
        position: fixed;
        height: 1.5px;
        background: #38bdf8;
      }
      .figma-caret {
        position: fixed;
        width: 2px;
        background: ${this.palette.accent};
        box-shadow: 0 0 8px ${this.palette.accent};
      }
      .guides { position: fixed; inset: 0; z-index: 25; }
      .guide-line {
        position: fixed;
        background: ${this.palette.crimson};
        opacity: 0.78;
        transition: opacity 420ms ease;
      }
      .cursors { position: fixed; inset: 0; z-index: 35; }
      .agent {
        position: fixed;
        top: 0; left: 0;
        will-change: transform;
      }
      .agent-tag {
        position: absolute;
        top: 16px; left: 14px;
        padding: 1px 5px;
        font-size: 10px;
        font-weight: 700;
        line-height: 1.3;
        border-radius: 2px;
        color: #020302;
        white-space: nowrap;
        letter-spacing: 0.02em;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
      }
      .agent-badge {
        position: absolute;
        top: -21px; left: 12px;
        padding: 1px 5px;
        font-size: 9px;
        font-weight: 700;
        border-radius: 2px;
        background: #0ea5e9;
        color: #ffffff;
        white-space: nowrap;
        display: none;
      }
      .hud {
        position: fixed;
        bottom: 18px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 60;
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 6px 10px;
        background: color-mix(in oklab, ${this.palette.bgSecondary} 94%, transparent);
        border: 1px solid ${this.palette.border};
        border-radius: 2px;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
        backdrop-filter: blur(10px);
        font-size: 11px;
        color: ${this.palette.text};
        max-width: calc(100vw - 24px);
        flex-wrap: wrap;
        justify-content: center;
      }
      .hud-dot {
        width: 7px; height: 7px;
        background: ${this.palette.accent};
        display: inline-block;
      }
      .hud-sep {
        width: 1px; height: 14px; background: ${this.palette.border};
      }
      .hud-btn {
        appearance: none;
        border: 1px solid ${this.palette.border};
        background: transparent;
        color: ${this.palette.text};
        font-family: inherit;
        font-size: 11px;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 2px;
        cursor: pointer;
        transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
      }
      .hud-btn:hover {
        border-color: ${this.palette.accent};
        color: ${this.palette.accent};
      }
      .hud-btn.active {
        border-color: ${this.palette.accent};
        background: color-mix(in oklab, ${this.palette.accent} 16%, transparent);
        color: ${this.palette.accent};
      }
      .hud-btn.primary {
        border-color: ${this.palette.accent};
        background: ${this.palette.accent};
        color: ${this.palette.onAccent};
      }
      .hud-btn.primary:hover { opacity: 0.9; }
      .hud-muted { color: ${this.palette.textMuted}; }
    `;

    const overlay = document.createElement('div');
    overlay.className = 'swarm-overlay';

    const rulerCorner = document.createElement('div');
    rulerCorner.className = 'ruler-corner';
    rulerCorner.textContent = 'px';

    const rulerTop = document.createElement('div');
    rulerTop.className = 'ruler-top';
    this.buildRulers(rulerTop, 'h');

    const rulerLeft = document.createElement('div');
    rulerLeft.className = 'ruler-left';
    this.buildRulers(rulerLeft, 'v');

    this.wireLayerEl = document.createElement('div');
    this.wireLayerEl.className = 'wires';

    this.guidesEl = document.createElement('div');
    this.guidesEl.className = 'guides';

    this.cursorsEl = document.createElement('div');
    this.cursorsEl.className = 'cursors';

    const hud = document.createElement('div');
    hud.className = 'hud';

    const statusWrap = document.createElement('div');
    statusWrap.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const dot = document.createElement('span');
    dot.className = 'hud-dot';
    this.statusEl = document.createElement('span');
    this.statusEl.textContent = 'SCROLL OR TOUR';
    this.progressEl = document.createElement('span');
    this.progressEl.className = 'hud-muted';
    this.progressEl.textContent = `0 / ${this.tasks.length}`;
    statusWrap.append(dot, this.statusEl, this.progressEl);

    const sep1 = document.createElement('span');
    sep1.className = 'hud-sep';

    this.tourBtn = document.createElement('button');
    this.tourBtn.type = 'button';
    this.tourBtn.className = 'hud-btn';
    this.tourBtn.textContent = 'TOUR';
    this.tourBtn.title = '自动向下滚动并重建整页 (T)';
    this.tourBtn.addEventListener('click', () => this.toggleTour());

    const speedWrap = document.createElement('div');
    speedWrap.style.cssText = 'display:flex;align-items:center;gap:4px;';
    const speedBtns: HTMLButtonElement[] = [];
    [1, 2, 3].forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-btn${s === 1 ? ' active' : ''}`;
      btn.textContent = `${s}×`;
      btn.addEventListener('click', () => {
        this.speed = s;
        speedBtns.forEach((b, idx) => b.classList.toggle('active', idx + 1 === s));
      });
      speedBtns.push(btn);
      speedWrap.appendChild(btn);
    });

    this.soundBtn = document.createElement('button');
    this.soundBtn.type = 'button';
    this.soundBtn.className = 'hud-btn active';
    this.soundBtn.textContent = 'SFX ON';
    this.soundBtn.title = '切换音效 (M)';
    this.soundBtn.addEventListener('click', () => this.toggleMute());

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'hud-btn';
    replayBtn.textContent = 'REPLAY';
    replayBtn.title = '重播 (R)';
    replayBtn.addEventListener('click', () => this.replay());

    const liveBtn = document.createElement('button');
    liveBtn.type = 'button';
    liveBtn.className = 'hud-btn primary';
    liveBtn.textContent = 'GO LIVE (ESC)';
    liveBtn.addEventListener('click', () => this.destroy());

    hud.append(statusWrap, sep1, this.tourBtn, speedWrap, this.soundBtn, replayBtn, liveBtn);
    overlay.append(rulerCorner, rulerTop, rulerLeft, this.wireLayerEl, this.guidesEl, this.cursorsEl, hud);
    this.shadow.append(style, overlay);
    document.body.appendChild(this.host);

    requestAnimationFrame(() => overlay.classList.add('visible'));

    this.spawnAgents();

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.destroy();
      } else if (e.key.toLowerCase() === 'm') {
        this.toggleMute();
      } else if (e.key.toLowerCase() === 'r') {
        this.replay();
      } else if (e.key.toLowerCase() === 't') {
        this.toggleTour();
      }
    };
    this.boundMouseMove = (e: MouseEvent) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    };
    this.boundWheel = () => {
      // User manual scroll yields TOUR auto-scroll cleanly
      if (this.tourActive) {
        this.tourActive = false;
        this.tourBtn.classList.remove('active');
      }
    };
    this.boundBeforePrep = () => this.destroy();

    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('mousemove', this.boundMouseMove, { passive: true });
    window.addEventListener('wheel', this.boundWheel, { passive: true });
    document.addEventListener('astro:before-preparation', this.boundBeforePrep);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  }

  private taskScreenPos(task: BlueprintTask): { x: number; y: number } {
    if (task.isFixed) {
      return { x: task.docX, y: task.docY };
    }
    return {
      x: task.docX - window.scrollX,
      y: task.docY - window.scrollY,
    };
  }

  private isTaskInActiveViewport(task: BlueprintTask): boolean {
    if (task.isFixed) return true;
    const sy = window.scrollY;
    const vh = window.innerHeight;
    return task.docY <= sy + vh + 140 && task.docY + task.h >= sy - 120;
  }

  private pendingInViewportCount(): number {
    let n = 0;
    for (const t of this.tasks) {
      if (!t.done && this.isTaskInActiveViewport(t)) n++;
    }
    return n;
  }

  private hideAllTargets() {
    for (const task of this.tasks) {
      const el = task.el;
      if (!this.savedStyles.has(el)) {
        this.savedStyles.set(el, {
          visibility: el.style.visibility,
          clipPath: el.style.clipPath,
          opacity: el.style.opacity,
          transition: el.style.transition,
        });
      }
      el.style.transition = 'none';
      el.style.visibility = 'hidden';
      el.style.clipPath = '';
      el.style.opacity = '';
    }
  }

  private restoreElement(el: HTMLElement) {
    const saved = this.savedStyles.get(el);
    if (!saved) return;
    el.style.visibility = saved.visibility;
    el.style.clipPath = saved.clipPath;
    el.style.opacity = saved.opacity;
    el.style.transition = saved.transition;
  }

  private restoreAllTargets() {
    for (const el of this.savedStyles.keys()) {
      this.restoreElement(el);
    }
  }

  private buildRulers(el: HTMLDivElement, axis: 'h' | 'v') {
    const max = axis === 'h' ? window.innerWidth : window.innerHeight;
    const frag = document.createDocumentFragment();
    for (let p = 0; p < max; p += 10) {
      const major = p % 100 === 0;
      const tick = document.createElement('div');
      tick.className = `tick-${axis} ${major ? 'major' : 'minor'}`;
      if (axis === 'h') tick.style.left = `${p}px`;
      else tick.style.top = `${p}px`;
      frag.appendChild(tick);

      if (major && axis === 'h' && p > 0) {
        const lbl = document.createElement('span');
        lbl.className = 'tick-label-h';
        lbl.style.left = `${p}px`;
        lbl.textContent = `${p}`;
        frag.appendChild(lbl);
      }
    }
    el.appendChild(frag);
  }

  private spawnAgents() {
    const specs = [
      { name: 'TomatoX', color: this.palette.accent },
      { name: 'Astro', color: this.palette.magenta },
      { name: 'Claude', color: this.palette.amber },
      { name: 'Tailwind', color: '#38bdf8' },
      { name: 'Design', color: '#a78bfa' },
      { name: 'Build', color: '#fb7185' },
    ];
    const count = window.innerWidth < 640 ? 4 : 6;
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.4;

    this.agents = specs.slice(0, count).map((spec, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const el = document.createElement('div');
      el.className = 'agent';

      const iconEl = document.createElement('div');
      iconEl.innerHTML = cursorSvg('pointer', spec.color);

      const tag = document.createElement('div');
      tag.className = 'agent-tag';
      tag.style.backgroundColor = spec.color;
      tag.textContent = spec.name;

      const badgeEl = document.createElement('div');
      badgeEl.className = 'agent-badge';

      el.append(iconEl, tag, badgeEl);
      this.cursorsEl.appendChild(el);

      const x = cx + Math.cos(angle) * 24;
      const y = cy + Math.sin(angle) * 24;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;

      return {
        id: idx,
        name: spec.name,
        color: spec.color,
        x,
        y,
        vx: 0,
        vy: 0,
        el,
        iconEl,
        badgeEl,
        mode: 'pointer',
        task: null,
        phase: 'intro',
        startX: x,
        startY: y,
        elapsed: 0,
        duration: 300 + idx * 40,
        wireEl: null,
        caretEl: null,
        lastTickStep: 0,
      };
    });
  }

  private setAgentMode(agent: AgentCursor, mode: ToolMode) {
    if (agent.mode === mode) return;
    agent.mode = mode;
    agent.iconEl.innerHTML = cursorSvg(mode, agent.color);
  }

  private flashGuide(screenX: number, screenY: number, vertical: boolean) {
    if (this.guidesEl.childElementCount > 4) return;
    const g = document.createElement('div');
    g.className = 'guide-line';
    if (vertical) {
      g.style.cssText = `left:${screenX}px;top:20px;bottom:0;width:1px;`;
    } else {
      g.style.cssText = `top:${screenY}px;left:20px;right:0;height:1px;`;
    }
    this.guidesEl.appendChild(g);
    setTimeout(() => {
      g.style.opacity = '0';
      setTimeout(() => g.remove(), 420);
    }, 260);
  }

  private claimNextTask(): BlueprintTask | null {
    for (const t of this.tasks) {
      if (t.claimed || t.done) continue;
      if (!this.isTaskInActiveViewport(t)) continue;
      if (t.parentId !== null) {
        const parent = this.taskById.get(t.parentId);
        if (parent && !parent.done) continue;
      }
      t.claimed = true;
      return t;
    }
    return null;
  }

  private createFigmaBox(x: number, y: number): HTMLDivElement {
    const box = document.createElement('div');
    box.className = 'figma-box';
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = '0px';
    box.style.height = '0px';
    box.innerHTML = '<span class="h-dot h-tl"></span><span class="h-dot h-tr"></span><span class="h-dot h-bl"></span><span class="h-dot h-br"></span>';
    this.wireLayerEl.appendChild(box);
    return box;
  }

  private startTaskWork(agent: AgentCursor, task: BlueprintTask) {
    agent.phase = 'work';
    agent.elapsed = 0;
    agent.lastTickStep = 0;

    const pos = this.taskScreenPos(task);
    const el = task.el;
    el.style.visibility = 'visible';

    if (task.kind === 'line') {
      this.setAgentMode(agent, 'pen');
      el.style.clipPath = 'inset(0 100% 0 0)';
      const line = document.createElement('div');
      line.className = 'figma-line';
      line.style.left = `${pos.x}px`;
      line.style.top = `${pos.y}px`;
      line.style.width = '0px';
      this.wireLayerEl.appendChild(line);
      agent.wireEl = line;
      agent.duration = Math.min(320, Math.max(120, task.w * 0.32));
    } else if (task.kind === 'shell' || task.kind === 'rect' || task.kind === 'media') {
      this.setAgentMode(agent, 'crosshair');
      el.style.clipPath = 'inset(0 100% 100% 0)';
      agent.wireEl = this.createFigmaBox(pos.x, pos.y);
      agent.badgeEl.style.display = 'block';
      agent.duration = Math.min(390, Math.max(140, (task.w + task.h) * 0.34));
      if (task.w > 220) this.flashGuide(pos.x, pos.y, true);
    } else {
      this.setAgentMode(agent, 'ibeam');
      el.style.clipPath = 'inset(0 100% 0 0)';
      const caret = document.createElement('div');
      caret.className = 'figma-caret';
      caret.style.left = `${pos.x}px`;
      caret.style.top = `${pos.y + 2}px`;
      caret.style.height = `${Math.min(task.h, task.isLargeHeading ? 54 : 20)}px`;
      this.wireLayerEl.appendChild(caret);
      agent.caretEl = caret;
      agent.duration = Math.min(480, Math.max(140, task.charCount * 13));
      if (task.isLargeHeading) this.flashGuide(pos.x, pos.y, false);
    }
  }

  private finishTaskWork(agent: AgentCursor, task: BlueprintTask) {
    this.restoreElement(task.el);

    if (agent.wireEl) {
      agent.wireEl.remove();
      agent.wireEl = null;
    }
    if (agent.caretEl) {
      agent.caretEl.remove();
      agent.caretEl = null;
    }
    agent.badgeEl.style.display = 'none';
    agent.task = null;
    agent.phase = 'idle';
    task.done = true;

    this.completedCount++;
    this.progressEl.textContent = `${this.completedCount} / ${this.tasks.length}`;

    const pos = this.taskScreenPos(task);
    const areaRatio = (task.w * task.h) / Math.max(1, window.innerWidth * window.innerHeight * 0.25);
    this.audio.chime(pos.x + task.w * 0.5, areaRatio);

    if (this.completedCount >= this.tasks.length && !this.finished) {
      this.finished = true;
      this.tourActive = false;
      this.tourBtn.classList.remove('active');
      this.statusEl.textContent = 'FULL PAGE BUILT';
      this.audio.completeChord();
      this.agents.forEach((a) => {
        a.phase = 'flock';
        this.setAgentMode(a, 'pointer');
      });
    }
  }

  private tick(ts: number) {
    if (this.destroyed) return;
    const rawDt = Math.min(48, Math.max(4, ts - this.lastTs));
    this.lastTs = ts;
    const dt = rawDt * this.speed;

    // TOUR auto-scroll pacing: glide down smoothly when current viewport catches up
    if (this.tourActive && !this.finished) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (window.scrollY < maxScroll - 2) {
        const pendingHere = this.pendingInViewportCount();
        const pxPerSec = pendingHere > 12 ? 95 : pendingHere > 4 ? 220 : 420;
        window.scrollBy(0, (pxPerSec * dt) / 1000);
      } else {
        this.tourActive = false;
        this.tourBtn.classList.remove('active');
      }
    }

    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.4;

    for (const agent of this.agents) {
      if (agent.phase === 'intro') {
        agent.elapsed += dt;
        const p = easeOutCubic(agent.elapsed / agent.duration);
        const angle = (agent.id / this.agents.length) * Math.PI * 2;
        const tx = cx + Math.cos(angle) * 145;
        const ty = cy + Math.sin(angle) * 90;
        agent.x = agent.startX + (tx - agent.startX) * p;
        agent.y = agent.startY + (ty - agent.startY) * p;
        if (p >= 1) agent.phase = 'idle';
      } else if (agent.phase === 'idle' || agent.phase === 'flock') {
        // Always check if scrolling unlocked new tasks!
        const next = this.claimNextTask();
        if (next) {
          agent.task = next;
          agent.phase = 'move';
          agent.startX = agent.x;
          agent.startY = agent.y;
          const pos = this.taskScreenPos(next);
          const dist = Math.hypot(pos.x - agent.startX, pos.y - agent.startY);
          agent.duration = Math.min(280, Math.max(85, dist * 0.3));
          agent.elapsed = 0;
          this.setAgentMode(agent, 'pointer');
        } else {
          // Gently flock around user's mouse while waiting for scroll or after completion
          agent.phase = 'flock';
          this.setAgentMode(agent, 'pointer');
          const angle = ts * 0.0012 + agent.id * ((Math.PI * 2) / this.agents.length);
          const orbitR = 68 + (agent.id % 2) * 24;
          const tx = this.mouseX + Math.cos(angle) * orbitR;
          const ty = this.mouseY + Math.sin(angle) * orbitR;
          agent.vx = (agent.vx + (tx - agent.x) * 0.0065) * 0.88;
          agent.vy = (agent.vy + (ty - agent.y) * 0.0065) * 0.88;
          agent.x += agent.vx;
          agent.y += agent.vy;
        }
      } else if (agent.phase === 'move' && agent.task) {
        agent.elapsed += dt;
        const p = easeOutCubic(agent.elapsed / agent.duration);
        const pos = this.taskScreenPos(agent.task);
        agent.x = agent.startX + (pos.x - agent.startX) * p;
        agent.y = agent.startY + (pos.y - agent.startY) * p;
        if (p >= 1) {
          this.startTaskWork(agent, agent.task);
        }
      } else if (agent.phase === 'work' && agent.task) {
        agent.elapsed += dt;
        const p = Math.min(1, agent.elapsed / agent.duration);
        const ep = easeOutCubic(p);
        const t = agent.task;
        const pos = this.taskScreenPos(t);

        if (t.kind === 'shell' || t.kind === 'rect' || t.kind === 'media') {
          const cw = Math.round(t.w * ep);
          const ch = Math.round(t.h * ep);
          agent.x = pos.x + cw;
          agent.y = pos.y + ch;
          if (agent.wireEl) {
            agent.wireEl.style.left = `${pos.x}px`;
            agent.wireEl.style.top = `${pos.y}px`;
            agent.wireEl.style.width = `${cw}px`;
            agent.wireEl.style.height = `${ch}px`;
          }
          const rightPct = ((1 - ep) * 100).toFixed(1);
          const bottomPct = ((1 - ep) * 100).toFixed(1);
          t.el.style.clipPath = `inset(0 ${rightPct}% ${bottomPct}% 0)`;
          agent.badgeEl.textContent = `${cw} × ${ch}`;
        } else if (t.kind === 'line') {
          const cw = Math.round(t.w * ep);
          agent.x = pos.x + cw;
          agent.y = pos.y;
          if (agent.wireEl) {
            agent.wireEl.style.left = `${pos.x}px`;
            agent.wireEl.style.top = `${pos.y}px`;
            agent.wireEl.style.width = `${cw}px`;
          }
          t.el.style.clipPath = `inset(0 ${((1 - ep) * 100).toFixed(1)}% 0 0)`;
        } else {
          const step = Math.floor(p * t.charCount);
          if (step > agent.lastTickStep) {
            this.audio.keyClick(agent.x, t.isLargeHeading ? p : 0);
            agent.lastTickStep = step;
          }
          const rightPct = ((1 - p) * 100).toFixed(1);
          t.el.style.clipPath = `inset(0 ${rightPct}% 0 0)`;
          const cxPos = pos.x + t.w * p;
          agent.x = cxPos;
          agent.y = pos.y + Math.min(t.h * 0.5, 24);
          if (agent.caretEl) {
            agent.caretEl.style.left = `${cxPos}px`;
            agent.caretEl.style.top = `${pos.y + 2}px`;
          }
        }

        if (p >= 1) {
          this.finishTaskWork(agent, t);
        }
      }

      agent.el.style.transform = `translate3d(${agent.x.toFixed(1)}px, ${agent.y.toFixed(1)}px, 0)`;
    }

    this.rafId = requestAnimationFrame((nextTs) => this.tick(nextTs));
  }

  private toggleTour() {
    this.tourActive = !this.tourActive;
    this.tourBtn.classList.toggle('active', this.tourActive);
    if (this.tourActive && this.finished) {
      this.replay();
      this.tourActive = true;
      this.tourBtn.classList.add('active');
    }
  }

  private toggleMute() {
    this.audio.muted = !this.audio.muted;
    this.soundBtn.textContent = this.audio.muted ? 'SFX OFF' : 'SFX ON';
    this.soundBtn.classList.toggle('active', !this.audio.muted);
  }

  private replay() {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    this.wireLayerEl.innerHTML = '';
    this.guidesEl.innerHTML = '';
    this.completedCount = 0;
    this.finished = false;
    this.statusEl.textContent = 'SCROLL OR TOUR';
    this.progressEl.textContent = `0 / ${this.tasks.length}`;
    this.tasks.forEach((t) => {
      t.claimed = false;
      t.done = false;
    });
    this.hideAllTargets();
    this.agents.forEach((a) => {
      a.task = null;
      a.wireEl = null;
      a.caretEl = null;
      a.badgeEl.style.display = 'none';
      a.phase = 'idle';
      this.setAgentMode(a, 'pointer');
    });
  }

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.tourActive = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown, true);
    window.removeEventListener('mousemove', this.boundMouseMove);
    window.removeEventListener('wheel', this.boundWheel);
    document.removeEventListener('astro:before-preparation', this.boundBeforePrep);
    this.audio.dispose();
    this.restoreAllTargets();

    const overlay = this.shadow.querySelector('.swarm-overlay');
    if (overlay) {
      overlay.classList.remove('visible');
      setTimeout(() => this.host.remove(), 220);
    } else {
      this.host.remove();
    }
    activeSession = null;
  }
}

let activeSession: SwarmRebuildSession | null = null;

export function startSwarmRebuild() {
  if (activeSession) {
    activeSession.destroy();
    return;
  }
  activeSession = new SwarmRebuildSession();
}

export function stopSwarmRebuild() {
  activeSession?.destroy();
}
