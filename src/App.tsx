import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent, PointerEvent } from "react";
import { Eraser, PenLine } from "lucide-react";
import { getInitialLanguage, TRANSLATIONS } from "./i18n";
import type {
  DragState,
  DrawMode,
  Item,
  Library,
  Language,
  Rect,
  Stroke,
  ThemeKey,
  TranslationKey,
} from "./types";
import {
  deleteItems,
  loadImage,
  loadItems,
  loadLibrary,
  saveItems,
  saveLibrary,
} from "./storage";
import Board from "./components/Board";
import SideMenu from "./components/SideMenu";
import TopMenu from "./components/TopMenu";

const MIN_SCALE = 0.1;
const MAX_SCALE = 4;

const THEMES: Record<
  ThemeKey,
  { scheme: "dark" | "light"; vars: Record<string, string> }
> = {
  dark: {
    scheme: "dark",
    vars: {
      "--bg": "#141518",
      "--board": "#1e2024",
      "--ink": "#ecebe6",
      "--mute": "#9a9ea8",
      "--line": "#34363c",
      "--dot": "#32343a",
      "--accent": "#7aa2ff",
      "--bar": "#1a1b1f",
      "--hover": "#26282d",
    },
  },
  white: {
    scheme: "light",
    vars: {
      "--bg": "#f4f4f5",
      "--board": "#ffffff",
      "--ink": "#1b1c20",
      "--mute": "#6b6f7a",
      "--line": "#dcdce0",
      "--dot": "#d6d6db",
      "--accent": "#2f6fed",
      "--bar": "#fafafa",
      "--hover": "#ececef",
    },
  },
  beige: {
    scheme: "light",
    vars: {
      "--bg": "#e9e1cf",
      "--board": "#f6f0e1",
      "--ink": "#3a3326",
      "--mute": "#7d7360",
      "--line": "#d6ccb4",
      "--dot": "#d3c8ae",
      "--accent": "#a8571f",
      "--bar": "#f0e9d8",
      "--hover": "#e4dbc5",
    },
  },
};
const THEME_LABELS: Record<ThemeKey, TranslationKey> = {
  dark: "themeDark",
  white: "themeWhite",
  beige: "themeBeige",
};

// Fonts available for text nodes (loaded in the CSS @import)
const FONTS: Record<string, { label: TranslationKey; css: string }> = {
  sans: { label: "fontSans", css: '"IBM Plex Sans", system-ui, sans-serif' },
  serif: { label: "fontSerif", css: '"Playfair Display", Georgia, serif' },
  mono: { label: "fontMono", css: '"Courier New", ui-monospace, monospace' },
  hand: { label: "fontHand", css: '"Caveat", cursive' },
  display: { label: "fontDisplay", css: '"Bebas Neue", Impact, sans-serif' },
};
const fontCss = (k?: string) => (FONTS[k ?? "sans"] ?? FONTS.sans).css;

const themeVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Items that sit completely inside a group's frame (they move with it)
const membersOf = (g: Item, list: Item[]) =>
  list.filter(
    (i) =>
      i.id !== g.id &&
      i.x >= g.x - 1 &&
      i.y >= g.y - 1 &&
      i.x + i.w <= g.x + g.w + 1 &&
      i.y + i.h <= g.y + g.h + 1,
  );

const MIN_GROUP_W = 80;
const MIN_GROUP_H = 60;

// ---- Board files (export / import) ----
const FILE_APP = "whiteboard";

async function gzipText(text: string): Promise<Blob> {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

// Reads a board file, whether it's gzip-compressed or plain JSON
async function readBoardFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  if (b[0] === 0x1f && b[1] === 0x8b) {
    const stream = new Blob([buf])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  return new TextDecoder().decode(buf);
}

const num = (v: unknown, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : d;

const hexOrUndef = (v: unknown) =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined;

function cleanStrokes(raw: unknown): Stroke[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const stroke = entry as Record<string, unknown>;
    if (!Array.isArray(stroke.points)) return [];
    const points = stroke.points.flatMap((point) => {
      if (!point || typeof point !== "object") return [];
      const { x, y } = point as Record<string, unknown>;
      return typeof x === "number" &&
        Number.isFinite(x) &&
        typeof y === "number" &&
        Number.isFinite(y)
        ? [{ x, y }]
        : [];
    });
    const color = hexOrUndef(stroke.color);
    if (!points.length || !color) return [];
    return [
      {
        points,
        color,
        width: Math.min(64, Math.max(1, num(stroke.width, 4))),
      },
    ];
  });
}

// Validate imported items and keep only known fields (with fresh ids)
function cleanItems(raw: unknown): Item[] {
  if (!Array.isArray(raw)) throw new Error("Invalid file");
  const out: Item[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const base = {
      id: crypto.randomUUID(),
      x: num(o.x, 0),
      y: num(o.y, 0),
      w: Math.max(1, num(o.w, 100)),
      h: Math.max(1, num(o.h, 100)),
      z: num(o.z, out.length + 1),
    };
    if (o.type === "drawing") {
      const strokes = cleanStrokes(o.strokes);
      if (strokes.length)
        out.push({ ...base, src: "", type: "drawing", strokes });
    } else if (o.type === "text") {
      out.push({
        ...base,
        src: "",
        type: "text",
        text: typeof o.text === "string" ? o.text : "",
        fs: num(o.fs, 24),
        ff: typeof o.ff === "string" && o.ff in FONTS ? o.ff : undefined,
        color: hexOrUndef(o.color),
      });
    } else if (o.type === "group") {
      out.push({
        ...base,
        z: 0,
        src: "",
        type: "group",
        text: typeof o.text === "string" ? o.text.slice(0, 120) : "",
        color: hexOrUndef(o.color),
      });
    } else if (typeof o.src === "string" && o.src.startsWith("data:image/")) {
      out.push({ ...base, src: o.src });
    }
  }
  return out;
}

const topZ = (list: Item[]) => list.reduce((m, i) => Math.max(m, i.z), 0) + 1;

function normalizeDrawing(strokes: Stroke[]) {
  const points = strokes.flatMap((stroke) => stroke.points);
  const padding = Math.max(...strokes.map((stroke) => stroke.width / 2)) + 1;
  const minX = Math.min(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));
  const x = minX - padding;
  const y = minY - padding;
  return {
    x,
    y,
    w: Math.max(1, maxX - minX + padding * 2),
    h: Math.max(1, maxY - minY + padding * 2),
    strokes: strokes.map((stroke) => ({
      ...stroke,
      points: stroke.points.map((point) => ({
        x: point.x - x,
        y: point.y - y,
      })),
    })),
  };
}

const pointSegmentDistanceSquared = (
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (!dx && !dy) return (point.x - start.x) ** 2 + (point.y - start.y) ** 2;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) /
        (dx * dx + dy * dy),
    ),
  );
  return (
    (point.x - (start.x + t * dx)) ** 2 + (point.y - (start.y + t * dy)) ** 2
  );
};

function strokeTouchesEraser(
  stroke: Stroke,
  eraserPoints: { x: number; y: number }[],
  origin: { x: number; y: number },
  radius: number,
) {
  const path = stroke.points.map((point) => ({
    x: point.x + origin.x,
    y: point.y + origin.y,
  }));
  const threshold = (radius + stroke.width / 2) ** 2;
  const segments: Array<[{ x: number; y: number }, { x: number; y: number }]> =
    [];
  for (let index = 1; index < path.length; index++) {
    const start = path[index - 1];
    const end = path[index];
    if (start && end) segments.push([start, end]);
  }
  const eraserSamples = eraserPoints.flatMap((point, index) => {
    if (!index) return [point];
    const previous = eraserPoints[index - 1];
    const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
    const steps = Math.max(1, Math.ceil(distance / 4));
    return Array.from({ length: steps }, (_, step) => ({
      x: previous.x + ((point.x - previous.x) * (step + 1)) / steps,
      y: previous.y + ((point.y - previous.y) * (step + 1)) / steps,
    }));
  });
  return eraserSamples.some((sample) =>
    segments.length
      ? segments.some(
          ([start, end]) =>
            pointSegmentDistanceSquared(sample, start, end) <= threshold,
        )
      : (sample.x - path[0].x) ** 2 + (sample.y - path[0].y) ** 2 <= threshold,
  );
}

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const t = (key: TranslationKey) => TRANSLATIONS[language][key];
  const [lib, setLib] = useState<Library | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const history = useRef<{
    past: Item[][];
    future: Item[][];
    groupTimer: ReturnType<typeof setTimeout> | null;
  }>({ past: [], future: [], groupTimer: null });
  const [sel, setSel] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [status, setStatus] = useState<TranslationKey>("loading");
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth > 700);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [spacePan, setSpacePan] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [theme, setTheme] = useState<ThemeKey>(() => {
    try {
      const t = localStorage.getItem("wb-theme");
      if (t && t in THEMES) return t as ThemeKey;
    } catch {
      /* ignore */
    }
    return "dark";
  });
  const [themeOpen, setThemeOpen] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [drawMode, setDrawMode] = useState<DrawMode | null>(null);
  const [penOpen, setPenOpen] = useState(false);
  const [penColor, setPenColor] = useState("#2f6fed");
  const [strokePreview, setStrokePreview] = useState<Stroke | null>(null);
  const [editingText, setEditingText] = useState<string | null>(null);
  const [groupMode, setGroupMode] = useState(false);
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [draw, setDraw] = useState<Rect | null>(null);
  // Board list reordering (drag & drop in the side menu)
  const [dragBoard, setDragBoard] = useState<string | null>(null);
  const [dropMark, setDropMark] = useState<{
    id: string;
    after: boolean;
  } | null>(null);

  const loaded = useRef(false);
  const activeId = useRef("");
  const skipRename = useRef(false);
  const panRef = useRef(pan);
  panRef.current = pan;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const panDrag = useRef<{
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const spacePanHeld = useRef(false);
  const activePointer = useRef<{
    pointerId: number;
    button: number;
    x: number;
    y: number;
  } | null>(null);
  const drawStart = useRef<{ x: number; y: number } | null>(null);
  const drawRect = useRef<Rect | null>(null);
  const activeStroke = useRef<{
    mode: DrawMode;
    points: { x: number; y: number }[];
    color: string;
    width: number;
  } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const drag = useRef<DragState | null>(null);
  const zTop = useRef(1);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const groupRef = useRef<HTMLInputElement>(null);
  const copiedItem = useRef<Item | null>(null);

  const boards = lib?.boards ?? [];
  const current = boards.find((b) => b.id === lib?.current);

  const persistLibrary = (next: Library) => {
    setLib(next);
    saveLibrary(next).catch(() => setStatus("saveFailed"));
  };

  const updateItems = (update: (current: Item[]) => Item[]) => {
    const current = itemsRef.current;
    const next = update(current);
    if (next === current) return;
    const state = history.current;
    if (state.groupTimer === null) {
      state.past.push(current);
      if (state.past.length > 100) state.past.shift();
    } else {
      clearTimeout(state.groupTimer);
    }
    state.future = [];
    state.groupTimer = setTimeout(() => {
      state.groupTimer = null;
    }, 500);
    itemsRef.current = next;
    setItems(next);
  };

  const resetHistory = (next: Item[]) => {
    const state = history.current;
    if (state.groupTimer) clearTimeout(state.groupTimer);
    state.past = [];
    state.future = [];
    state.groupTimer = null;
    itemsRef.current = next;
    setItems(next);
  };

  const undo = () => {
    const state = history.current;
    const previous = state.past.pop();
    if (!previous) return;
    if (state.groupTimer) clearTimeout(state.groupTimer);
    state.groupTimer = null;
    state.future.push(itemsRef.current);
    itemsRef.current = previous;
    setItems(previous);
    setStatus("saving");
  };

  const redo = () => {
    const state = history.current;
    const next = state.future.pop();
    if (!next) return;
    if (state.groupTimer) clearTimeout(state.groupTimer);
    state.groupTimer = null;
    state.past.push(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
    setStatus("saving");
  };

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem("wb-language", language);
    } catch {
      // Language selection still works for the current session.
    }
  }, [language]);

  // Load boards + the last open board once
  useEffect(() => {
    (async () => {
      try {
        const l = await loadLibrary(
          TRANSLATIONS[getInitialLanguage()].boardNumber.replace(
            "{number}",
            "1",
          ),
        );
        const saved = await loadItems(l.current);
        activeId.current = l.current;
        zTop.current = topZ(saved);
        setLib(l);
        resetHistory(saved);
        setStatus(saved.length ? "boardRestored" : "ready");
      } catch {
        const id = crypto.randomUUID();
        activeId.current = id;
        setLib({
          boards: [
            {
              id,
              name: TRANSLATIONS[getInitialLanguage()].boardNumber.replace(
                "{number}",
                "1",
              ),
            },
          ],
          current: id,
        });
        resetHistory([]);
        setStatus("readyNoSave");
      } finally {
        loaded.current = true;
      }
    })();
  }, []);

  // Autosave the open board after changes
  useEffect(() => {
    if (!loaded.current || !activeId.current) return;
    const id = activeId.current;
    const t = setTimeout(() => {
      saveItems(id, items)
        .then(() => setStatus("saved"))
        .catch(() => setStatus("saveFailed"));
    }, 500);
    return () => clearTimeout(t);
  }, [items]);

  // Mouse wheel = zoom in/out around the cursor
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // also blocks browser zoom on Ctrl+wheel / pinch
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const s = scaleRef.current;
      const p = panRef.current;
      const next = Math.min(
        MAX_SCALE,
        Math.max(MIN_SCALE, s * Math.exp(-e.deltaY * 0.0015)),
      );
      const k = next / s;
      // update refs immediately so rapid wheel events don't use stale values
      scaleRef.current = next;
      panRef.current = { x: mx - (mx - p.x) * k, y: my - (my - p.y) * k };
      setScale(next);
      setPan(panRef.current);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Apply the chosen color theme (and remember it)
  useEffect(() => {
    const root = document.documentElement;
    const t = THEMES[theme];
    for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
    root.style.colorScheme = t.scheme;
    try {
      localStorage.setItem("wb-theme", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  // Focus the text box when a text node enters edit mode
  useEffect(() => {
    if (!editingText) return;
    // small delay so the click that created it doesn't steal the focus back
    const t = setTimeout(() => {
      const el = textRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 50);
    return () => clearTimeout(t);
  }, [editingText]);

  // Focus the title input when a group enters title edit mode
  useEffect(() => {
    if (!editingGroup) return;
    const t = setTimeout(() => {
      const el = groupRef.current;
      if (!el) return;
      el.focus();
      el.select();
    }, 50);
    return () => clearTimeout(t);
  }, [editingGroup]);

  const showBoard = (id: string, list: Item[]) => {
    activeId.current = id;
    zTop.current = topZ(list);
    resetHistory(list);
    setSel(null);
    setPan({ x: 0, y: 0 });
    setScale(1);
    setEditingText(null);
    setEditingGroup(null);
    setDrawMode(null);
    setPenOpen(false);
    activeStroke.current = null;
    setStrokePreview(null);
    setGroupMode(false);
    setDraw(null);
    drawStart.current = null;
    drawRect.current = null;
  };

  const openBoard = async (id: string) => {
    if (!lib || id === lib.current) return;
    try {
      await saveItems(lib.current, items);
      const next = await loadItems(id);
      showBoard(id, next);
      persistLibrary({ ...lib, current: id });
      setStatus("boardOpened");
    } catch {
      setStatus("boardOpenFailed");
    }
  };

  const newBoard = async () => {
    if (!lib) return;
    try {
      await saveItems(lib.current, items);
    } catch {
      /* keep going */
    }
    const id = crypto.randomUUID();
    showBoard(id, []);
    persistLibrary({
      boards: [
        ...lib.boards,
        {
          id,
          name: t("boardNumber").replace(
            "{number}",
            String(lib.boards.length + 1),
          ),
        },
      ],
      current: id,
    });
    setEditing(id);
  };

  const commitRename = (id: string, value: string) => {
    setEditing(null);
    if (skipRename.current) {
      skipRename.current = false;
      return;
    }
    const name = value.trim();
    if (!name || !lib) return;
    persistLibrary({
      ...lib,
      boards: lib.boards.map((b) => (b.id === id ? { ...b, name } : b)),
    });
  };

  const deleteBoard = async (id: string) => {
    if (!lib) return;
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      setTimeout(() => setConfirmDelete((c) => (c === id ? null : c)), 3000);
      return;
    }
    setConfirmDelete(null);
    try {
      await deleteItems(id);
    } catch {
      /* ignore */
    }
    const rest = lib.boards.filter((b) => b.id !== id);
    if (id !== lib.current) {
      persistLibrary({ ...lib, boards: rest });
      return;
    }
    if (rest.length) {
      const next = await loadItems(rest[0].id).catch(() => [] as Item[]);
      showBoard(rest[0].id, next);
      persistLibrary({ boards: rest, current: rest[0].id });
    } else {
      const fresh = {
        id: crypto.randomUUID(),
        name: t("boardNumber").replace("{number}", "1"),
      };
      showBoard(fresh.id, []);
      persistLibrary({ boards: [fresh], current: fresh.id });
    }
  };

  // Move a board before/after another one in the side list (saved with the library)
  const reorderBoards = (fromId: string, toId: string, after: boolean) => {
    if (!lib || fromId === toId) return;
    const moved = lib.boards.find((b) => b.id === fromId);
    if (!moved) return;
    const list = lib.boards.filter((b) => b.id !== fromId);
    let idx = list.findIndex((b) => b.id === toId);
    if (idx < 0) return;
    if (after) idx++;
    list.splice(idx, 0, moved);
    persistLibrary({ ...lib, boards: list });
  };

  const endBoardDrag = () => {
    setDragBoard(null);
    setDropMark(null);
  };

  const addFiles = useCallback(
    async (files: FileList | File[], cx?: number, cy?: number) => {
      const imgs = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (!imgs.length) return;
      const baseX = cx ?? (80 - panRef.current.x) / scaleRef.current;
      const baseY = cy ?? (80 - panRef.current.y) / scaleRef.current;
      const added: Item[] = [];
      for (let i = 0; i < imgs.length; i++) {
        try {
          const { src, w, h } = await loadImage(imgs[i]);
          const dw = Math.min(320, w);
          added.push({
            id: crypto.randomUUID(),
            src,
            x: baseX + i * 28,
            y: baseY + i * 28,
            w: dw,
            h: Math.round((dw * h) / w),
            z: zTop.current++,
          });
        } catch {
          /* skip unreadable file */
        }
      }
      if (added.length) {
        updateItems((p) => [...p, ...added]);
        setSel(added[added.length - 1].id);
        setStatus("saving");
      }
    },
    [],
  );

  const removeSelected = useCallback(() => {
    if (!sel) return;
    updateItems((p) => p.filter((i) => i.id !== sel));
    setSel(null);
    setStatus("saving");
  }, [sel]);

  // Copy/paste selected nodes, paste images + Delete key
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = e.clipboardData?.files;
      if (files && files.length) addFiles(files);
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const tag = target.tagName;
      const isTextInput =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable;
      if (e.code === "Space" && !e.repeat && !isTextInput) {
        e.preventDefault();
        spacePanHeld.current = true;
        setSpacePan(true);
        const pointer = activePointer.current;
        if (pointer?.button === 0) {
          panDrag.current = {
            sx: pointer.x,
            sy: pointer.y,
            ox: panRef.current.x,
            oy: panRef.current.y,
          };
          drag.current = null;
          activeStroke.current = null;
          setStrokePreview(null);
          drawStart.current = null;
          drawRect.current = null;
          setDraw(null);
          setIsPanning(true);
        }
        return;
      }
      if (isTextInput) return;
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "z") {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
          return;
        }
        if (key === "y") {
          e.preventDefault();
          redo();
          return;
        }
        if (e.key.toLowerCase() === "c" && sel) {
          const selected = items.find((item) => item.id === sel);
          if (selected) {
            copiedItem.current = { ...selected };
            e.preventDefault();
          }
          return;
        }
        if (e.key.toLowerCase() === "v" && copiedItem.current) {
          e.preventDefault();
          const copy = copiedItem.current;
          const id = crypto.randomUUID();
          const duplicate: Item = {
            ...copy,
            id,
            x: copy.x + 20,
            y: copy.y + 20,
            z: copy.type === "group" ? 0 : zTop.current++,
          };
          updateItems((previous) => [...previous, duplicate]);
          setSel(id);
          setStatus("saving");
          return;
        }
      }
      if (e.key === "Escape") {
        setTextMode(false);
        setGroupMode(false);
        setDrawMode(null);
        setPenOpen(false);
        activeStroke.current = null;
        setStrokePreview(null);
        setDraw(null);
        drawStart.current = null;
        drawRect.current = null;
      }
      if (e.key === "Delete" || e.key === "Backspace") removeSelected();
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKey);
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      spacePanHeld.current = false;
      setSpacePan(false);
      panDrag.current = null;
      setIsPanning(false);
    };
    const onWindowBlur = () => {
      spacePanHeld.current = false;
      setSpacePan(false);
      setIsPanning(false);
      panDrag.current = null;
      activePointer.current = null;
    };
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [addFiles, items, redo, removeSelected, sel, undo]);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const r = scroller.current!.getBoundingClientRect();
    addFiles(
      e.dataTransfer.files,
      (e.clientX - r.left - pan.x) / scale,
      (e.clientY - r.top - pan.y) / scale,
    );
  };

  // Screen coordinates -> board coordinates
  const toBoard = (cx: number, cy: number) => {
    const r = scroller.current!.getBoundingClientRect();
    return {
      x: (cx - r.left - panRef.current.x) / scaleRef.current,
      y: (cy - r.top - panRef.current.y) / scaleRef.current,
    };
  };

  const startDrag = (
    e: PointerEvent<HTMLDivElement>,
    it: Item,
    mode: DragState["mode"],
  ) => {
    activePointer.current = {
      pointerId: e.pointerId,
      button: e.button,
      x: e.clientX,
      y: e.clientY,
    };
    if (spacePanHeld.current && e.button === 0) return;
    if (drawMode) return;
    // Group tool active: let the press bubble up so a frame can be drawn
    if (groupMode) return;
    // While a text/title is being edited, let the input handle the pointer
    if (editingText === it.id || editingGroup === it.id) {
      e.stopPropagation();
      return;
    }
    // Only the left button selects/moves/resizes; other buttons
    // (middle = pan) bubble up to the viewport
    if (e.button !== 0) return;
    scroller.current?.focus({ preventScroll: true });
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSel(it.id);
    // Groups always stay behind the other items
    if (it.type !== "group") {
      const z = zTop.current++;
      updateItems((p) => p.map((i) => (i.id === it.id ? { ...i, z } : i)));
    }
    // Moving a group also moves everything fully inside its frame
    let members: DragState["members"];
    if (it.type === "group" && mode === "move") {
      members = {};
      for (const m of membersOf(it, items)) members[m.id] = { x: m.x, y: m.y };
    }
    drag.current = {
      id: it.id,
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: it.x,
      oy: it.y,
      ow: it.w,
      oh: it.h,
      ofs: it.fs ?? 24,
      members,
    };
  };

  const moveDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointer.current?.pointerId === e.pointerId) {
      activePointer.current.x = e.clientX;
      activePointer.current.y = e.clientY;
    }
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale;
    const dy = (e.clientY - d.sy) / scale;
    updateItems((p) =>
      p.map((i) => {
        if (i.id !== d.id) {
          const m = d.members?.[i.id];
          return m ? { ...i, x: m.x + dx, y: m.y + dy } : i;
        }
        if (d.mode === "move") return { ...i, x: d.ox + dx, y: d.oy + dy };
        // groups resize freely (no aspect ratio, content is not scaled)
        if (i.type === "group") {
          return {
            ...i,
            w: Math.max(MIN_GROUP_W, d.ow + dx),
            h: Math.max(MIN_GROUP_H, d.oh + dy),
          };
        }
        const w = Math.max(40, d.ow + dx);
        return {
          ...i,
          w,
          h: Math.round((w * d.oh) / d.ow),
          // resizing a text node scales its font, so the wrapping stays the same
          fs: i.type === "text" ? (d.ofs * w) / d.ow : i.fs,
        };
      }),
    );
  };

  const endDrag = () => {
    if (drag.current) {
      drag.current = null;
      setStatus("saving");
    }
  };

  const startPan = (e: PointerEvent<HTMLDivElement>) => {
    activePointer.current = {
      pointerId: e.pointerId,
      button: e.button,
      x: e.clientX,
      y: e.clientY,
    };
    if (spacePanHeld.current && e.button === 0) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      panDrag.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
      setIsPanning(true);
      return;
    }
    if (drawMode && e.button === 0) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      activeStroke.current = {
        mode: drawMode,
        points: [toBoard(e.clientX, e.clientY)],
        color: penColor,
        width: drawMode === "eraser" ? 24 : 4,
      };
      setStrokePreview({
        points: activeStroke.current.points,
        color: penColor,
        width: activeStroke.current.width,
      });
      setSel(null);
      return;
    }
    // Group tool: start drawing the frame
    if (groupMode && e.button === 0) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = toBoard(e.clientX, e.clientY);
      drawStart.current = p;
      drawRect.current = { x: p.x, y: p.y, w: 0, h: 0 };
      setDraw(drawRect.current);
      setSel(null);
      return;
    }
    // Text tool: a click on empty canvas creates a text node and edits it
    if (
      textMode &&
      e.button === 0 &&
      !(e.target as HTMLElement).closest(".item")
    ) {
      e.preventDefault();
      const r = scroller.current!.getBoundingClientRect();
      const id = crypto.randomUUID();
      const fs = 24;
      updateItems((p) => [
        ...p,
        {
          id,
          src: "",
          type: "text",
          text: "",
          fs,
          x: (e.clientX - r.left - pan.x) / scale,
          y: (e.clientY - r.top - pan.y) / scale,
          w: 220,
          h: Math.round(fs * 1.3),
          z: zTop.current++,
        },
      ]);
      setSel(id);
      setEditingText(id);
      setTextMode(false);
      setStatus("saving");
      return;
    }
    const onItem = !!(e.target as HTMLElement).closest(".item");
    // Left click on empty canvas only deselects
    if (!onItem && e.button === 0) setSel(null);
    // Pan only with the middle button (mouse wheel pressed); touch can still
    // pan by dragging the empty canvas since it has no middle button
    const canPan = e.button === 1 || (e.pointerType === "touch" && !onItem);
    if (!canPan) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    panDrag.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
    setIsPanning(true);
  };
  const movePan = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointer.current?.pointerId === e.pointerId) {
      activePointer.current.x = e.clientX;
      activePointer.current.y = e.clientY;
    }
    const active = activeStroke.current;
    if (active) {
      const point = toBoard(e.clientX, e.clientY);
      const previous = active.points[active.points.length - 1];
      if (Math.hypot(point.x - previous.x, point.y - previous.y) >= 1) {
        active.points.push(point);
        setStrokePreview({
          points: [...active.points],
          color: active.color,
          width: active.width,
        });
      }
      return;
    }
    const s = drawStart.current;
    if (s) {
      const p = toBoard(e.clientX, e.clientY);
      const r = {
        x: Math.min(s.x, p.x),
        y: Math.min(s.y, p.y),
        w: Math.abs(p.x - s.x),
        h: Math.abs(p.y - s.y),
      };
      drawRect.current = r;
      setDraw(r);
      return;
    }
    const d = panDrag.current;
    if (!d) return;
    setPan({ x: d.ox + e.clientX - d.sx, y: d.oy + e.clientY - d.sy });
  };
  const endPan = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointer.current?.pointerId === event.pointerId) {
      activePointer.current = null;
    }
    const active = activeStroke.current;
    if (active) {
      activeStroke.current = null;
      setIsPanning(false);
      setStrokePreview(null);
      if (event.type === "pointercancel") return;
      const point = toBoard(event.clientX, event.clientY);
      const previous = active.points[active.points.length - 1];
      if (Math.hypot(point.x - previous.x, point.y - previous.y) > 0) {
        active.points.push(point);
      }
      if (active.mode === "pen") {
        const drawing = itemsRef.current.find(
          (item) => item.type === "drawing",
        );
        const globalStrokes = drawing
          ? (drawing.strokes ?? []).map((stroke) => ({
              ...stroke,
              points: stroke.points.map((entry) => ({
                x: entry.x + drawing.x,
                y: entry.y + drawing.y,
              })),
            }))
          : [];
        globalStrokes.push({
          points: active.points,
          color: active.color,
          width: active.width,
        });
        const normalized = normalizeDrawing(globalStrokes);
        const nextDrawing: Item = {
          id: drawing?.id ?? crypto.randomUUID(),
          src: "",
          type: "drawing",
          ...normalized,
          z: zTop.current++,
        };
        updateItems((previousItems) =>
          drawing
            ? previousItems.map((item) =>
                item.id === drawing.id ? nextDrawing : item,
              )
            : [...previousItems, nextDrawing],
        );
        setStatus("saving");
      } else {
        const drawing = itemsRef.current.find(
          (item) => item.type === "drawing",
        );
        if (drawing?.strokes?.length) {
          const remaining = drawing.strokes.filter(
            (stroke) =>
              !strokeTouchesEraser(
                stroke,
                active.points,
                drawing,
                active.width / 2,
              ),
          );
          if (remaining.length !== drawing.strokes.length) {
            if (remaining.length) {
              const normalized = normalizeDrawing(
                remaining.map((stroke) => ({
                  ...stroke,
                  points: stroke.points.map((entry) => ({
                    x: entry.x + drawing.x,
                    y: entry.y + drawing.y,
                  })),
                })),
              );
              updateItems((previousItems) =>
                previousItems.map((item) =>
                  item.id === drawing.id ? { ...item, ...normalized } : item,
                ),
              );
            } else {
              updateItems((previousItems) =>
                previousItems.filter((item) => item.id !== drawing.id),
              );
            }
            setStatus("saving");
          }
        }
      }
      return;
    }
    if (event.type === "pointercancel") {
      panDrag.current = null;
      setIsPanning(false);
      drawStart.current = null;
      drawRect.current = null;
      setDraw(null);
      return;
    }
    panDrag.current = null;
    setIsPanning(false);
    if (!drawStart.current) return;
    const r = drawRect.current;
    drawStart.current = null;
    drawRect.current = null;
    setDraw(null);
    // ignore accidental clicks / tiny drags (the tool stays active)
    if (!r || r.w < 24 || r.h < 24) return;
    const id = crypto.randomUUID();
    updateItems((p) => [
      ...p,
      {
        id,
        src: "",
        type: "group",
        text: t("group"),
        x: r.x,
        y: r.y,
        w: Math.max(MIN_GROUP_W, r.w),
        h: Math.max(MIN_GROUP_H, r.h),
        z: 0,
      },
    ]);
    setSel(id);
    setEditingGroup(id); // type the title right away
    setGroupMode(false);
    setStatus("saving");
  };

  // ---- Text / group styling ----
  const selItem = items.find((i) => i.id === sel);
  // Recompute the text height after a font change (the wrapping changes)
  const remeasure = (id: string, ff?: string) => {
    const run = async () => {
      try {
        await document.fonts.load(`24px ${fontCss(ff)}`);
      } catch {
        /* ignore */
      }
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-id="${id}"] > div:first-child, [data-id="${id}"] > textarea`,
        );
        if (!el) return;
        const prev = el.style.height;
        el.style.height = "auto";
        const h = el.scrollHeight;
        el.style.height = prev;
        updateItems((p) =>
          p.map((i) =>
            i.id === id
              ? { ...i, h: Math.max(Math.round((i.fs ?? 24) * 1.3), h) }
              : i,
          ),
        );
      });
    };
    run();
  };

  const updateSelected = (patch: Partial<Item>) => {
    if (!sel) return;
    updateItems((p) => p.map((i) => (i.id === sel ? { ...i, ...patch } : i)));
    setStatus("saving");
    if ("ff" in patch) remeasure(sel, patch.ff);
  };

  // Render every item of the list into a single PNG and download it
  const exportPng = async (list: Item[], suffix = "") => {
    if (!list.length) return;
    setStatus("exporting");
    try {
      const pad = 40;
      const minX = Math.min(...list.map((i) => i.x)) - pad;
      const minY = Math.min(...list.map((i) => i.y)) - pad;
      const maxX = Math.max(...list.map((i) => i.x + i.w)) + pad;
      const maxY = Math.max(...list.map((i) => i.y + i.h)) + pad;
      const bw = maxX - minX;
      const bh = maxY - minY;
      // 2x for sharpness, but keep the canvas within browser limits
      const k = Math.min(2, 8192 / Math.max(bw, bh));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bw * k));
      canvas.height = Math.max(1, Math.round(bh * k));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = themeVar("--board") || "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      const ink = themeVar("--ink") || "#000";
      const accent = themeVar("--accent") || "#2f6fed";
      const wrapLines = (text: string, maxW: number) => {
        const out: string[] = [];
        for (const para of text.split("\n")) {
          let line = "";
          for (const word of para.split(" ")) {
            const test = line ? `${line} ${word}` : word;
            if (!line || ctx.measureText(test).width <= maxW) {
              line = test;
            } else {
              out.push(line);
              line = word;
            }
          }
          out.push(line);
        }
        return out;
      };
      const roundRect = (
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
      ) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };
      for (const it of [...list].sort((a, b) => a.z - b.z)) {
        if (it.type === "drawing") {
          ctx.save();
          for (const stroke of it.strokes ?? []) {
            const points = stroke.points;
            if (!points.length) continue;
            ctx.beginPath();
            ctx.moveTo(
              (it.x + points[0].x - minX) * k,
              (it.y + points[0].y - minY) * k,
            );
            for (const point of points.slice(1)) {
              ctx.lineTo(
                (it.x + point.x - minX) * k,
                (it.y + point.y - minY) * k,
              );
            }
            if (points.length === 1) {
              ctx.lineTo(
                (it.x + points[0].x - minX + 0.01) * k,
                (it.y + points[0].y - minY) * k,
              );
            }
            ctx.strokeStyle = stroke.color;
            ctx.lineWidth = stroke.width * k;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
          }
          ctx.restore();
          continue;
        }
        if (it.type === "group") {
          const c = it.color ?? accent;
          const gx = (it.x - minX) * k;
          const gy = (it.y - minY) * k;
          const gw = it.w * k;
          const gh = it.h * k;
          ctx.save();
          roundRect(gx, gy, gw, gh, 10 * k);
          ctx.globalAlpha = 0.08;
          ctx.fillStyle = c;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = c;
          ctx.lineWidth = 2 * k;
          ctx.stroke();
          const fam = fontCss();
          try {
            await document.fonts.load(`600 ${16 * k}px ${fam}`);
          } catch {
            /* ignore */
          }
          ctx.font = `600 ${16 * k}px ${fam}`;
          ctx.fillStyle = c;
          ctx.textBaseline = "bottom";
          ctx.fillText(it.text || t("group"), gx, gy - 10 * k, gw);
          ctx.restore();
          continue;
        }
        if (it.type === "text") {
          const fs = (it.fs ?? 24) * k;
          const fam = fontCss(it.ff);
          try {
            await document.fonts.load(`${fs}px ${fam}`);
          } catch {
            /* ignore */
          }
          ctx.font = `${fs}px ${fam}`;
          ctx.fillStyle = it.color ?? ink;
          ctx.textBaseline = "top";
          wrapLines(it.text ?? "", it.w * k).forEach((ln, idx) =>
            ctx.fillText(
              ln,
              (it.x - minX) * k,
              (it.y - minY) * k + idx * fs * 1.3 + fs * 0.15,
            ),
          );
          continue;
        }
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = () => rej(new Error("Bad image"));
          im.src = it.src;
        });
        ctx.drawImage(
          img,
          (it.x - minX) * k,
          (it.y - minY) * k,
          it.w * k,
          it.h * k,
        );
      }
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, "image/png"),
      );
      if (!blob) throw new Error("Export failed");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(current?.name ?? "quadro").replace(/[\\/:*?"<>|]+/g, "_")}${suffix}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("exported");
    } catch {
      setStatus("exportFailed");
    }
  };

  // Save one board to a file (gzip-compressed when the browser supports it)
  const exportBoard = async (id: string) => {
    const meta = boards.find((b) => b.id === id);
    if (!meta) return;
    setStatus("exporting");
    try {
      const list = id === lib?.current ? items : await loadItems(id);
      const json = JSON.stringify({
        app: FILE_APP,
        version: 1,
        name: meta.name,
        items: list,
      });
      const packed = typeof CompressionStream !== "undefined";
      const blob = packed
        ? await gzipText(json)
        : new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${meta.name.replace(/[\\/:*?"<>|]+/g, "_")}.${packed ? "BlackBoard" : "BlackBoard.json"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("boardExported");
    } catch {
      setStatus("exportFailed");
    }
  };

  // Add a board from a file as a NEW board (never overwrites existing ones)
  const importBoard = async (file: File) => {
    if (!lib) return;
    setStatus("importing");
    try {
      const data = JSON.parse(await readBoardFile(file));
      if (!data || data.app !== FILE_APP || !Array.isArray(data.items)) {
        throw new Error("Invalid file");
      }
      const list = cleanItems(data.items);
      const name =
        typeof data.name === "string" && data.name.trim()
          ? data.name.trim().slice(0, 80)
          : t("boardNumber").replace("{number}", String(lib.boards.length + 1));
      try {
        await saveItems(lib.current, items);
      } catch {
        /* keep going */
      }
      const id = crypto.randomUUID();
      await saveItems(id, list);
      showBoard(id, list);
      persistLibrary({ boards: [...lib.boards, { id, name }], current: id });
      setStatus("boardImported");
    } catch {
      setStatus("invalidFile");
    }
  };

  const clearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    updateItems(() => []);
    setSel(null);
    setConfirmClear(false);
    setStatus("saving");
  };

  return (
    <>
      <TopMenu
        boardName={current?.name ?? t("fallbackBoard")}
        status={
          status !== "saved" && status !== "saving" ? t(status) : undefined
        }
        sideOpen={sideOpen}
        onToggleSidebar={() => setSideOpen((open) => !open)}
        t={t}
        fileInput={fileInput}
        addFiles={addFiles}
        textMode={textMode}
        setTextMode={setTextMode}
        groupMode={groupMode}
        setGroupMode={setGroupMode}
        drawMode={drawMode}
        setDrawMode={setDrawMode}
        penOpen={penOpen}
        setPenOpen={setPenOpen}
        clearSelection={() => setSel(null)}
        selectedItem={selItem}
        updateSelected={updateSelected}
        renameSelectedGroup={() => sel && setEditingGroup(sel)}
        pan={pan}
        scale={scale}
        resetView={() => {
          setPan({ x: 0, y: 0 });
          setScale(1);
        }}
        items={items}
        exportPng={exportPng}
        exportSelected={() => {
          if (!selItem) return;
          exportPng(
            selItem.type === "group"
              ? [selItem, ...membersOf(selItem, items)]
              : [selItem],
            t("selectedSuffix"),
          );
        }}
        removeSelected={removeSelected}
        clearAll={clearAll}
        confirmClear={confirmClear}
        canUndo={history.current.past.length > 0}
        canRedo={history.current.future.length > 0}
        undo={undo}
        redo={redo}
        language={language}
        setLanguage={setLanguage}
      />

      <div className="main">
        <SideMenu
          open={sideOpen}
          boards={boards}
          currentId={lib?.current}
          t={t}
          importInput={importInput}
          importBoard={importBoard}
          newBoard={newBoard}
          editing={editing}
          setEditing={setEditing}
          commitRename={commitRename}
          skipRename={skipRename}
          openBoard={openBoard}
          exportBoard={exportBoard}
          deleteBoard={deleteBoard}
          confirmDelete={confirmDelete}
          dragBoard={dragBoard}
          setDragBoard={setDragBoard}
          dropMark={dropMark}
          setDropMark={setDropMark}
          reorderBoards={reorderBoards}
          endBoardDrag={endBoardDrag}
        />
        <Board
          items={items}
          sel={sel}
          setSel={setSel}
          over={over}
          setOver={setOver}
          pan={pan}
          scale={scale}
          textMode={textMode}
          groupMode={groupMode}
          drawMode={drawMode}
          spacePan={spacePan}
          isPanning={isPanning}
          penColor={penColor}
          strokePreview={strokePreview}
          draw={draw}
          scroller={scroller}
          onDrop={onDrop}
          startPan={startPan}
          movePan={movePan}
          endPan={endPan}
          startDrag={startDrag}
          moveDrag={moveDrag}
          endDrag={endDrag}
          editingText={editingText}
          setEditingText={setEditingText}
          editingGroup={editingGroup}
          setEditingGroup={setEditingGroup}
          textRef={textRef}
          groupRef={groupRef}
          updateItems={updateItems}
          setStatus={setStatus}
          t={t}
          fontCss={fontCss}
        />
      </div>

      {penOpen && (
        <div className="ink-toolbar" role="toolbar" aria-label={t("pen")}>
          <button
            className={drawMode === "pen" ? "ink-tool active" : "ink-tool"}
            title={t("pen")}
            aria-label={t("pen")}
            aria-pressed={drawMode === "pen"}
            onClick={() => {
              setSel(null);
              setDrawMode("pen");
            }}
          >
            <PenLine size={20} />
          </button>
          <button
            className={drawMode === "eraser" ? "ink-tool active" : "ink-tool"}
            title={t("eraser")}
            aria-label={t("eraser")}
            aria-pressed={drawMode === "eraser"}
            onClick={() => {
              setSel(null);
              setDrawMode("eraser");
            }}
          >
            <Eraser size={20} />
          </button>
          <div className="ink-divider" />
          <label className="ink-color" title={t("penColor")}>
            <input
              type="color"
              value={penColor}
              aria-label={t("penColor")}
              onChange={(event) => {
                setSel(null);
                setPenColor(event.target.value);
                setDrawMode("pen");
              }}
            />
            <span style={{ background: penColor }} />
          </label>
        </div>
      )}

      {themeOpen && (
        <div
          onClick={() => setThemeOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 49 }}
        />
      )}
      <div
        style={{
          position: "fixed",
          right: 16,
          bottom: 16,
          zIndex: 50,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
        }}
      >
        {themeOpen && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              padding: 8,
              background: "var(--bar)",
              border: "1px solid var(--line)",
              borderRadius: 999,
              boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
            }}
          >
            {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
              <button
                key={k}
                title={t(THEME_LABELS[k])}
                aria-label={`${t("changeTheme")}: ${t(THEME_LABELS[k])}`}
                aria-pressed={theme === k}
                onClick={() => {
                  setTheme(k);
                  setThemeOpen(false);
                }}
                style={{
                  width: 28,
                  height: 28,
                  padding: 0,
                  borderRadius: "50%",
                  background: `linear-gradient(135deg, ${THEMES[k].vars["--board"]} 50%, ${THEMES[k].vars["--accent"]} 50%)`,
                  border:
                    theme === k
                      ? "2px solid var(--accent)"
                      : "2px solid var(--line)",
                }}
              />
            ))}
          </div>
        )}
        <button
          title={t("changeTheme")}
          aria-label={t("changeTheme")}
          aria-expanded={themeOpen}
          onClick={() => setThemeOpen((o) => !o)}
          style={{
            width: 40,
            height: 40,
            padding: 0,
            borderRadius: "50%",
            background:
              "linear-gradient(135deg, var(--board) 50%, var(--accent) 50%)",
            border: "2px solid var(--accent)",
            boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
          }}
        />
      </div>
    </>
  );
}
