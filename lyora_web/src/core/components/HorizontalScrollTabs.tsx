import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface HorizontalScrollTabsProps {
  children: React.ReactNode;
  className?: string;
  navClassName?: string;
  ariaLabel?: string;
  role?: string;
  activeKey?: string | number;
  fadeFromClassName?: string;
  as?: 'nav' | 'div';
}

export const HorizontalScrollTabs: React.FC<HorizontalScrollTabsProps> = ({
  children,
  className = '',
  navClassName = '',
  ariaLabel,
  role,
  activeKey,
  fadeFromClassName = 'from-card',
  as = 'div',
}) => {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateEdges();

    el.addEventListener('scroll', updateEdges, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateEdges);
      ro.observe(el);
    }
    window.addEventListener('resize', updateEdges);

    return () => {
      el.removeEventListener('scroll', updateEdges);
      ro?.disconnect();
      window.removeEventListener('resize', updateEdges);
    };
  }, [updateEdges]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isScrollable = el.scrollWidth > el.clientWidth + 2;
    if (isScrollable) {
      const activeEl = el.querySelector<HTMLElement>(
        '[aria-selected="true"], [aria-current="page"], [data-active="true"]',
      );
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      }
    }
    const timer = window.setTimeout(updateEdges, 260);
    return () => window.clearTimeout(timer);
  }, [activeKey, updateEdges]);

  const ContainerTag = as;

  return (
    <div className={`relative min-w-0 ${className}`}>
      <ContainerTag
        ref={(node: HTMLElement | null) => {
          scrollRef.current = node;
        }}
        aria-label={ariaLabel}
        role={role}
        className={`overflow-x-auto ${navClassName}`}
      >
        {children}
      </ContainerTag>

      {canScrollLeft && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r ${fadeFromClassName} to-transparent`}
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l ${fadeFromClassName} to-transparent`}
        />
      )}
    </div>
  );
};
