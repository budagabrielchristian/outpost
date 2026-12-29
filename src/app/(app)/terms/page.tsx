import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use" };

// Plain-language draft. Have it reviewed before a public launch.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>By using {SITE.name} you agree to these terms. They&apos;re short.</p>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Keep your password to yourself. You&apos;re responsible for what happens on your account.</li>
          <li>Use your own name or a nickname; don&apos;t pretend to be someone else.</li>
          <li>If you&apos;re under 16, ask a parent or guardian before signing up.</li>
        </ul>
      </section>
      <section>
        <h2>Fair play and behaviour</h2>
        <ul>
          <li>Don&apos;t use an engine or another person&apos;s help in live games or league games.</li>
          <li>Don&apos;t try to change ratings, results or trophies by any means other than playing.</li>
          <li>Pictures, names and bios must be appropriate for a site used by children: no nudity, hate, violence or harassment.</li>
          <li>Don&apos;t attack, overload or try to break into the site.</li>
        </ul>
        <p className="mt-2">We may remove content, reset results or close accounts that break these rules.</p>
      </section>
      <section>
        <h2>The service</h2>
        <ul>
          <li>{SITE.name} is provided as it is. We work to keep it running and your data safe, but can&apos;t promise it will never be down.</li>
          <li>AI reviews and lesson plans can be wrong; treat them as suggestions.</li>
          <li>The chess engine (Stockfish) is free software under the GPL; its source is available from the Stockfish project.</li>
        </ul>
      </section>
      <section>
        <h2>Changes</h2>
        <p>If these terms change, we&apos;ll update the date at the top. Using the site after a change means you accept the new terms.</p>
      </section>
    </LegalPage>
  );
}
