"use client";

import Link from "next/link";
import { useState } from "react";
import { InstallApp } from "./InstallApp";
import { isActive, type MoreGroup, type MoreItem } from "./nav";

type Props = {
  id: string;
  open: boolean;
  groups: MoreGroup[];
  /** Pages the side menu already has: listed here on phones only. */
  tabOnly: Set<string>;
  pathname: string;
  onClose: () => void;
  panelRef: React.Ref<HTMLElement>;
  /** Account row or sign-up buttons, for phones (the side menu has its own). */
  children?: React.ReactNode;
};

/**
 * Every page that is not in the main menu. On a computer it wipes out from the side menu,
 * on a phone it fills the space between the two bars. Styles are in globals.css (.more-*).
 */
export function MorePanel({ id, open, groups, tabOnly, pathname, onClose, panelRef, children }: Props) {
  let row = 0;
  return (
    <>
      <div className="more-shade fixed inset-y-0 right-0 left-60 z-20 hidden md:block" data-open={open || undefined} onClick={onClose} aria-hidden />
      <nav
        id={id}
        ref={panelRef}
        tabIndex={-1}
        inert={!open}
        data-open={open || undefined}
        aria-label="More pages"
        onClick={(e) => (e.target as Element).closest("a") && onClose()}
        className="more-panel fixed inset-x-0 top-12 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 overflow-y-auto overscroll-contain bg-surface px-5 pt-6 pb-8 outline-none md:inset-y-0 md:right-auto md:left-60 md:w-[24rem] md:border-r md:border-line md:px-10 md:py-10 md:[@media(max-height:700px)]:py-7 lg:w-[44rem]"
      >
        <div className="mb-8 md:hidden">{children}</div>
        <InstallApp />
        {/* Two columns: training on the left, people and your own pages on the right. */}
        <div className="gap-x-12 lg:grid lg:grid-cols-2">
          {groups.map((group, g) => (
            <section key={group.title} className={`mb-7 md:mb-9 ${g === 0 ? "lg:row-span-2" : ""}`}>
              <h2 className="display text-[30px] md:text-[34px]">{group.title}</h2>
              <ul className="mt-2 -ml-3 md:mt-4">
                {group.items.map((item) => (
                  <li key={item.href} className={`more-row ${tabOnly.has(item.href) ? "md:hidden" : ""}`} style={{ "--i": row++ } as React.CSSProperties}>
                    <MoreLink item={item} active={isActive(pathname, item.href)} open={open} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="flex gap-6 text-sm text-muted">
          <Link href="/privacy" prefetch={false} aria-current={pathname === "/privacy" ? "page" : undefined} className="py-2 hover:text-text">
            Privacy
          </Link>
          <Link href="/terms" prefetch={false} aria-current={pathname === "/terms" ? "page" : undefined} className="py-2 hover:text-text">
            Terms
          </Link>
        </p>
      </nav>
    </>
  );
}

function MoreLink({ item, active, open }: { item: MoreItem; active: boolean; open: boolean }) {
  const [near, setNear] = useState(false);
  return (
    <Link
      href={item.href}
      // Nothing is fetched while the panel is closed, and whole pages only once the pointer heads for them.
      prefetch={near || (open ? null : false)}
      onPointerEnter={() => setNear(true)}
      onFocus={() => setNear(true)}
      aria-current={active ? "page" : undefined}
      className={`relative block px-3 py-3 transition-colors duration-200 hover:bg-surface-2 focus-visible:-outline-offset-2 ${active ? "bg-surface-2" : ""}`}
    >
      {active && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />}
      <span className="block text-[17px] leading-6 font-semibold">{item.label}</span>
      <span className="hidden text-sm leading-5 text-muted md:block">{item.about}</span>
    </Link>
  );
}
