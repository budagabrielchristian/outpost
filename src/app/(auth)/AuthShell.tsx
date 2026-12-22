import { LogoMark } from "@/components/shell/Logo";
import { Card } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[calc(100dvh-8rem)] place-items-center p-5 md:min-h-dvh">
      <div className="w-full max-w-sm">
        <div className="rise mb-8 text-center">
          <span className="relative inline-grid place-items-center text-text">
            <span className="absolute h-24 w-24 rounded-full bg-[radial-gradient(closest-side,var(--accent-glow),transparent)] opacity-60" />
            <span className="relative">
              <LogoMark size={36} />
            </span>
          </span>
          <h1 className="mt-5 text-[28px] font-semibold tracking-[-0.03em]">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </div>
        <Card className="rise delay-2 p-7">
          {isSupabaseConfigured ? (
            children
          ) : (
            <div className="text-sm text-muted">
              <p className="font-medium text-text">Accounts aren’t connected yet.</p>
              <p className="mt-2">
                Add <code className="font-mono text-xs text-text">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono text-xs text-text">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to{" "}
                <code className="font-mono text-xs text-text">.env.local</code>, then restart the dev server. The README
                explains each step.
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
