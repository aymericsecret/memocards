import {
  BookOpen,
  ChevronRight,
  House,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Settings,
  Star,
  TableIcon,
  X
} from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useCreateDeckMutation, useDecksQuery } from "../deck/deck-queries";
import { NewDeckModal } from "../deck/new-deck-modal";
import { navigate, reviewPath, type Route } from "../shared/navigation";
import type { DeckSummary } from "../shared/types";

const COLLAPSED_KEY = "memocards:sidebar-collapsed";
const OPEN_DECKS_KEY = "memocards:sidebar-open-decks";
const MOBILE_QUERY = "(max-width: 720px), (max-height: 500px) and (pointer: coarse)";

const deckHues = [355, 210, 150, 260, 30, 185, 320, 95];

function deckColor(deckId: string) {
  let hash = 0;
  for (const char of deckId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return `hsl(${deckHues[Math.abs(hash) % deckHues.length]} 60% 55%)`;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable (private mode, quota): the sidebar still works, it just won't remember.
  }
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

const SidebarContext = createContext<{ openSidebar: () => void }>({ openSidebar: () => {} });

/** Opens the navigation on mobile, where the sidebar is hidden. Hidden on desktop. */
export function SidebarToggle() {
  const { openSidebar } = useContext(SidebarContext);

  return (
    <button
      aria-label="Ouvrir le menu"
      className="sidebar-mobile-toggle"
      onClick={openSidebar}
      title="Ouvrir le menu"
      type="button"
    >
      <Menu size={18} />
    </button>
  );
}

/** Navigates unless already on `path`, so clicking the current page doesn't push a duplicate entry. */
function go(path: string) {
  if (window.location.pathname !== path) navigate(path);
}

const totalDue = (deck: DeckSummary) =>
  deck.reviewTypes.reduce((sum, reviewType) => sum + reviewType.dueCount, 0);

function DueCount({ count }: { count: number }) {
  return <span className={count > 0 ? "sidebar-count due" : "sidebar-count"}>{count}</span>;
}

export function AppLayout({ route, children }: { route: Route; children: ReactNode }) {
  const isMobile = useIsMobile();
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => readStorage(COLLAPSED_KEY, false));
  // On mobile the sidebar is either hidden or open full-size as an overlay, never a rail.
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = isMobile ? false : desktopCollapsed;
  const [openDeckIds, setOpenDeckIds] = useState<string[]>(() => readStorage(OPEN_DECKS_KEY, []));
  const [creating, setCreating] = useState(false);
  const decksQuery = useDecksQuery();
  const createDeckMutation = useCreateDeckMutation();
  const decks = decksQuery.data ?? [];

  const activeDeckId = route.name === "deck" ? route.deckId : null;
  const activeReviewTypeId = route.name === "review" ? route.reviewTypeId : null;
  const activeReviewDeckId = activeReviewTypeId
    ? (decks.find((deck) => deck.reviewTypes.some((rt) => rt.id === activeReviewTypeId))?.id ??
      null)
    : null;
  const currentDeckId = activeDeckId ?? activeReviewDeckId;

  // Always reveal the deck the user is currently in.
  useEffect(() => {
    if (!currentDeckId) return;
    setOpenDeckIds((previous) =>
      previous.includes(currentDeckId) ? previous : [...previous, currentDeckId]
    );
  }, [currentDeckId]);

  useEffect(() => writeStorage(OPEN_DECKS_KEY, openDeckIds), [openDeckIds]);

  useEffect(() => writeStorage(COLLAPSED_KEY, desktopCollapsed), [desktopCollapsed]);

  // Close the mobile overlay whenever the page changes or the viewport grows.
  useEffect(() => setMobileOpen(false), [route, isMobile]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const toggleDeck = (deckId: string) =>
    setOpenDeckIds((previous) =>
      previous.includes(deckId) ? previous.filter((id) => id !== deckId) : [...previous, deckId]
    );

  const sidebar = (
    <aside className={collapsed ? "sidebar collapsed" : "sidebar"}>
      <div className="sidebar-brand">
        {!collapsed && (
          <button className="sidebar-brand-link" onClick={() => go("/")} type="button">
            <span className="brand-icon sidebar-logo">
              <BookOpen size={15} />
            </span>
            <span>Memora</span>
          </button>
        )}
        {isMobile ? (
          <button
            aria-label="Fermer le menu"
            className="sidebar-icon-button"
            onClick={() => setMobileOpen(false)}
            title="Fermer le menu"
            type="button"
          >
            <X size={18} />
          </button>
        ) : (
          <button
            aria-label={collapsed ? "Deplier le menu" : "Replier le menu"}
            className="sidebar-icon-button"
            onClick={() => setDesktopCollapsed((value) => !value)}
            title={collapsed ? "Deplier le menu" : "Replier le menu"}
            type="button"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        )}
      </div>

      {collapsed ? (
        <nav className="sidebar-rail" aria-label="Paquets">
          {decks.map((deck) => {
            const due = totalDue(deck);
            return (
              <button
                aria-label={`Ouvrir ${deck.name}`}
                className={
                  deck.id === currentDeckId ? "sidebar-deck-chip active" : "sidebar-deck-chip"
                }
                key={deck.id}
                onClick={() => go(`/deck/${deck.id}`)}
                style={{ background: deckColor(deck.id) }}
                title={deck.name}
                type="button"
              >
                {deck.name.trim().charAt(0).toUpperCase() || "?"}
                {due > 0 && <span className="sidebar-chip-badge">{due > 99 ? "99+" : due}</span>}
              </button>
            );
          })}
          <button
            aria-label="Nouveau paquet"
            className="sidebar-deck-chip add"
            onClick={() => setCreating(true)}
            title="Nouveau paquet"
            type="button"
          >
            <Plus size={16} />
          </button>
        </nav>
      ) : (
        <nav className="sidebar-nav" aria-label="Paquets">
          <button
            className={route.name === "dashboard" ? "sidebar-row active" : "sidebar-row"}
            onClick={() => go("/")}
            type="button"
          >
            <House size={16} />
            <span className="sidebar-label">Mes paquets</span>
          </button>

          <div className="sidebar-section">Paquets</div>

          {decksQuery.isLoading && <p className="sidebar-empty">Chargement...</p>}

          {decks.map((deck) => {
            const isOpen = openDeckIds.includes(deck.id);
            return (
              <div className={isOpen ? "sidebar-deck open" : "sidebar-deck"} key={deck.id}>
                <div
                  className={
                    deck.id === activeDeckId ? "sidebar-row deck active" : "sidebar-row deck"
                  }
                >
                  <button
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Replier ${deck.name}` : `Deplier ${deck.name}`}
                    className="sidebar-chevron"
                    onClick={() => toggleDeck(deck.id)}
                    type="button"
                  >
                    <ChevronRight size={15} />
                  </button>
                  <button
                    className="sidebar-deck-link"
                    onClick={() => go(`/deck/${deck.id}`)}
                    title={`Ouvrir ${deck.name}`}
                    type="button"
                  >
                    <span className="sidebar-dot" style={{ background: deckColor(deck.id) }} />
                    <span className="sidebar-label">{deck.name}</span>
                    {isOpen ? (
                      <TableIcon className="sidebar-quick-table" size={14} />
                    ) : (
                      <DueCount count={totalDue(deck)} />
                    )}
                  </button>
                </div>

                {isOpen && (
                  <div className="sidebar-children">
                    <button
                      className={
                        deck.id === activeDeckId ? "sidebar-row sub active" : "sidebar-row sub"
                      }
                      onClick={() => go(`/deck/${deck.id}`)}
                      type="button"
                    >
                      <TableIcon size={14} />
                      <span className="sidebar-label">Cartes</span>
                      <span className="sidebar-count">{deck.stats.totalCards}</span>
                    </button>
                    {deck.reviewTypes.map((reviewType) => (
                      <button
                        className={
                          reviewType.id === activeReviewTypeId
                            ? "sidebar-row sub active"
                            : "sidebar-row sub"
                        }
                        key={reviewType.id}
                        onClick={() => go(reviewPath(deck.id, reviewType.id))}
                        type="button"
                      >
                        <Play size={13} />
                        <span className="sidebar-label">{reviewType.name}</span>
                        {reviewType.isFavorite && (
                          <Star className="default-star" fill="currentColor" size={12} />
                        )}
                        <DueCount count={reviewType.dueCount} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <button className="sidebar-row muted" onClick={() => setCreating(true)} type="button">
            <Plus size={16} />
            <span className="sidebar-label">Nouveau paquet</span>
          </button>
        </nav>
      )}

      <div className="sidebar-footer">
        <button
          aria-label="Reglages du compte"
          className={route.name === "account" ? "sidebar-row active" : "sidebar-row"}
          onClick={() => go("/account")}
          title="Reglages du compte"
          type="button"
        >
          <Settings size={16} />
          {!collapsed && <span className="sidebar-label">Compte</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <SidebarContext.Provider value={{ openSidebar: () => setMobileOpen(true) }}>
      <div className="app-layout">
        {(!isMobile || mobileOpen) && sidebar}
        {isMobile && mobileOpen && (
          <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />
        )}
        <div className="app-layout-content">{children}</div>
        {creating && (
          <NewDeckModal
            onClose={() => setCreating(false)}
            onCreate={(input) => {
              createDeckMutation.mutate(input, {
                onSuccess: () => setCreating(false)
              });
            }}
          />
        )}
      </div>
    </SidebarContext.Provider>
  );
}
