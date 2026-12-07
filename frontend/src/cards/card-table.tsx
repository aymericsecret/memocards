import { Eye, Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject, TextareaHTMLAttributes } from "react";
import { Button } from "../design-system";
import type { CardRow, SideTemplate, Tag } from "../shared/types";
import { CardTagPicker } from "./card-tag-picker";
import {
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  buildTableColumns,
  updateColumnSetting,
  useDeckTableSettingsQuery,
  useSaveDeckTableSettingsMutation,
  type TableColumn
} from "./card-table-settings";
import { NewCardTagSelector } from "./new-card-tag-selector";

interface CardTableProps {
  allTags: Tag[];
  cards: CardRow[];
  deckId: string;
  isFetching: boolean;
  newRow: Record<number, string>;
  newTagIds: string[];
  page: number;
  pageSize: number;
  tableRef: RefObject<HTMLDivElement | null>;
  templates: SideTemplate[];
  totalCount: number;
  onAddCard: () => void;
  onDeleteCard: (card: CardRow) => void;
  onFocusCell: (row: string, col: number) => void;
  onNewRowChange: (value: Record<number, string>) => void;
  onNewTagIdsChange: (tagIds: string[]) => void;
  onOpenCard: (cardId: string) => void;
  onPageChange: (page: number) => void;
  onUpdateCardSide: (card: CardRow, template: SideTemplate, content: string) => void;
}

function resizeTextarea(textarea: HTMLTextAreaElement) {
  textarea.style.height = "0px";
  textarea.style.height = `${textarea.scrollHeight}px`;
}

function AutoResizeTextarea({ onInput, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (textareaRef.current) resizeTextarea(textareaRef.current);
  }, [props.defaultValue, props.value]);

  return (
    <textarea
      {...props}
      onInput={(event) => {
        resizeTextarea(event.currentTarget);
        onInput?.(event);
      }}
      ref={textareaRef}
    />
  );
}

export function CardTable({
  allTags,
  cards,
  deckId,
  isFetching,
  newRow,
  newTagIds,
  page,
  pageSize,
  tableRef,
  templates,
  totalCount,
  onAddCard,
  onDeleteCard,
  onFocusCell,
  onNewRowChange,
  onNewTagIdsChange,
  onOpenCard,
  onPageChange,
  onUpdateCardSide
}: CardTableProps) {
  const firstVisibleCard = totalCount === 0 ? 0 : page * pageSize + 1;
  const lastVisibleCard = Math.min(totalCount, page * pageSize + cards.length);
  const canGoPrevious = page > 0;
  const canGoNext = (page + 1) * pageSize < totalCount;

  const settingsQuery = useDeckTableSettingsQuery(deckId);
  const saveSettings = useSaveDeckTableSettingsMutation(deckId);
  const settings = settingsQuery.data ?? {};
  const [dragging, setDragging] = useState<{ key: string; width: number } | null>(null);

  const visibleColumns = buildTableColumns(templates).filter(
    (column) => !settings[column.key]?.hidden
  );
  const visibleTemplates = visibleColumns.flatMap((column) =>
    column.template ? [column.template] : []
  );
  const showTags = visibleColumns.some((column) => column.key === "tags");
  const showLastReview = visibleColumns.some((column) => column.key === "lastReview");

  const columnWidth = (column: TableColumn) =>
    dragging?.key === column.key
      ? dragging.width
      : settings[column.key]?.width ?? column.defaultWidth;

  // Columns without a width share the leftover space; keep them from being squeezed to nothing.
  const tableMinWidth =
    visibleColumns.reduce((sum, column) => sum + (columnWidth(column) ?? 160), 0) + 86;

  const startResize = (event: ReactPointerEvent<HTMLSpanElement>, column: TableColumn) => {
    event.preventDefault();
    event.stopPropagation();
    const header = event.currentTarget.parentElement;
    if (!header) return;

    const startX = event.clientX;
    const startWidth = header.getBoundingClientRect().width;
    let latestWidth = startWidth;

    const onMove = (moveEvent: PointerEvent) => {
      latestWidth = Math.round(
        Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, startWidth + moveEvent.clientX - startX))
      );
      setDragging({ key: column.key, width: latestWidth });
    };
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.body.classList.remove("column-resizing");
      setDragging(null);
      if (Math.round(startWidth) !== latestWidth) {
        saveSettings.mutate(updateColumnSetting(settings, column.key, { width: latestWidth }));
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    document.body.classList.add("column-resizing");
  };

  const resetWidth = (column: TableColumn) => {
    if (settings[column.key]?.width === undefined) return;
    saveSettings.mutate(updateColumnSetting(settings, column.key, { width: undefined }));
  };

  return (
    <>
      <div className={cards.length === 0 ? "table-frame empty-table-frame" : "table-frame"} ref={tableRef}>
        <table
          className="resizable-table"
          style={{ "--table-min-width": `${tableMinWidth}px` } as CSSProperties}
        >
          <thead>
            <tr>
              {visibleColumns.map((column) => {
                const width = columnWidth(column);
                return (
                  <th
                    className={column.desktopOnly ? "desktop-only resizable-th" : "resizable-th"}
                    key={column.key}
                    style={width !== undefined ? { width } : undefined}
                  >
                    <span className="th-label">{column.label}</span>
                    <span
                      aria-hidden="true"
                      className={
                        dragging?.key === column.key ? "column-resizer active" : "column-resizer"
                      }
                      onDoubleClick={() => resetWidth(column)}
                      onPointerDown={(event) => startResize(event, column)}
                      title="Glisser pour redimensionner, double-clic pour reinitialiser"
                    />
                  </th>
                );
              })}
              <th className="action-col" />
            </tr>
          </thead>
          <tbody>
            <tr className="new-row">
              {visibleTemplates.map((template, index) => (
                <td key={template.id}>
                  <AutoResizeTextarea
                    data-row="__new__"
                    data-col={index}
                    rows={1}
                    value={newRow[template.position] ?? ""}
                    onChange={(event) =>
                      onNewRowChange({
                        ...newRow,
                        [template.position]: event.target.value
                      })
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                        event.preventDefault();
                        onAddCard();
                      }
                      if (event.key === "Tab") {
                        event.preventDefault();
                        const nextCol = event.shiftKey ? index - 1 : index + 1;
                        if (nextCol >= 0 && nextCol < visibleTemplates.length) {
                          onFocusCell("__new__", nextCol);
                        }
                      }
                    }}
                    placeholder={`${template.label}...`}
                  />
                </td>
              ))}
              {showTags && (
                <td className="desktop-only">
                  <NewCardTagSelector
                    allTags={allTags}
                    deckId={deckId}
                    selectedTagIds={newTagIds}
                    onSelectedTagIdsChange={onNewTagIdsChange}
                  />
                </td>
              )}
              {showLastReview && <td className="desktop-only" />}
              <td>
                <Button
                  size="icon"
                  disabled={Object.values(newRow).filter((value) => value.trim()).length < 2}
                  onClick={onAddCard}
                  aria-label="Ajouter"
                >
                  <Plus size={16} />
                </Button>
              </td>
            </tr>

            {cards.map((card) => (
              <tr key={card.id}>
                {visibleTemplates.map((template, index) => {
                  const side = card.sides.find(
                    (candidate) => candidate.position === template.position
                  );

                  return (
                    <td key={template.id}>
                      <AutoResizeTextarea
                        data-row={card.id}
                        data-col={index}
                        rows={1}
                        defaultValue={side?.content ?? ""}
                        onBlur={(event) =>
                          onUpdateCardSide(card, template, event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            event.currentTarget.blur();
                          }
                          if (event.key === "Tab") {
                            event.preventDefault();
                            const nextCol = event.shiftKey ? index - 1 : index + 1;
                            if (nextCol >= 0 && nextCol < visibleTemplates.length) {
                              onFocusCell(card.id, nextCol);
                            }
                          }
                        }}
                      />
                    </td>
                  );
                })}
                {showTags && (
                  <td className="desktop-only muted-cell">
                    <CardTagPicker
                      allTags={allTags}
                      cardId={card.id}
                      cardTags={card.tags}
                      deckId={deckId}
                    />
                  </td>
                )}
                {showLastReview && (
                  <td className="desktop-only muted-cell">
                    {card.lastReviewEffective
                      ? new Date(card.lastReviewEffective).toLocaleString("fr-FR", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "-"}
                  </td>
                )}
                <td>
                  <div className="row-actions">
                    <Button size="icon" onClick={() => onOpenCard(card.id)} aria-label="Ouvrir">
                      <Eye size={15} />
                    </Button>
                    <Button
                      className="danger"
                      size="icon"
                      onClick={() => onDeleteCard(card)}
                      aria-label="Supprimer"
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalCount === 0 && (
        <p className="empty-table-note">
          Commencez a ajouter des cartes dans le tableau ci-dessus
        </p>
      )}

      {totalCount > 0 && (
        <div className="table-pagination">
          <span>
            {firstVisibleCard}-{lastVisibleCard} sur {totalCount}
          </span>
          <div>
            <Button
              disabled={!canGoPrevious || isFetching}
              onClick={() => onPageChange(page - 1)}
              size="sm"
              variant="outline"
            >
              Precedent
            </Button>
            <Button
              disabled={!canGoNext || isFetching}
              onClick={() => onPageChange(page + 1)}
              size="sm"
              variant="outline"
            >
              Suivant
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
