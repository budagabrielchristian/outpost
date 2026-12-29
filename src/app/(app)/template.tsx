import { PageWipe } from "@/components/fx/PageWipe";

/** Re-mounts when the section changes, so each page wipes in over the last one. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageWipe>{children}</PageWipe>;
}
