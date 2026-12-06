import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import styled, { css } from "styled-components";

const dropdownOpenEvent = "memocards:dropdown-open";

type FilterMenuVariant = "filter" | "icon";

interface FilterMenuProps {
  align?: "left" | "right";
  children: ReactNode;
  /** Number of active values. A filter trigger shows it as a badge, an icon trigger as plain text. */
  count?: number;
  icon?: ReactNode;
  /** Icon variant only: shows a dot when the menu holds a non-default value without a count. */
  indicator?: boolean;
  label: string;
  /** Icon variant only: accessible name and tooltip, defaults to `label`. */
  title?: string;
  variant?: FilterMenuVariant;
  wide?: boolean;
}

export function FilterMenu({
  align = "left",
  children,
  count = 0,
  icon,
  indicator = false,
  label,
  title,
  variant = "filter",
  wide = false
}: FilterMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onOtherDropdownOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(dropdownOpenEvent, onOtherDropdownOpen);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(dropdownOpenEvent, onOtherDropdownOpen);
    };
  }, [id, isOpen]);

  const toggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      window.dispatchEvent(new CustomEvent(dropdownOpenEvent, { detail: id }));
    }
  };

  const active = count > 0;
  const accessibleName = title ?? label;

  return (
    <Root
      $align={align}
      $variant={variant}
      $wide={wide}
      className="filter-menu"
      ref={ref}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("[data-close-menu]")) {
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      {variant === "icon" ? (
        <IconTrigger
          $hasCount={active}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label={accessibleName}
          data-active={active || indicator || undefined}
          onClick={toggle}
          ref={triggerRef}
          title={isOpen ? undefined : accessibleName}
          type="button"
        >
          {icon}
          {active && <span>{count}</span>}
          {indicator && !active && <Pip aria-hidden="true" />}
        </IconTrigger>
      ) : (
        <Trigger
          aria-expanded={isOpen}
          aria-haspopup="menu"
          data-active={active || undefined}
          onClick={toggle}
          ref={triggerRef}
          type="button"
        >
          {icon}
          <span>{label}</span>
          {active && (
            <Badge aria-label={`${count} actif${count > 1 ? "s" : ""}`}>{count}</Badge>
          )}
          <ChevronDown aria-hidden="true" className="filter-menu-chevron" size={14} />
        </Trigger>
      )}
      {isOpen && children}
    </Root>
  );
}

const Root = styled.div<{
  $align: "left" | "right";
  $variant: FilterMenuVariant;
  $wide: boolean;
}>`
  position: relative;

  .filter-panel {
    position: absolute;
    top: calc(100% + 6px);
    ${({ $align }) => ($align === "right" ? "right: 0;" : "left: 0;")}
    z-index: 25;
    min-width: 232px;
    width: max-content;
    max-width: ${({ $wide }) =>
      $wide ? "min(420px, calc(100vw - 32px))" : "min(320px, calc(100vw - 32px))"};
    max-height: min(420px, calc(100dvh - 160px));
    overflow-y: auto;
    display: grid;
    gap: 1px;
    padding: 4px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: ${({ theme }) => theme.radii.popover};
    background: ${({ theme }) => theme.colors.popover};
    box-shadow: ${({ theme }) => theme.shadows.popover};
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    ${({ $variant }) =>
      $variant === "filter" &&
      css`
        flex: 1 1 calc(33% - 6px);
      `}

    /* Full-width sheet under the trigger so no panel runs off the screen edge. */
    .filter-panel {
      position: fixed;
      top: auto;
      right: 16px;
      left: 16px;
      width: auto;
      min-width: 0;
      max-width: none;
      margin-top: 6px;
    }
  }
`;

const triggerBase = css`
  position: relative;
  height: ${({ theme }) => theme.sizes.controlSm};
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: ${({ theme }) => theme.fontSizes.control};
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;

  svg {
    flex: 0 0 auto;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent};
    outline-offset: 2px;
  }
`;

const Trigger = styled.button`
  ${triggerBase}
  border: 1px dashed ${({ theme }) => theme.colors.borderStrong};
  padding: 0 10px 0 12px;
  color: ${({ theme }) => theme.colors.mutedForeground};
  background: transparent;

  &:hover,
  &[aria-expanded="true"] {
    color: ${({ theme }) => theme.colors.foreground};
    background: ${({ theme }) => theme.colors.muted};
  }

  &[data-active] {
    border-style: solid;
    border-color: ${({ theme }) => theme.colors.accentBorder};
    color: ${({ theme }) => theme.colors.foreground};
    background: ${({ theme }) => theme.colors.accentSoft};
  }

  .filter-menu-chevron {
    color: ${({ theme }) => theme.colors.mutedForeground};
    transition: transform 120ms ease;
  }

  &[aria-expanded="true"] .filter-menu-chevron {
    transform: rotate(180deg);
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.mobile}) {
    width: 100%;

    .filter-menu-chevron {
      margin-left: auto;
    }
  }
`;

const Badge = styled.span`
  min-width: 18px;
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: 0 6px;
  color: ${({ theme }) => theme.colors.accentForeground};
  background: ${({ theme }) => theme.colors.accent};
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
`;

const IconTrigger = styled.button<{ $hasCount: boolean }>`
  ${triggerBase}
  justify-content: center;
  min-width: ${({ theme }) => theme.sizes.controlSm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  padding: ${({ $hasCount }) => ($hasCount ? "0 12px 0 10px" : "0")};
  color: ${({ theme }) => theme.colors.mutedForeground};
  background: ${({ theme }) => theme.colors.card};
  font-weight: 600;
  font-variant-numeric: tabular-nums;

  svg {
    width: 16px;
    height: 16px;
  }

  &:hover,
  &[aria-expanded="true"],
  &[data-active] {
    border-color: ${({ theme }) => theme.colors.borderStrong};
    color: ${({ theme }) => theme.colors.foreground};
  }

  &:hover,
  &[aria-expanded="true"] {
    background: ${({ theme }) => theme.colors.muted};
  }
`;

const Pip = styled.span`
  position: absolute;
  top: -1px;
  right: -1px;
  width: 9px;
  height: 9px;
  border: 2px solid ${({ theme }) => theme.colors.background};
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.accent};
`;
