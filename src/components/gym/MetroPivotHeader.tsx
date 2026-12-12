"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface PivotHeaderItem<T extends string> {
  id: T;
  label: string;
}

interface MetroPivotHeaderProps<T extends string> {
  appTitle: string;
  items: readonly PivotHeaderItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  onAppTitleClick?: () => void;
}

export function MetroPivotHeader<T extends string>({
  appTitle,
  items,
  activeId,
  onSelect,
  onAppTitleClick,
}: MetroPivotHeaderProps<T>) {
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [offsetX, setOffsetX] = useState(0);

  const measureOffset = useCallback(() => {
    const activeButton = buttonRefs.current.get(activeId);
    if (!activeButton) {
      setOffsetX(0);
      return;
    }
    setOffsetX(activeButton.offsetLeft);
  }, [activeId]);

  useLayoutEffect(() => {
    measureOffset();
  }, [measureOffset]);

  useEffect(() => {
    window.addEventListener("resize", measureOffset);
    return () => {
      window.removeEventListener("resize", measureOffset);
    };
  }, [measureOffset]);

  const activeItem = items.find((item) => item.id === activeId);
  const trailingWrapItem = items.length > 1 ? items[0] : null;

  return (
    <header className="shrink-0 select-none pt-4">
      <div className="px-5 pb-0.5">
        {onAppTitleClick ? (
          <button
            type="button"
            onClick={onAppTitleClick}
            aria-label={`back to ${appTitle}`}
            className="metro-tilt inline-block text-[0.875rem] font-semibold uppercase tracking-[0.06em] text-[var(--metro-fg)]"
          >
            {appTitle}
          </button>
        ) : (
          <span className="inline-block text-[0.875rem] font-semibold uppercase tracking-[0.06em] text-[var(--metro-fg)]">
            {appTitle}
          </span>
        )}
      </div>

      <h1 className="sr-only">
        {appTitle} {activeItem?.label ?? ""}
      </h1>

      <div className="overflow-hidden pl-5 pb-2.5">
        <div
          role="tablist"
          aria-label="sections"
          style={{ transform: `translate3d(-${offsetX}px, 0, 0)` }}
          className="relative flex w-max items-baseline gap-6 pr-20 transition-transform duration-250 ease-[cubic-bezier(0.1,0.9,0.2,1)] will-change-transform"
        >
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  if (node) {
                    buttonRefs.current.set(item.id, node);
                  } else {
                    buttonRefs.current.delete(item.id);
                  }
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelect(item.id)}
                className={`whitespace-nowrap text-[3.125rem] font-light lowercase leading-[1.08] tracking-[-0.03em] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[var(--metro-accent)] focus-visible:outline-offset-2 ${
                  isActive
                    ? "text-[var(--metro-fg)]"
                    : "text-[var(--metro-fg-dim)] hover:text-[var(--metro-fg-sub)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {trailingWrapItem && (
            <button
              key={`wrap-${trailingWrapItem.id}`}
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => onSelect(trailingWrapItem.id)}
              className="whitespace-nowrap text-[3.125rem] font-light lowercase leading-[1.08] tracking-[-0.03em] text-[var(--metro-fg-dim)] transition-colors duration-200 hover:text-[var(--metro-fg-sub)]"
            >
              {trailingWrapItem.label}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
