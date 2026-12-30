"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { motion } from "motion/react";
import { BookOpen, ChevronRight, GraduationCap, Home, Menu, Puzzle, Route, Swords, Users, X, type LucideIcon } from "lucide-react";
import { parsePreset } from "@/lib/preset-avatar";
import { Logo, LogoMark } from "./Logo";
import { MorePanel } from "./MorePanel";
import { isActive, mainItems, moreGroups, type NavItem, type Viewer } from "./nav";

// The piece drawings come with the board code, so they only load for people who picked one.
const PieceAvatar = dynamic(() => import("@/components/profile/PieceAvatar"));

const TAB_ICONS: Record<string, LucideIcon> = {
  "/": Home,
  "/learn": Route,
  "/play": Swords,
  "/puzzles": Puzzle,
  "/openings": BookOpen,
  "/students": Users,
  "/lessons": GraduationCap,
};

const SLIDE = { type: "spring", stiffness: 380, damping: 36 } as const;

type Props = { viewer: Viewer; authEnabled: boolean };

export function Sidebar(props: Props) {
  return <SidebarView {...props} pathname={usePathname()} />;
}

/**
 * The menu: a few big words at the side (bottom tabs on phones) and a "More" panel for the rest.
 * Takes the path as a prop because it is also the loading placeholder, which must prerender ("" there).
 */
export function SidebarView({ viewer, authEnabled, pathname }: Props & { pathname: string }) {
  const { side, tabs } = mainItems(viewer);
  const { groups, tabOnly } = moreGroups(viewer);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const close = () => setOpen(false);

  // Also closes when the page changes some other way (the back button, a redirect).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    // Tabbing out of the panel closes it, so focus never sits on something it covers.
    const onFocus = (e: FocusEvent) => {
      const to = e.target as Element;
      if (!panel.current?.contains(to) && !to.closest("[data-more-toggle]")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  const toggle = {
    type: "button" as const,
    "data-more-toggle": "",
    "aria-expanded": open,
    "aria-controls": panelId,
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      opener.current = e.currentTarget;
      setOpen((o) => !o);
    },
  };

  const here = groups.flatMap((g) => g.items).find((i) => isActive(pathname, i.href));
  const inSide = side.some((i) => isActive(pathname, i.href));
  const moreTab = !!here && !tabs.some((i) => isActive(pathname, i.href));
  const onAccount = isActive(pathname, "/account");
  // The page you are on, when it lives behind "More".
  const tucked = !inSide && !onAccount ? here : undefined;

  return (
    <>
      {/* Side menu */}
      <aside className="sticky top-0 z-30 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-bg md:flex">
        <Link href="/" onClick={close} aria-label="Boardside" className="mt-9 mb-8 shrink-0 self-start px-7 transition-opacity [@media(max-height:660px)]:mt-6 [@media(max-height:660px)]:mb-4 hover:opacity-80">
          <Logo />
        </Link>

        <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none]!">
          {side.map((item, i) => (
            // Whether the first page is Home or Learn is only known once the account is.
            <SideLink key={item.href} item={item} active={isActive(pathname, item.href)} dim={open} hidden={pathname === "" && i === 0} onClick={close} />
          ))}
          <button {...toggle} className={`${sideRow} cursor-pointer text-left ${open || tucked ? "text-text" : "text-muted hover:text-text"}`}>
            {tucked && <SideMarker dim={open} />}
            <span className="min-w-0 flex-1">
              <span className="display stretch-hover block text-[28px]">More</span>
              {tucked && <span className="mt-1 block truncate text-sm leading-none text-muted">{tucked.label}</span>}
            </span>
            <ChevronRight size={20} aria-hidden className={`shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
          </button>
        </nav>

        <div className="shrink-0">
          {viewer ? (
            <Link
              href="/account"
              onClick={close}
              aria-current={onAccount ? "page" : undefined}
              className={`relative flex items-center gap-3 border-t border-line px-7 py-5 transition-colors short:py-4 hover:bg-surface-2 focus-visible:-outline-offset-2 ${onAccount ? "bg-surface-2" : ""}`}
            >
              {onAccount && <SideMarker dim={open} />}
              <Avatar name={viewer.name} src={viewer.avatar} size={40} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{viewer.name}</span>
                <span className="block text-sm text-muted">Account</span>
              </span>
            </Link>
          ) : (
            authEnabled && (
              <div className="px-7 pb-7 short:pb-5">
                <p className="mb-4 text-sm text-muted [@media(max-height:660px)]:hidden">Sign up to keep your progress on every device.</p>
                <AuthLinks />
              </div>
            )
          )}
        </div>
      </aside>

      {/* Phone: top bar */}
      <div className="bar-top fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg px-5 md:hidden">
        <Link href="/" onClick={close} aria-label="Boardside">
          <Logo />
        </Link>
        {viewer ? (
          <Link href="/account" onClick={close} aria-label="Your account" className="grid h-12 w-12 -mr-2 place-items-center">
            <Avatar name={viewer.name} src={viewer.avatar} size={32} />
          </Link>
        ) : authEnabled ? (
          <Link href="/login" onClick={close} className="-mr-3 flex h-12 items-center px-3 text-sm font-semibold">
            Sign in
          </Link>
        ) : null}
      </div>

      <MorePanel id={panelId} open={open} groups={groups} tabOnly={tabOnly} pathname={pathname} onClose={close} panelRef={panel}>
        {viewer ? (
          <Link href="/account" className="flex items-center gap-4">
            <Avatar name={viewer.name} src={viewer.avatar} size={52} />
            <span className="min-w-0">
              <span className="block truncate text-lg font-semibold">{viewer.name}</span>
              <span className="block text-sm text-muted">{viewer.role === "coach" ? "Coach" : "Student"}</span>
            </span>
          </Link>
        ) : (
          authEnabled && <AuthLinks />
        )}
      </MorePanel>

      {/* Phone: bottom tabs */}
      <nav aria-label="Main" className="bar-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = TAB_ICONS[item.href];
          return (
            <Link key={item.href} href={item.href} onClick={close} aria-current={active ? "page" : undefined} className={tabClass(active && !open)}>
              {active && !open && <TabMarker />}
              <Icon size={22} strokeWidth={1.8} aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <button {...toggle} className={tabClass(open || moreTab)}>
          {(open || moreTab) && <TabMarker />}
          {open ? <X size={22} strokeWidth={1.8} aria-hidden /> : <Menu size={22} strokeWidth={1.8} aria-hidden />}
          More
        </button>
      </nav>
    </>
  );
}

const sideRow = "relative flex h-14 shrink-0 items-center gap-3 px-7 transition-colors duration-200 [@media(max-height:660px)]:h-12 [@media(min-height:900px)]:h-16 focus-visible:-outline-offset-2";

function SideLink({ item, active, dim, hidden, onClick }: { item: NavItem; active: boolean; dim: boolean; hidden: boolean; onClick: () => void }) {
  // The whole page is only fetched once the pointer heads for it, so links never compete with the page being opened.
  const [near, setNear] = useState(false);
  return (
    <Link
      href={item.href}
      prefetch={near || undefined}
      onPointerEnter={() => setNear(true)}
      onFocus={() => setNear(true)}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`${sideRow} ${hidden ? "invisible" : ""} ${active && !dim ? "text-text" : "text-muted hover:text-text"}`}
    >
      {active && <SideMarker dim={dim} />}
      <span className="display stretch-hover text-[28px]">{item.label}</span>
    </Link>
  );
}

/** The amber bar that slides to the page you are on. It steps back while the panel is open. */
function SideMarker({ dim }: { dim: boolean }) {
  return <motion.span layoutId="nav-active" aria-hidden className={`absolute inset-y-1.5 left-0 w-1.5 transition-colors ${dim ? "bg-line-strong" : "bg-accent"}`} transition={SLIDE} />;
}

const tabClass = (active: boolean) =>
  `relative flex h-16 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 text-xs font-medium transition-colors focus-visible:-outline-offset-2 ${active ? "text-text" : "text-muted"}`;

function TabMarker() {
  return <motion.span layoutId="tab-active" aria-hidden className="absolute inset-x-3 -top-px h-1 bg-accent" transition={SLIDE} />;
}

function AuthLinks() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Link href="/signup" className="btn btn-primary flex h-11 items-center justify-center text-sm font-semibold whitespace-nowrap">
        Sign up
      </Link>
      <Link href="/login" className="btn btn-secondary flex h-11 items-center justify-center text-sm font-semibold whitespace-nowrap">
        Sign in
      </Link>
    </div>
  );
}

export function Avatar({ name, size = 30, src }: { name: string; size?: number; src?: string | null }) {
  const preset = parsePreset(src);
  if (preset)
    return (
      <span role="img" aria-label={name} className="grid shrink-0 place-items-center overflow-hidden rounded-md border border-line" style={{ width: size, height: size, background: preset.hex }}>
        <span className="block" style={{ width: size * 0.82, height: size * 0.82 }}>
          <PieceAvatar code={preset.code} />
        </span>
      </span>
    );
  if (src && !src.startsWith("preset:"))
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user pictures come from Supabase Storage
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 rounded-md border border-line object-cover"
        style={{ width: size, height: size }}
      />
    );
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="grid shrink-0 place-items-center rounded-md border border-accent/25 bg-accent-soft font-semibold text-accent"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || <LogoMark size={size * 0.5} />}
    </span>
  );
}
