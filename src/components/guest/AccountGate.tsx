"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buttonClass } from "@/components/ui";
import { useSession } from "@/lib/data/session";

/** Every kind of analysis needs an account: visitors see what one adds instead of the tool. */
export function AccountOnly({ title, text, inline, children }: { title: string; text: string; /** Inside a page that has its own heading. */ inline?: boolean; children: React.ReactNode }) {
  const { supabase, userId } = useSession();
  if (!supabase || userId) return children;
  if (userId === undefined)
    return (
      <div className={inline ? "" : "mx-auto max-w-6xl p-5 md:p-10"} aria-busy>
        <div className="skeleton h-24 max-w-2xl" />
        <div className="skeleton mt-6 h-72" />
      </div>
    );
  return <AccountGate title={title} text={text} inline={inline} />;
}

function AccountGate({ title, text, inline }: { title: string; text: string; inline?: boolean }) {
  const path = usePathname();
  const query = useSearchParams().toString();
  const here = query ? `${path}?${query}` : path;
  return (
    <div className={inline ? "py-2" : "mx-auto max-w-6xl p-5 md:p-10"}>
      {inline ? <h2 className="text-2xl font-bold">{title}</h2> : <h1 className="max-w-3xl text-[52px] md:text-[84px]">{title}</h1>}
      <p className={`max-w-lg leading-relaxed text-muted ${inline ? "mt-2" : "mt-6"}`}>{text}</p>
      <div className="mt-7 flex flex-wrap gap-2">
        <Link href="/signup" className={buttonClass("primary", "lg")}>
          Create a free account
        </Link>
        <Link href={`/login?next=${encodeURIComponent(here)}`} className={buttonClass("ghost", "lg")}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
