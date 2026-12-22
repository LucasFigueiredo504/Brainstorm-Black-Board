import {
  Download,
  Eraser,
  Frame,
  ImageDown,
  ImagePlus,
  Maximize,
  PanelLeft,
  PanelLeftClose,
  Pencil,
  PenLine,
  Redo2,
  Trash,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import type { Language, TopMenuProps, TranslationKey } from "../types";

const ICON = 18;
const iconBtn = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  padding: "6px 9px",
} as const;

const FONTS: Record<string, { label: TranslationKey }> = {
  sans: { label: "fontSans" },
  serif: { label: "fontSerif" },
  mono: { label: "fontMono" },
  hand: { label: "fontHand" },
  display: { label: "fontDisplay" },
};

export default function TopMenu({
  boardName,
  status,
  sideOpen,
  onToggleSidebar,
  t,
  fileInput,
  addFiles,
  textMode,
  setTextMode,
  groupMode,
  setGroupMode,
  drawMode,
  setDrawMode,
  penOpen,
  setPenOpen,
  clearSelection,
  selectedItem,
  updateSelected,
  renameSelectedGroup,
  pan,
  scale,
  resetView,
  items,
  exportPng,
  exportSelected,
  removeSelected,
  clearAll,
  confirmClear,
  canUndo,
  canRedo,
  undo,
  redo,
  language,
  setLanguage,
}: TopMenuProps) {
  const selIsText = selectedItem?.type === "text";
  const selIsGroup = selectedItem?.type === "group";
  const hasSelection = !!selectedItem;

  return (
    <div className="bar">
      <button
        onClick={onToggleSidebar}
        aria-expanded={sideOpen}
        title={sideOpen ? t("hideBoards") : t("showBoards")}
        aria-label={sideOpen ? t("hideBoards") : t("showBoards")}
        style={iconBtn}
      >
        {sideOpen ? <PanelLeftClose size={ICON} /> : <PanelLeft size={ICON} />}
      </button>
      <h1>{boardName}</h1>
      {status && (
        <span className="status" role="status">
          {status}
        </span>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="bar-actions">
        <button
          className="primary"
          onClick={() => fileInput.current?.click()}
          title={t("addImages")}
          aria-label={t("addImages")}
          style={iconBtn}
        >
          <ImagePlus size={ICON} />
        </button>
        <button
          className={drawMode ? "primary" : undefined}
          onClick={() => {
            clearSelection();
            if (penOpen) {
              setPenOpen(false);
              setDrawMode(null);
            } else {
              setPenOpen(true);
              setDrawMode("pen");
              setTextMode(false);
              setGroupMode(false);
            }
          }}
          title={t("pen")}
          aria-label={t("pen")}
          aria-expanded={penOpen}
          aria-pressed={drawMode === "pen"}
          style={iconBtn}
        >
          <PenLine size={ICON} />
        </button>
        <button
          className={textMode ? "primary" : undefined}
          onClick={() => {
            clearSelection();
            setTextMode((mode) => !mode);
            setGroupMode(() => false);
            setDrawMode(null);
            setPenOpen(false);
          }}
          title={t("addText")}
          aria-label={t("addText")}
          aria-pressed={textMode}
          style={iconBtn}
        >
          <Type size={ICON} />
          {textMode && t("clickCanvas")}
        </button>
        <button
          className={groupMode ? "primary" : undefined}
          onClick={() => {
            clearSelection();
            setGroupMode((mode) => !mode);
            setTextMode(() => false);
            setDrawMode(null);
            setPenOpen(false);
          }}
          title={t("createGroup")}
          aria-label={t("createGroup")}
          aria-pressed={groupMode}
          style={iconBtn}
        >
          <Frame size={ICON} />
          {groupMode && t("drawFrame")}
        </button>
        {(selIsText || selIsGroup) && (
          <>
            {selIsText && (
              <select
                aria-label={t("textFont")}
                value={selectedItem?.ff ?? "sans"}
                onChange={(e) => updateSelected({ ff: e.target.value })}
                style={{
                  font: "inherit",
                  color: "var(--ink)",
                  background: "var(--board)",
                  border: "1px solid var(--line)",
                  borderRadius: 6,
                  padding: "6px 8px",
                }}
              >
                {Object.entries(FONTS).map(([key, font]) => (
                  <option key={key} value={key}>
                    {t(font.label)}
                  </option>
                ))}
              </select>
            )}
            {selIsGroup && (
              <button
                onClick={renameSelectedGroup}
                title={t("renameGroup")}
                aria-label={t("renameGroup")}
                style={iconBtn}
              >
                <Pencil size={ICON} />
              </button>
            )}
            <input
              type="color"
              aria-label={selIsGroup ? t("groupColor") : t("textColor")}
              title={selIsGroup ? t("groupColor") : t("textColor")}
              value={
                selectedItem?.color ??
                (getComputedStyle(document.documentElement)
                  .getPropertyValue(selIsGroup ? "--accent" : "--ink")
                  .trim() ||
                  (selIsGroup ? "#2f6fed" : "#000000"))
              }
              onChange={(e) => updateSelected({ color: e.target.value })}
              style={{ width: 36, height: 32, padding: 2, cursor: "pointer" }}
            />
            {selectedItem?.color && (
              <button onClick={() => updateSelected({ color: undefined })}>
                {t("themeColor")}
              </button>
            )}
          </>
        )}
        <button
          disabled={!canUndo}
          onClick={undo}
          title={t("undo")}
          aria-label={t("undo")}
          style={iconBtn}
        >
          <Undo2 size={ICON} />
        </button>
        <button
          disabled={!canRedo}
          onClick={redo}
          title={t("redo")}
          aria-label={t("redo")}
          style={iconBtn}
        >
          <Redo2 size={ICON} />
        </button>
        <button
          disabled={!pan.x && !pan.y && scale === 1}
          onClick={resetView}
          title={t("resetView")}
          aria-label={t("resetView")}
          style={iconBtn}
        >
          <Maximize size={ICON} />
          {scale !== 1 && `${Math.round(scale * 100)}%`}
        </button>
        <button
          disabled={!items.length}
          onClick={() => exportPng(items)}
          title={t("exportPng")}
          aria-label={t("exportPng")}
          style={iconBtn}
        >
          <Download size={ICON} />
        </button>
        {hasSelection && (
          <>
            <button
              onClick={exportSelected}
              title={t("exportSelected")}
              aria-label={t("exportSelected")}
              style={iconBtn}
            >
              <ImageDown size={ICON} />
            </button>
            <button
              onClick={removeSelected}
              title={selIsGroup ? t("ungroup") : t("deleteSelected")}
              aria-label={selIsGroup ? t("ungroup") : t("deleteSelected")}
              style={iconBtn}
            >
              <Trash2 size={ICON} />
            </button>
          </>
        )}
        <button
          disabled={!items.length}
          onClick={clearAll}
          title={t("clearBoard")}
          aria-label={t("clearBoard")}
          style={iconBtn}
        >
          <Trash size={ICON} />
          {confirmClear && t("clearConfirm")}
        </button>
        <select
          className="language-picker"
          aria-label={t("language")}
          value={language}
          onChange={(e) => setLanguage(e.target.value as Language)}
        >
          <option value="en">English</option>
          <option value="pt">Português</option>
          <option value="es">Español</option>
        </select>
      </div>
    </div>
  );
}
