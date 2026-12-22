import Link from "next/link";
import { SITE } from "@/lib/site";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl p-5 md:p-10">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent">{SITE.name}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-1 text-sm text-faint">Last updated {SITE.legalUpdated}</p>
      <div className="mt-8 space-y-6 leading-relaxed text-muted [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
      <p className="mt-10 text-sm text-faint">
        Questions:{" "}
        {SITE.contactEmail ? (
          <a href={`mailto:${SITE.contactEmail}`} className="text-muted hover:text-accent">
            {SITE.contactEmail}
          </a>
        ) : (
          "contact address not set yet"
        )}
        {" · "}
        <Link href="/" className="hover:text-accent">
          Back to {SITE.name}
        </Link>
      </p>
    </article>
  );
}
