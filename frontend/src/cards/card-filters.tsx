import { CheckIcon } from "@memocards/design-system/icons";
import { ArrowUpDown, CircleDot, Layers, Search, Tag as TagIcon } from "lucide-react";
import { FilterMenu } from "../design-system";
import type { SideTemplate, Tag } from "../shared/types";
import { CardColumnsMenu } from "./card-columns-menu";

type SortField = "created_at" | "last_review";
type SortDir = "asc" | "desc";
type SideFilter = "filled" | "empty";

interface CardFiltersProps {
  deckId: string;
  search: string;
  selectedStatuses: string[];
  selectedTagIds: string[];
  sideFilters: Record<number, SideFilter>;
  sortDir: SortDir;
  sortField: SortField;
  tags: Tag[];
  templates: SideTemplate[];
  onSearchChange: (value: string) => void;
  onSelectedStatusesChange: (value: string[]) => void;
  onSelectedTagIdsChange: (value: string[]) => void;
  onSideFiltersChange: (value: Record<number, SideFilter>) => void;
  onSortChange: (field: SortField, dir: SortDir) => void;
}

const sortGroups: Array<{ field: SortField; label: string }> = [
  { field: "created_at", label: "Creation" },
  { field: "last_review", label: "Revision" }
];

const sortDirs: Array<{ dir: SortDir; label: string }> = [
  { dir: "desc", label: "Plus recente" },
  { dir: "asc", label: "Plus ancienne" }
];

const statusOptions = [
  ["new", "Nouvelle"],
  ["learning", "En apprentissage"],
  ["known", "Acquise"]
] as const;

const sideFilterOptions: Array<{ label: string; value: SideFilter | undefined }> = [
  { label: "Toutes", value: undefined },
  { label: "Remplie", value: "filled" },
  { label: "Vide", value: "empty" }
];

const DEFAULT_SORT_FIELD: SortField = "created_at";
const DEFAULT_SORT_DIR: SortDir = "desc";

function toggle(values: string[], value: string, checked: boolean) {
  return checked ? [...values, value] : values.filter((item) => item !== value);
}

export function CardFilters({
  deckId,
  search,
  selectedStatuses,
  selectedTagIds,
  sideFilters,
  sortDir,
  sortField,
  tags,
  templates,
  onSearchChange,
  onSelectedStatusesChange,
  onSelectedTagIdsChange,
  onSideFiltersChange,
  onSortChange
}: CardFiltersProps) {
  const sideFilterCount = Object.keys(sideFilters).length;
  const hasActiveFilters =
    selectedTagIds.length > 0 || selectedStatuses.length > 0 || sideFilterCount > 0;
  const isDefaultSort = sortField === DEFAULT_SORT_FIELD && sortDir === DEFAULT_SORT_DIR;
  const sortTitle = `Tri : ${
    sortGroups.find((group) => group.field === sortField)?.label.toLowerCase() ?? ""
  } ${sortDir === "desc" ? "recente" : "ancienne"}`;

  const clearFilters = () => {
    onSelectedTagIdsChange([]);
    onSelectedStatusesChange([]);
    onSideFiltersChange({});
  };

  return (
    <div className="table-toolbar">
      <label className="search-box">
        <Search size={14} />
        <input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Rechercher..."
        />
      </label>

      <FilterMenu count={selectedTagIds.length} icon={<TagIcon size={14} />} label="Tags">
        <div className="filter-panel" role="menu">
          {tags.length === 0 ? (
            <p className="filter-empty">Aucun tag</p>
          ) : (
            tags.map((tag) => (
              <label className="check-row" key={tag.id}>
                <input
                  type="checkbox"
                  checked={selectedTagIds.includes(tag.id)}
                  onChange={(event) =>
                    onSelectedTagIdsChange(toggle(selectedTagIds, tag.id, event.target.checked))
                  }
                />
                <span>{tag.name}</span>
              </label>
            ))
          )}
          {selectedTagIds.length > 0 && (
            <div className="menu-footer">
              <span>
                {selectedTagIds.length} selectionne{selectedTagIds.length > 1 ? "s" : ""}
              </span>
              <button onClick={() => onSelectedTagIdsChange([])} type="button">
                Effacer
              </button>
            </div>
          )}
        </div>
      </FilterMenu>

      <FilterMenu
        count={selectedStatuses.length}
        icon={<CircleDot size={14} />}
        label="Statut"
      >
        <div className="filter-panel" role="menu">
          {statusOptions.map(([value, label]) => (
            <label className="check-row" key={value}>
              <input
                type="checkbox"
                checked={selectedStatuses.includes(value)}
                onChange={(event) =>
                  onSelectedStatusesChange(toggle(selectedStatuses, value, event.target.checked))
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </FilterMenu>

      <FilterMenu count={sideFilterCount} icon={<Layers size={14} />} label="Faces" wide>
        <div className="filter-panel" role="menu">
          {templates.map((template) => (
            <div className="side-filter-row" key={template.id}>
              <span>{template.label}</span>
              <div className="segmented" role="radiogroup" aria-label={template.label}>
                {sideFilterOptions.map((option) => (
                  <button
                    aria-checked={sideFilters[template.position] === option.value}
                    key={option.label}
                    onClick={() => {
                      const next = { ...sideFilters };
                      if (option.value) {
                        next[template.position] = option.value;
                      } else {
                        delete next[template.position];
                      }
                      onSideFiltersChange(next);
                    }}
                    role="radio"
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </FilterMenu>

      {hasActiveFilters && (
        <button className="clear-filters" onClick={clearFilters} type="button">
          Effacer les filtres
        </button>
      )}

      <div className="table-toolbar-end">
        <FilterMenu
          align="right"
          icon={<ArrowUpDown />}
          indicator={!isDefaultSort}
          label="Trier"
          title={sortTitle}
          variant="icon"
        >
          <div className="filter-panel" role="menu">
            {sortGroups.map((group) => (
              <div className="menu-group" key={group.field}>
                <p className="menu-heading">{group.label}</p>
                {sortDirs.map((option) => {
                  const selected = group.field === sortField && option.dir === sortDir;

                  return (
                    <button
                      aria-checked={selected}
                      className={selected ? "option-row selected" : "option-row"}
                      data-close-menu
                      key={option.dir}
                      onClick={() => onSortChange(group.field, option.dir)}
                      role="menuitemradio"
                      type="button"
                    >
                      <span>{option.label}</span>
                      {selected && <CheckIcon className="dropdown-check" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </FilterMenu>

        <CardColumnsMenu deckId={deckId} templates={templates} />
      </div>
    </div>
  );
}
