import Link from "next/link";
import { Logo } from "@/components/shell/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center px-5 md:px-10">
        <Link href="/" aria-label="Boardside home">
          <Logo />
        </Link>
      </header>
      <main>{children}</main>
    </div>
  );
}
