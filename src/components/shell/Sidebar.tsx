"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  BookOpen,
  FileSearch,
  Home,
  Radio,
  Trophy,
  LogIn,
  Microscope,
  Puzzle,
  Settings,
  Swords,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Logo, LogoMark } from "./Logo";

type NavItem = { href: string; label: string; icon: LucideIcon; soon?: boolean };

const MAIN: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/play", label: "Play", icon: Swords },
  { href: "/puzzles", label: "Puzzles", icon: Puzzle },
  { href: "/openings", label: "Openings", icon: BookOpen },
  { href: "/analysis", label: "Analysis", icon: Microscope },
];

const MORE: NavItem[] = [
  { href: "/review", label: "Game review", icon: FileSearch },
  { href: "/live", label: "Live", icon: Radio },
  { href: "/leagues", label: "League", icon: Trophy },
];

type Props = {
  viewer: { name: string; role: "student" | "coach" } | null;
  authEnabled: boolean;
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function Sidebar(props: Props) {
  return <SidebarView {...props} pathname={usePathname()} />;
}

/** The sidebar without reading the URL (used as the loading placeholder, which must prerender). */
export function SidebarView({ viewer, authEnabled, pathname }: Props & { pathname: string }) {
  const items: NavItem[] = [...MAIN];
  if (viewer?.role === "coach") items.push({ href: "/students", label: "Students", icon: Users });

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface/40 px-3 py-5 md:flex">
        <Link href="/" className="mb-8 px-3">
          <Logo />
        </Link>

        <nav className="flex flex-col gap-0.5">
          {items.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
          <p className="mb-1 mt-5 px-3 text-[11px] font-medium uppercase tracking-wider text-faint">Compete & improve</p>
          {MORE.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-0.5">
          <NavLink
            item={{ href: "/settings", label: "Settings", icon: Settings }}
            active={isActive(pathname, "/settings")}
          />
          {viewer ? (
            <Link
              href="/account"
              className="mt-2 flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 transition-colors hover:border-line-strong"
            >
              <Avatar name={viewer.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{viewer.name}</span>
                <span className="block text-xs capitalize text-muted">{viewer.role}</span>
              </span>
            </Link>
          ) : (
            authEnabled && (
              <NavLink item={{ href: "/login", label: "Sign in", icon: LogIn }} active={isActive(pathname, "/login")} />
            )
          )}
        </div>
      </aside>

      {/* Mobile top bar + bottom tabs */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur md:hidden">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-4">
          {MORE.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} aria-label={item.label} className={isActive(pathname, item.href) ? "text-accent" : "text-muted"}>
                <Icon size={18} />
              </Link>
            );
          })}
          <Link href="/settings" className="text-muted" aria-label="Settings">
            <Settings size={18} />
          </Link>
        </div>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {items.slice(0, 5).map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] ${active ? "text-accent" : "text-muted"}`}
            >
              <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
        active ? "text-text" : "text-muted hover:bg-surface-2/60 hover:text-text"
      }`}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-lg bg-surface-2"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {active && (
        <motion.span
          layoutId="nav-accent"
          className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className={`relative ${active ? "text-accent" : ""}`} />
      <span className="relative">{item.label}</span>
      {item.soon && (
        <span className="relative ml-auto rounded-full border border-line px-1.5 py-px text-[10px] uppercase tracking-wide text-faint">
          Soon
        </span>
      )}
    </Link>
  );
}

export function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || <LogoMark size={size * 0.5} />}
    </span>
  );
}
