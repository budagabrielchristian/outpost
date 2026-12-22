import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="grid min-h-[calc(100dvh-8rem)] place-items-center p-5 text-center">
      <div className="rise">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-line bg-surface-2 text-accent">
          <Compass size={24} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">This square is empty</h1>
        <p className="mt-2 text-muted">The page you&apos;re looking for doesn&apos;t exist, or it moved.</p>
        <Link href="/" className={`${buttonClass("primary")} mt-6`}>
          Go home
        </Link>
      </div>
    </div>
  );
}
