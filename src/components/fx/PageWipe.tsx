import { ViewTransition } from "react";

/**
 * Page change: the new page wipes over the old one behind a thin amber edge, like a poster being pasted up.
 * Used by template.tsx files, which mount again on every navigation. Styles are in globals.css (.wipe-*).
 */
export function PageWipe({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ViewTransition enter="wipe-page" exit="wipe-old" default="none">
        <div className="min-h-dvh bg-bg">{children}</div>
      </ViewTransition>
      <ViewTransition enter="wipe-edge" exit="none" default="none">
        <span aria-hidden className="pointer-events-none fixed inset-y-0 right-0 left-0 md:left-60" />
      </ViewTransition>
    </>
  );
}
