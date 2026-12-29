/** Who runs this site. Set NEXT_PUBLIC_CONTACT_EMAIL in .env.local (and on the host) before launch. */
export const SITE = {
  name: "Boardside",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "",
  legalUpdated: "28 December 2026",
};
