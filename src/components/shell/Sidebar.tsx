"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  ChevronRight,
  Menu,
  X,
  BookOpen,
  FileSearch,
  GraduationCap,
  Home,
  Radio,
  Route,
  Trophy,
  LogIn,
  Microscope,
  Puzzle,
  Settings,
  Target,
  Timer,
  UserSearch,
  Swords,
  Users,
  type LucideIcon,
} from "lucide-react";
import { parsePreset } from "@/lib/preset-avatar";
import { Logo, LogoMark } from "./Logo";

// The piece drawings come with the board code, so they only load for people who picked one.
const PieceAvatar = dynamic(() => import("@/components/profile/PieceAvatar"));

type NavItem = { href: string; label: string; icon: LucideIcon; soon?: boolean };

const MAIN: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/play", label: "Play", icon: Swords },
  { href: "/puzzles", label: "Puzzles", icon: Puzzle },
  { href: "/openings", label: "Openings", icon: BookOpen },
  { href: "/analysis", label: "Analysis", icon: Microscope },
];

const MORE: NavItem[] = [
  { href: "/today", label: "Five minutes", icon: Timer },
  { href: "/strengths", label: "Strengths", icon: Target },
  { href: "/review", label: "Game review", icon: FileSearch },
  { href: "/live", label: "Live", icon: Radio },
  { href: "/leagues", label: "League", icon: Trophy },
  { href: "/coaches", label: "Find a coach", icon: UserSearch },
];

type Props = {
  viewer: { name: string; role: "student" | "coach"; avatar?: string | null; admin?: boolean } | null;
  authEnabled: boolean;
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" || pathname.startsWith("/learn") : pathname === href || pathname.startsWith(href + "/");
}

export function Sidebar(props: Props) {
  return <SidebarView {...props} pathname={usePathname()} />;
}

/** The sidebar without reading the URL (used as the loading placeholder, which must prerender). */
export function SidebarView({ viewer, authEnabled, pathname }: Props & { pathname: string }) {
  // Guests get the landing page at "/", so their first page is the road.
  const items: NavItem[] = viewer ? [...MAIN] : [{ href: "/learn", label: "Learn", icon: Route }, ...MAIN.slice(1)];
  if (viewer?.role === "coach") items.push({ href: "/students", label: "Students", icon: Users });
  if (viewer) items.push({ href: "/lessons", label: "Lessons", icon: GraduationCap });
  if (viewer?.admin) items.push({ href: "/admin", label: "Admin", icon: BarChart3 });

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="bg-bg sticky top-0 z-20 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-3 py-5 short:py-3 md:flex">
        <Link href="/" className="mb-8 shrink-0 px-3 transition-opacity short:mb-4 hover:opacity-80">
          <Logo />
        </Link>

        <nav className="-mx-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 [scrollbar-width:none]!">
          {items.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
          <span className="my-3 border-t border-line short:my-1.5" />
          {MORE.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
        </nav>

        <div className="flex shrink-0 flex-col gap-0.5 pt-2">
          <NavLink
            item={{ href: "/settings", label: "Settings", icon: Settings }}
            active={isActive(pathname, "/settings")}
          />
          {viewer ? (
            <Link
              href="/account"
              className="card card-hover mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5"
            >
              <Avatar name={viewer.name} src={viewer.avatar} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{viewer.name}</span>
                <span className="block text-xs capitalize text-muted">{viewer.role}</span>
              </span>
            </Link>
          ) : (
            authEnabled && (
              <div className="card mt-2 rounded-xl p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium">
                  Playing as a guest
                </p>
                <p className="mt-1 text-[11px] leading-snug text-muted">Progress stays in this browser only.</p>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  <Link href="/signup" className="btn btn-primary rounded-lg px-2 py-1.5 text-center text-xs font-medium">
                    Sign up
                  </Link>
                  <Link
                    href="/login"
                    className={`btn btn-secondary flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs ${isActive(pathname, "/login") ? "border-accent/40" : ""}`}
                  >
                    <LogIn size={12} /> Sign in
                  </Link>
                </div>
              </div>
            )
          )}
          <p className="mt-3 px-3 text-[11px] text-faint short:mt-2">
            <Link href="/privacy" className="hover:text-muted">
              Privacy
            </Link>
            {" · "}
            <Link href="/terms" className="hover:text-muted">
              Terms
            </Link>
          </p>
        </div>
      </aside>

      {/* Mobile top bar + bottom tabs */}
      <div className="bar-top bg-bg fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line px-4 md:hidden">
        <Link href="/">
          <Logo />
        </Link>
        {viewer ? (
          <Link href="/account" aria-label="Your account" className="flex items-center gap-2 rounded-xl py-1 pl-2 pr-1 transition-colors hover:bg-surface-2/60">
            <span className="max-w-[9rem] truncate text-xs text-muted">{viewer.name.split(" ")[0]}</span>
            <Avatar name={viewer.name} src={viewer.avatar} size={28} />
          </Link>
        ) : authEnabled ? (
          <Link href="/login" className="btn btn-secondary flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs">
            <LogIn size={13} /> Sign in
          </Link>
        ) : null}
      </div>
      <MobileTabs items={items} pathname={pathname} viewer={viewer} authEnabled={authEnabled} />
    </>
  );
}

/** Bottom tabs on small screens: the first four pages, and "More" for everything else. */
function MobileTabs({ items, pathname, viewer, authEnabled }: { items: NavItem[]; pathname: string } & Props) {
  const [open, setOpen] = useState(false);
  const tabs = items.slice(0, 4);
  const rest = [...items.slice(4), ...MORE, { href: "/settings", label: "Settings", icon: Settings }];
  const moreActive = rest.some((i) => isActive(pathname, i.href)) || isActive(pathname, "/account");

  // Close the sheet after moving to another page, and with Escape.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tab = (active: boolean) => `relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] transition-colors ${active ? "text-accent" : "text-muted"}`;
  const marker = (
    <motion.span
      layoutId="tab-active"
      className="absolute top-0 h-[2px] w-8 rounded-md bg-accent"
      transition={{ type: "spring", stiffness: 500, damping: 40 }}
    />
  );

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="shade"
              className="fixed inset-0 z-30 bg-black/50 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-label="More pages"
              className="card fixed inset-x-2 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-40 max-h-[70dvh] overflow-y-auto rounded-2xl p-2 md:hidden"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            >
              {viewer ? (
                <Link href="/account" className="mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2/60">
                  <Avatar name={viewer.name} src={viewer.avatar} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{viewer.name}</span>
                    <span className="block text-xs text-muted">
                      <span className="capitalize">{viewer.role}</span> · profile, picture and account
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-faint" />
                </Link>
              ) : (
                authEnabled && (
                  <div className="mb-1 grid grid-cols-2 gap-1.5 p-1.5">
                    <Link href="/signup" className="btn btn-primary rounded-lg px-2 py-2 text-center text-sm font-medium">
                      Sign up
                    </Link>
                    <Link href="/login" className="btn btn-secondary flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm">
                      <LogIn size={14} /> Sign in
                    </Link>
                  </div>
                )
              )}
              <div className="grid grid-cols-2 gap-1 border-t border-line pt-1">
                {rest.map((item, i) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);
                  return (
                    <motion.div key={item.href} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm transition-colors ${active ? "bg-surface-2 font-medium text-text" : "text-muted hover:bg-surface-2/60 hover:text-text"}`}
                      >
                        <Icon size={17} className={active ? "text-accent" : ""} />
                        {item.label}
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
              <p className="px-3 pb-1 pt-2 text-[11px] text-faint">
                <Link href="/privacy" className="hover:text-muted">
                  Privacy
                </Link>
                {" · "}
                <Link href="/terms" className="hover:text-muted">
                  Terms
                </Link>
              </p>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav className="bar-bottom bg-bg fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((item) => {
          const active = !open && isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={tab(active)}>
              {active && marker}
              <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
            </Link>
          );
        })}
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={tab(open || moreActive)}>
          {(open || moreActive) && marker}
          {open ? <X size={19} strokeWidth={2.2} /> : <Menu size={19} strokeWidth={moreActive ? 2.2 : 1.8} />}
          More
        </button>
      </nav>
    </>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  // The whole page is only fetched once the pointer heads for it, so links never compete with the page being opened.
  const [near, setNear] = useState(false);
  return (
    <Link
      href={item.href}
      prefetch={near || undefined}
      onPointerEnter={() => setNear(true)}
      onFocus={() => setNear(true)}
      className={`group relative flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm short:py-[5px] transition-colors duration-200 ${
        active ? "font-medium text-text" : "text-muted hover:bg-surface-2/60 hover:text-text"
      }`}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-md border border-line bg-surface-2"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {active && (
        <motion.span
          layoutId="nav-accent"
          className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <Icon
        size={17}
        strokeWidth={active ? 2.2 : 1.8}
        className={`relative ${active ? "text-accent" : ""}`}
      />
      <span className="relative">{item.label}</span>
      {item.soon && (
        <span className="relative ml-auto rounded-md border border-line px-1.5 py-px text-xs text-faint">
          Soon
        </span>
      )}
    </Link>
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
