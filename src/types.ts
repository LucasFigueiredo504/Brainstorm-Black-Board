import type {
  Dispatch,
  DragEvent,
  PointerEvent,
  RefObject,
  SetStateAction,
} from "react";

export type Language = "en" | "pt" | "es";
export type ThemeKey = "dark" | "white" | "beige";
export type DragMode = "move" | "resize";
export type DrawMode = "pen" | "eraser";

export interface StrokePoint {
  x: number;
  y: number;
}

export interface Stroke {
  points: StrokePoint[];
  color: string;
  width: number;
}

export interface Item {
  id: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  type?: "image" | "text" | "group" | "drawing";
  text?: string;
  fs?: number;
  ff?: string;
  color?: string;
  strokes?: Stroke[];
}

export interface BoardMeta {
  id: string;
  name: string;
}

export interface Library {
  boards: BoardMeta[];
  current: string;
}

export interface DragState {
  id: string;
  mode: DragMode;
  sx: number;
  sy: number;
  ox: number;
  oy: number;
  ow: number;
  oh: number;
  ofs: number;
  members?: Record<string, { x: number; y: number }>;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DropMark {
  id: string;
  after: boolean;
}

export interface TopMenuProps {
  boardName: string;
  status?: string;
  sideOpen: boolean;
  onToggleSidebar: () => void;
  t: (key: TranslationKey) => string;
  fileInput: RefObject<HTMLInputElement | null>;
  addFiles: (files: FileList) => void;
  textMode: boolean;
  setTextMode: Dispatch<SetStateAction<boolean>>;
  groupMode: boolean;
  setGroupMode: Dispatch<SetStateAction<boolean>>;
  drawMode: DrawMode | null;
  setDrawMode: Dispatch<SetStateAction<DrawMode | null>>;
  penOpen: boolean;
  setPenOpen: Dispatch<SetStateAction<boolean>>;
  clearSelection: () => void;
  selectedItem?: Item;
  updateSelected: (patch: Partial<Item>) => void;
  renameSelectedGroup: () => void;
  pan: { x: number; y: number };
  scale: number;
  resetView: () => void;
  items: Item[];
  exportPng: (items: Item[], suffix?: string) => void;
  exportSelected: () => void;
  removeSelected: () => void;
  clearAll: () => void;
  confirmClear: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  language: Language;
  setLanguage: (language: Language) => void;
}

export interface SideMenuProps {
  open: boolean;
  boards: BoardMeta[];
  currentId?: string;
  t: (key: TranslationKey) => string;
  importInput: RefObject<HTMLInputElement | null>;
  importBoard: (file: File) => void;
  newBoard: () => void;
  editing: string | null;
  setEditing: (id: string | null) => void;
  commitRename: (id: string, value: string) => void;
  skipRename: { current: boolean };
  openBoard: (id: string) => void;
  exportBoard: (id: string) => void;
  deleteBoard: (id: string) => void;
  confirmDelete: string | null;
  dragBoard: string | null;
  setDragBoard: (id: string | null) => void;
  dropMark: DropMark | null;
  setDropMark: Dispatch<SetStateAction<DropMark | null>>;
  reorderBoards: (fromId: string, toId: string, after: boolean) => void;
  endBoardDrag: () => void;
}

export interface BoardProps {
  items: Item[];
  sel: string | null;
  setSel: Dispatch<SetStateAction<string | null>>;
  over: boolean;
  setOver: Dispatch<SetStateAction<boolean>>;
  pan: { x: number; y: number };
  scale: number;
  textMode: boolean;
  groupMode: boolean;
  drawMode: DrawMode | null;
  spacePan: boolean;
  isPanning: boolean;
  penColor: string;
  strokePreview: Stroke | null;
  draw: Rect | null;
  scroller: RefObject<HTMLDivElement | null>;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  startPan: (event: PointerEvent<HTMLDivElement>) => void;
  movePan: (event: PointerEvent<HTMLDivElement>) => void;
  endPan: (event: PointerEvent<HTMLDivElement>) => void;
  startDrag: (
    event: PointerEvent<HTMLDivElement>,
    item: Item,
    mode: DragMode,
  ) => void;
  moveDrag: (event: PointerEvent<HTMLDivElement>) => void;
  endDrag: () => void;
  editingText: string | null;
  setEditingText: Dispatch<SetStateAction<string | null>>;
  editingGroup: string | null;
  setEditingGroup: Dispatch<SetStateAction<string | null>>;
  textRef: RefObject<HTMLTextAreaElement | null>;
  groupRef: RefObject<HTMLInputElement | null>;
  updateItems: (update: (items: Item[]) => Item[]) => void;
  setStatus: (key: TranslationKey) => void;
  t: (key: TranslationKey) => string;
  fontCss: (key?: string) => string;
}

export interface TranslationMessages {
  language: string;
  undo: string;
  redo: string;
  developedBy: string;
  supportProject: string;
  loading: string;
  saveFailed: string;
  boardRestored: string;
  ready: string;
  readyNoSave: string;
  saved: string;
  boardOpened: string;
  boardOpenFailed: string;
  saving: string;
  exporting: string;
  exported: string;
  exportFailed: string;
  boardExported: string;
  importing: string;
  boardImported: string;
  invalidFile: string;
  hideBoards: string;
  showBoards: string;
  fallbackBoard: string;
  addImages: string;
  addText: string;
  pen: string;
  eraser: string;
  penColor: string;
  clickCanvas: string;
  createGroup: string;
  drawFrame: string;
  textFont: string;
  renameGroup: string;
  groupColor: string;
  textColor: string;
  themeColor: string;
  resetView: string;
  exportPng: string;
  exportSelected: string;
  ungroup: string;
  deleteSelected: string;
  clearBoard: string;
  clearConfirm: string;
  boards: string;
  importBoard: string;
  rename: string;
  exportBoard: string;
  delete: string;
  confirmDelete: string;
  newBoard: string;
  dropImagesTitle: string;
  dropImagesHelp: string;
  groupTitle: string;
  group: string;
  changeTheme: string;
  themeDark: string;
  themeWhite: string;
  themeBeige: string;
  fontSans: string;
  fontSerif: string;
  fontMono: string;
  fontHand: string;
  fontDisplay: string;
  boardNumber: string;
  selectedSuffix: string;
}

export type TranslationKey = keyof TranslationMessages;
