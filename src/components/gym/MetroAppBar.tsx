"use client";

import { type ReactNode, useEffect, useState } from "react";

export interface AppBarButtonItem {
  id: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}

export interface AppBarMenuItem {
  id: string;
  label: string;
  detail?: string;
  onClick: () => void;
}

interface MetroAppBarProps {
  buttons: readonly AppBarButtonItem[];
  menuItems: readonly AppBarMenuItem[];
}

export function BackIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-[18px] w-[18px]"
    >
      <path
        d="M19 12H6M11.5 6.5L6 12L11.5 17.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function EditIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-[18px] w-[18px]"
    >
      <path
        d="M15.5 4.5L19.5 8.5L8.5 19.5H4.5V15.5L15.5 4.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-[18px] w-[18px]"
    >
      <path
        d="M5 12.5L9.5 17L19 7.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function ProfileIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-[18px] w-[18px]"
    >
      <circle
        cx="12"
        cy="8.5"
        r="3.5"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M5.5 19C6 15.8 8.6 14 12 14C15.4 14 18 15.8 18.5 19"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function ThemeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-[18px] w-[18px]"
    >
      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 5A7 7 0 0 1 12 19V5Z" fill="currentColor" />
    </svg>
  );
}

export function MetroAppBar({ buttons, menuItems }: MetroAppBarProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="close application bar"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-30 bg-[var(--metro-scrim)]"
        />
      )}

      <footer className="relative z-40 shrink-0 select-none bg-[var(--metro-chrome)] text-[var(--metro-fg)] pb-[env(safe-area-inset-bottom)]">
        <div className="relative flex min-h-[58px] items-start justify-center gap-7 px-14 pt-2.5 pb-2">
          {buttons.map((button) => (
            <button
              key={button.id}
              type="button"
              aria-label={button.label}
              onClick={() => {
                setIsOpen(false);
                button.onClick();
              }}
              className="metro-tilt group flex flex-col items-center gap-1.5"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[var(--metro-fg)] text-[var(--metro-fg)] transition-colors duration-140 group-active:border-[var(--metro-accent)] group-active:bg-[var(--metro-accent)] group-active:text-[var(--metro-accent-fg)]">
                {button.icon}
              </span>
              {isOpen && (
                <span className="text-[0.875rem] font-normal lowercase leading-none text-[var(--metro-fg)]">
                  {button.label}
                </span>
              )}
            </button>
          ))}

          <button
            type="button"
            aria-label="more options"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((prev) => !prev)}
            className="metro-tilt absolute top-0 right-1 flex h-[58px] w-12 items-center justify-center gap-1 text-[var(--metro-fg)]"
          >
            <span className="h-[3.5px] w-[3.5px] rounded-full bg-current" />
            <span className="h-[3.5px] w-[3.5px] rounded-full bg-current" />
            <span className="h-[3.5px] w-[3.5px] rounded-full bg-current" />
          </button>
        </div>

        <div className="metro-accordion-grid" data-open={isOpen}>
          <div className="metro-accordion-inner">
            <nav
              aria-label="application bar menu"
              className="flex flex-col border-t border-[var(--metro-divider)] px-5 pt-2 pb-4"
            >
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    item.onClick();
                  }}
                  className="metro-tilt flex w-full items-baseline justify-between gap-4 py-2.5 text-left hover:opacity-80"
                >
                  <span className="text-[1.5rem] font-light lowercase leading-tight text-[var(--metro-fg)]">
                    {item.label}
                  </span>
                  {item.detail && (
                    <span className="text-[0.875rem] font-normal lowercase text-[var(--metro-accent-text)]">
                      {item.detail}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </footer>
    </>
  );
}
