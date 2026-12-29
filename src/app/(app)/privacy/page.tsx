import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy" };

// Plain-language draft written from what the app actually stores. Have it reviewed before a public launch.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        {SITE.name} is a chess training site. This page explains what we keep about you, why, and what you can do about it. We don&apos;t sell your
        data and we don&apos;t show ads.
      </p>
      <section>
        <h2>What we store</h2>
        <ul>
          <li>Your account: email address, name, username, and the password you chose (stored hashed by our login provider).</li>
          <li>Anything you add to your profile: a picture and a bio.</li>
          <li>Your training: games, ratings, puzzle results, opening repertoires, league standing and trophies.</li>
          <li>If you have a coach: the link between you, assignments, and lessons (plan, shared summary and homework).</li>
          <li>Questions you ask about a move in game review, and the answers.</li>
          <li>Requests you send to a coach, and their reply. If you are a coach: the page you write for Find a coach.</li>
          <li>Chess.com or Lichess usernames you link. We read only the public games and ratings those sites publish.</li>
          <li>Playing without an account keeps your progress in your own browser only.</li>
        </ul>
      </section>
      <section>
        <h2>Who sees it</h2>
        <ul>
          <li>Your coach sees your training data, your games, and the questions you ask in game review with their answers. Your coach&apos;s private lesson notes are visible only to them.</li>
          <li>
            Your public profile page shows your name, username, picture, bio, ratings, game counts, league division and trophies to anyone with
            the link. Your email and games are never on it.
          </li>
          <li>A coach you write to sees your name, username, picture, rating and message. They see your training only after they accept.</li>
          <li>A coach&apos;s page on Find a coach is public only while they keep it switched on. It never shows their email.</li>
        </ul>
      </section>
      <section>
        <h2>Services we use</h2>
        <ul>
          <li>Supabase stores the account and training data and handles sign-in.</li>
          <li>
            Google Gemini writes AI game reviews, lesson plans, opening guides and answers to your questions. When you ask for one, the moves, player names and
            ratings involved are sent to it, along with the question you typed.
          </li>
          <li>Chess.com and Lichess are asked for public data about usernames you link.</li>
        </ul>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>We use only the cookies needed to keep you signed in, and browser storage to save your progress and settings. No tracking cookies.</p>
      </section>
      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Edit or remove your name, username, picture and bio on your Account page.</li>
          <li>Delete your account there too: it permanently removes your profile and all of your data.</li>
          <li>To get a copy of your data or ask anything else, write to us at the address below.</li>
        </ul>
      </section>
    </LegalPage>
  );
}
