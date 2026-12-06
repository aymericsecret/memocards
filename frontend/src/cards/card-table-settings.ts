import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../shared/api";
import type { SideTemplate } from "../shared/types";

export interface TableColumnSetting {
  width?: number;
  hidden?: boolean;
}

export type TableColumnSettings = Record<string, TableColumnSetting>;

export interface TableColumn {
  key: string;
  label: string;
  /** Only shown on wide screens (hidden by CSS on mobile). */
  desktopOnly: boolean;
  /** Width used when the user hasn't resized the column. Undefined = share remaining space. */
  defaultWidth?: number;
  template?: SideTemplate;
}

export const MIN_COLUMN_WIDTH = 80;
export const MAX_COLUMN_WIDTH = 1200;

export const sideColumnKey = (position: number) => `side:${position}`;

export function buildTableColumns(templates: SideTemplate[]): TableColumn[] {
  return [
    ...templates.map((template) => ({
      key: sideColumnKey(template.position),
      label: template.label,
      desktopOnly: false,
      template
    })),
    { key: "tags", label: "Tags", desktopOnly: true, defaultWidth: 220 },
    { key: "lastReview", label: "Derniere revision", desktopOnly: true, defaultWidth: 180 }
  ];
}

const tableSettingsKey = (deckId: string) => ["deckTableSettings", deckId] as const;

export function useDeckTableSettingsQuery(deckId: string) {
  return useQuery({
    queryKey: tableSettingsKey(deckId),
    queryFn: async () => {
      const data = await api<{ columns: TableColumnSettings }>(
        `/decks/${deckId}/table-settings`
      );
      return data.columns;
    }
  });
}

/** Saves the whole column map. Applied optimistically so resizing feels instant. */
export function useSaveDeckTableSettingsMutation(deckId: string) {
  const queryClient = useQueryClient();
  const queryKey = tableSettingsKey(deckId);

  return useMutation({
    mutationFn: (columns: TableColumnSettings) =>
      api<{ columns: TableColumnSettings }>(`/decks/${deckId}/table-settings`, {
        method: "PUT",
        body: JSON.stringify({ columns })
      }),
    onMutate: async (columns) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TableColumnSettings>(queryKey);
      queryClient.setQueryData(queryKey, columns);
      return { previous };
    },
    onError: (_error, _columns, context) => {
      queryClient.setQueryData(queryKey, context?.previous ?? {});
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data.columns);
    }
  });
}

/** Drops empty entries so the stored JSON stays small. */
export function updateColumnSetting(
  columns: TableColumnSettings,
  key: string,
  patch: TableColumnSetting
): TableColumnSettings {
  const merged = { ...columns[key], ...patch };
  const next = { ...columns };
  const cleaned: TableColumnSetting = {};
  if (merged.width !== undefined) cleaned.width = merged.width;
  if (merged.hidden) cleaned.hidden = true;

  if (Object.keys(cleaned).length === 0) delete next[key];
  else next[key] = cleaned;

  return next;
}
