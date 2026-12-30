export type Viewer = {
  name: string;
  role: "student" | "coach";
  avatar?: string | null;
  admin?: boolean;
  username?: string | null;
} | null;

export type NavItem = { href: string; label: string };
export type MoreItem = NavItem & { about: string };
export type MoreGroup = { title: string; items: MoreItem[] };

const PLAY = { href: "/play", label: "Play" };
const PUZZLES = { href: "/puzzles", label: "Puzzles" };
const OPENINGS = { href: "/openings", label: "Openings" };
const LESSONS = { href: "/lessons", label: "Lessons" };
const STUDENTS = { href: "/students", label: "Students" };

const ABOUT_OPENINGS = "Learn a line and drill it";
const ABOUT_PUZZLES = "Find the best move";
const ABOUT_LESSONS = "With your coach, live and homework";

/** The few pages always on screen: the side menu on a computer, the bottom tabs on a phone (four at most). */
export function mainItems(viewer: Viewer): { side: NavItem[]; tabs: NavItem[] } {
  // Guests get the landing page at "/", so their first page is the road.
  if (!viewer) {
    const items = [{ href: "/learn", label: "Learn" }, PLAY, PUZZLES, OPENINGS];
    return { side: items, tabs: items };
  }
  const home = { href: "/", label: "Home" };
  if (viewer.role === "coach") return { side: [home, PLAY, PUZZLES, STUDENTS, LESSONS], tabs: [home, PLAY, STUDENTS, LESSONS] };
  return { side: [home, PLAY, PUZZLES, OPENINGS, LESSONS], tabs: [home, PLAY, PUZZLES, OPENINGS] };
}

/**
 * Everything else, behind "More". `tabOnly` lists pages that are in the side menu but have no phone tab,
 * so the phone still shows them here.
 */
export function moreGroups(viewer: Viewer): { groups: MoreGroup[]; tabOnly: Set<string> } {
  const coach = viewer?.role === "coach";
  const groups: MoreGroup[] = [
    {
      title: "Train",
      items: [
        ...(coach
          ? [
              { ...PUZZLES, about: ABOUT_PUZZLES },
              { ...OPENINGS, about: ABOUT_OPENINGS },
            ]
          : []),
        { href: "/today", label: "Five minutes", about: "A short set for today" },
        { href: "/review", label: "Game review", about: "See where a game turned" },
        { href: "/analysis", label: "Analysis", about: "Look into any position" },
        { href: "/strengths", label: "Strengths", about: "What to work on next" },
      ],
    },
    {
      title: "With others",
      items: [
        ...(viewer && !coach ? [{ ...LESSONS, about: ABOUT_LESSONS }] : []),
        { href: "/live", label: "Live", about: "Play a training partner" },
        { href: "/leagues", label: "League", about: "Climb the weekly table" },
        { href: "/coaches", label: "Find a coach", about: "Coaches who teach here" },
      ],
    },
    {
      title: "Yours",
      items: [
        ...(viewer?.username ? [{ href: `/u/${viewer.username}`, label: "Profile", about: "The page others see" }] : []),
        ...(viewer ? [{ href: "/account", label: "Account", about: "Name, picture and coach" }] : []),
        { href: "/settings", label: "Settings", about: "Board, sound and colours" },
        ...(viewer?.admin ? [{ href: "/admin", label: "Admin", about: "Everyone on Boardside" }] : []),
      ],
    },
  ];
  const { side, tabs } = mainItems(viewer);
  return { groups, tabOnly: new Set(side.filter((s) => !tabs.includes(s)).map((s) => s.href)) };
}

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" || pathname.startsWith("/learn") : pathname === href || pathname.startsWith(href + "/");
}
