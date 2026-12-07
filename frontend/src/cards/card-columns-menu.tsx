import { EyeOff } from "lucide-react";
import { FilterMenu } from "../design-system";
import type { SideTemplate } from "../shared/types";
import {
  buildTableColumns,
  updateColumnSetting,
  useDeckTableSettingsQuery,
  useSaveDeckTableSettingsMutation
} from "./card-table-settings";

interface CardColumnsMenuProps {
  deckId: string;
  templates: SideTemplate[];
}

export function CardColumnsMenu({ deckId, templates }: CardColumnsMenuProps) {
  const settingsQuery = useDeckTableSettingsQuery(deckId);
  const saveSettings = useSaveDeckTableSettingsMutation(deckId);
  const settings = settingsQuery.data ?? {};
  const columns = buildTableColumns(templates);
  const visibleSideCount = columns.filter(
    (column) => column.template && !settings[column.key]?.hidden
  ).length;
  const hiddenCount = columns.filter((column) => settings[column.key]?.hidden).length;
  const hasCustomWidths = columns.some((column) => settings[column.key]?.width !== undefined);

  const resetWidths = () => {
    let next = settings;
    for (const column of columns)
      next = updateColumnSetting(next, column.key, { width: undefined });
    saveSettings.mutate(next);
  };

  return (
    <FilterMenu
      align="right"
      count={hiddenCount}
      icon={<EyeOff />}
      label="Champs visibles"
      title={
        hiddenCount > 0
          ? `${hiddenCount} champ${hiddenCount > 1 ? "s" : ""} masque${hiddenCount > 1 ? "s" : ""}`
          : "Champs visibles"
      }
      variant="icon"
    >
      <div className="filter-panel" role="menu">
        {columns.map((column) => {
          const visible = !settings[column.key]?.hidden;
          // At least one card side must stay visible, otherwise the table has nothing to edit.
          const locked = Boolean(column.template) && visible && visibleSideCount <= 1;

          return (
            <label
              className={locked ? "check-row disabled" : "check-row"}
              key={column.key}
              title={locked ? "Au moins une face doit rester visible" : undefined}
            >
              <input
                checked={visible}
                disabled={locked || settingsQuery.isLoading}
                onChange={() =>
                  saveSettings.mutate(
                    updateColumnSetting(settings, column.key, { hidden: visible })
                  )
                }
                type="checkbox"
              />
              <span>{column.label}</span>
            </label>
          );
        })}
        {hasCustomWidths && (
          <div className="menu-footer">
            <span />
            <button onClick={resetWidths} type="button">
              Reinitialiser les largeurs
            </button>
          </div>
        )}
      </div>
    </FilterMenu>
  );
}
