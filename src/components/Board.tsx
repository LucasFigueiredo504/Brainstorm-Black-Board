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
  drawMode,
  spacePan,
  isPanning,
  penColor,
  strokePreview,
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
  const strokePath = (points: { x: number; y: number }[]) => {
    if (!points.length) return "";
    const first = points[0];
    const rest =
      points.length === 1
        ? [{ x: first.x + 0.01, y: first.y }]
        : points.slice(1);
    return `M ${first.x} ${first.y} ` +
      rest.map((point) => `L ${point.x} ${point.y}`).join(" ");
  };

  return (
    <div
      ref={scroller}
      className={
        "viewport" +
        (over ? " over" : "") +
        (drawMode ? " drawing" : "") +
        (isPanning ? " panning" : "")
      }
      style={{
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        backgroundSize: `${28 * scale}px ${28 * scale}px`,
        cursor: isPanning
          ? "grabbing"
          : spacePan
            ? "grab"
            : drawMode || textMode || groupMode
              ? "crosshair"
              : "default",
      }}
      tabIndex={-1}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onContextMenu={(event) => event.preventDefault()}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onPointerDown={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        startPan(event);
      }}
      onPointerMove={movePan}
      onPointerUp={endPan}
      onPointerCancel={endPan}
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
          const isDrawing = item.type === "drawing";
          const groupColor = item.color ?? "var(--accent)";
          return (
            <div
              key={item.id}
              data-id={item.id}
              className={
                "item" +
                (isDrawing ? " drawing-item" : "") +
                (sel === item.id ? " sel" : "")
              }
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
              {isDrawing ? (
                <svg
                  width="100%"
                  height="100%"
                  viewBox={`0 0 ${item.w} ${item.h}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {item.strokes?.map((stroke, index) => (
                    <path
                      key={index}
                      d={strokePath(stroke.points)}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                </svg>
              ) : isGroup ? (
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
        {strokePreview && strokePreview.points.length > 0 && (() => {
          const points = strokePreview.points;
          const minX = Math.min(...points.map((point) => point.x)) - strokePreview.width / 2;
          const minY = Math.min(...points.map((point) => point.y)) - strokePreview.width / 2;
          const width = Math.max(1, Math.max(...points.map((point) => point.x)) - minX + strokePreview.width / 2);
          const height = Math.max(1, Math.max(...points.map((point) => point.y)) - minY + strokePreview.width / 2);
          const localPoints = points.map((point) => ({
            x: point.x - minX,
            y: point.y - minY,
          }));
          const path = strokePath(localPoints);
          return (
            <svg
              aria-hidden="true"
              style={{
                position: "absolute",
                left: minX,
                top: minY,
                width,
                height,
                overflow: "visible",
                pointerEvents: "none",
                zIndex: 100001,
              }}
              viewBox={`0 0 ${width} ${height}`}
            >
              {drawMode === "eraser" ? (
                <circle
                  cx={localPoints[localPoints.length - 1].x}
                  cy={localPoints[localPoints.length - 1].y}
                  r={strokePreview.width / 2}
                  fill="color-mix(in srgb, var(--board) 70%, transparent)"
                  stroke="var(--ink)"
                  strokeDasharray="3 2"
                />
              ) : (
                <path
                  d={path}
                  fill="none"
                  stroke={strokePreview.color || penColor}
                  strokeWidth={strokePreview.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          );
        })()}
      </div>
    </div>
  );
}
