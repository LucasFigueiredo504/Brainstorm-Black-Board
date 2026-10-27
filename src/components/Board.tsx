import type { BoardProps } from "../types";

export default function Board({
  items,
  sel,
  setSel,
  over,
  setOver,
  pan,
  scale,
  textMode,
  groupMode,
  draw,
  scroller,
  onDrop,
  startPan,
  movePan,
  endPan,
  startDrag,
  moveDrag,
  endDrag,
  editingText,
  setEditingText,
  editingGroup,
  setEditingGroup,
  textRef,
  groupRef,
  updateItems,
  setStatus,
  t,
  fontCss,
}: BoardProps) {
  return (
    <div
      ref={scroller}
      className={"viewport" + (over ? " over" : "")}
      style={{
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        backgroundSize: `${28 * scale}px ${28 * scale}px`,
        cursor: textMode || groupMode ? "crosshair" : "default",
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={endPan}
    >
      {!items.length && (
        <div className="empty">
          <div>
            <b>{t("dropImagesTitle")}</b>
            {t("dropImagesHelp")}
          </div>
        </div>
      )}
      <div
        className="board"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {items.map((item) => {
          const isGroup = item.type === "group";
          const groupColor = item.color ?? "var(--accent)";
          return (
            <div
              key={item.id}
              data-id={item.id}
              className={"item" + (sel === item.id ? " sel" : "")}
              style={{
                left: item.x,
                top: item.y,
                width: item.w,
                height: item.h,
                zIndex: isGroup ? 0 : item.z,
              }}
              onDoubleClick={() => {
                if (item.type === "text") setEditingText(item.id);
                if (isGroup) setEditingGroup(item.id);
              }}
              onPointerDown={(event) => startDrag(event, item, "move")}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
            >
              {isGroup ? (
                <>
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      boxSizing: "border-box",
                      border: `2px solid ${groupColor}`,
                      borderRadius: 10,
                      background: `color-mix(in srgb, ${groupColor} 8%, transparent)`,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -32,
                      width: "100%",
                      height: 28,
                    }}
                  >
                    {editingGroup === item.id ? (
                      <input
                        ref={groupRef}
                        value={item.text ?? ""}
                        placeholder={t("groupTitle")}
                        maxLength={120}
                        onChange={(event) => {
                          const value = event.target.value;
                          updateItems((previous) =>
                            previous.map((entry) =>
                              entry.id === item.id
                                ? { ...entry, text: value }
                                : entry,
                            ),
                          );
                          setStatus("saving");
                        }}
                        onBlur={() => setEditingGroup(null)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === "Escape")
                            event.currentTarget.blur();
                        }}
                        style={{
                          display: "block",
                          width: "100%",
                          height: "100%",
                          boxSizing: "border-box",
                          margin: 0,
                          padding: 0,
                          border: "none",
                          outline: "none",
                          background: "transparent",
                          color: groupColor,
                          fontFamily: fontCss(),
                          fontSize: 16,
                          fontWeight: 600,
                          userSelect: "text",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "100%",
                          color: groupColor,
                          fontFamily: fontCss(),
                          fontSize: 16,
                          fontWeight: 600,
                          lineHeight: "28px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {item.text || t("group")}
                      </div>
                    )}
                  </div>
                </>
              ) : item.type === "text" ? (
                editingText === item.id ? (
                  <textarea
                    ref={textRef}
                    value={item.text ?? ""}
                    onChange={(event) => {
                      const textarea = event.currentTarget;
                      const value = textarea.value;
                      textarea.style.height = "auto";
                      const height = textarea.scrollHeight;
                      textarea.style.height = "";
                      updateItems((previous) =>
                        previous.map((entry) =>
                          entry.id === item.id
                            ? {
                                ...entry,
                                text: value,
                                h: Math.max(
                                  Math.round((entry.fs ?? 24) * 1.3),
                                  height,
                                ),
                              }
                            : entry,
                        ),
                      );
                      setStatus("saving");
                    }}
                    onBlur={(event) => {
                      const empty = !event.currentTarget.value.trim();
                      setEditingText(null);
                      if (empty) {
                        updateItems((previous) =>
                          previous.filter((entry) => entry.id !== item.id),
                        );
                        setSel((selected) =>
                          selected === item.id ? null : selected,
                        );
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") event.currentTarget.blur();
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      height: "100%",
                      boxSizing: "border-box",
                      margin: 0,
                      padding: 0,
                      border: "none",
                      outline: "none",
                      resize: "none",
                      overflow: "hidden",
                      background: "transparent",
                      color: item.color ?? "var(--ink)",
                      fontFamily: fontCss(item.ff),
                      fontSize: item.fs ?? 24,
                      lineHeight: 1.3,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      cursor: "text",
                      userSelect: "text",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      color: item.color ?? "var(--ink)",
                      fontFamily: fontCss(item.ff),
                      fontSize: item.fs ?? 24,
                      lineHeight: 1.3,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {item.text}
                  </div>
                )
              ) : (
                <img src={item.src} alt="" draggable={false} />
              )}
              <div
                className="handle"
                onPointerDown={(event) => startDrag(event, item, "resize")}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
              />
            </div>
          );
        })}
        {draw && (
          <div
            style={{
              position: "absolute",
              left: draw.x,
              top: draw.y,
              width: draw.w,
              height: draw.h,
              boxSizing: "border-box",
              border: "2px dashed var(--accent)",
              borderRadius: 10,
              background: "color-mix(in srgb, var(--accent) 8%, transparent)",
              pointerEvents: "none",
              zIndex: 100000,
            }}
          />
        )}
      </div>
    </div>
  );
}
