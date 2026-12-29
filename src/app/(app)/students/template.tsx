import { PageWipe } from "@/components/fx/PageWipe";

/** The same page change inside this section (list to detail and back). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageWipe>{children}</PageWipe>;
}
