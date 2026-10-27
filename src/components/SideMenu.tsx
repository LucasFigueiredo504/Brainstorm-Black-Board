import { FileDown, FileUp, Pencil, Trash2 } from "lucide-react";
import type { SideMenuProps } from "../types";

const ICON = 18;
const iconBtn = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  padding: "6px 9px",
} as const;
const actBtn = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
} as const;

export default function SideMenu({
  open,
  boards,
  currentId,
  t,
  importInput,
  importBoard,
  newBoard,
  editing,
  setEditing,
  commitRename,
  skipRename,
  openBoard,
  exportBoard,
  deleteBoard,
  confirmDelete,
  dragBoard,
  setDragBoard,
  dropMark,
  setDropMark,
  reorderBoards,
  endBoardDrag,
}: SideMenuProps) {
  return (
    <aside
      className={"side" + (open ? "" : " closed")}
      aria-label={t("boards")}
    >
      <div
        className="side-in"
        style={{ display: "flex", flexDirection: "column" }}
      >
        <input
          ref={importInput}
          type="file"
          accept=".BlackBoard,.json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) importBoard(file);
            e.target.value = "";
          }}
        />
        <div style={{ display: "flex", gap: 6 }}>
          <button
            className="primary"
            onClick={newBoard}
            style={{ flex: 1, minWidth: 0 }}
          >
            {t("newBoard")}
          </button>
          <button
            onClick={() => importInput.current?.click()}
            title={t("importBoard")}
            aria-label={t("importBoard")}
            style={iconBtn}
          >
            <FileUp size={ICON} />
          </button>
        </div>
        <ul>
          {boards.map((board) => (
            <li
              key={board.id}
              className={
                "row" +
                (board.id === currentId ? " active" : "") +
                (dragBoard === board.id ? " dragging" : "") +
                (dropMark?.id === board.id
                  ? dropMark.after
                    ? " drop-after"
                    : " drop-before"
                  : "")
              }
              draggable={editing !== board.id}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", board.id);
                setDragBoard(board.id);
              }}
              onDragOver={(e) => {
                if (!dragBoard) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const after = e.clientY > rect.top + rect.height / 2;
                setDropMark((mark) =>
                  mark && mark.id === board.id && mark.after === after
                    ? mark
                    : { id: board.id, after },
                );
              }}
              onDrop={(e) => {
                if (!dragBoard) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                reorderBoards(
                  dragBoard,
                  board.id,
                  e.clientY > rect.top + rect.height / 2,
                );
                endBoardDrag();
              }}
              onDragEnd={endBoardDrag}
            >
              {editing === board.id ? (
                <input
                  className="rename"
                  autoFocus
                  defaultValue={board.name}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => commitRename(board.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      skipRename.current = true;
                      e.currentTarget.blur();
                    }
                  }}
                />
              ) : (
                <button
                  className="name"
                  onClick={() => openBoard(board.id)}
                  onDoubleClick={() => setEditing(board.id)}
                >
                  {board.name}
                </button>
              )}
              <span className="acts">
                <button
                  onClick={() => setEditing(board.id)}
                  title={t("rename")}
                  aria-label={t("rename")}
                  style={actBtn}
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => exportBoard(board.id)}
                  title={t("exportBoard")}
                  aria-label={t("exportBoard")}
                  style={actBtn}
                >
                  <FileDown size={15} />
                </button>
                <button
                  onClick={() => deleteBoard(board.id)}
                  title={t("delete")}
                  aria-label={t("delete")}
                  style={actBtn}
                >
                  <Trash2 size={15} />
                  {confirmDelete === board.id && t("confirmDelete")}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="status side-footer">
          {t("developedBy")}{" "}
          <a
            href="https://next-frontend-portifolio.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent)" }}
          >
            Lucas Figueiredo
          </a>
          <br />
          <a
            href="https://ko-fi.com/lucasfigueiredo"
            target="_blank"
            rel="noopener noreferrer"
            className="support-link"
          >
            {t("supportProject")}
          </a>
        </div>
      </div>
    </aside>
  );
}
