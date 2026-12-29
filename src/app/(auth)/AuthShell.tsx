import { isSupabaseConfigured } from "@/lib/supabase/config";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-[3fr_2fr] md:gap-16 md:px-10 md:py-20">
      <div>
        <h1 className="text-[52px] md:text-[84px]">{title}</h1>
        <p className="mt-5 max-w-md text-muted">{subtitle}</p>
      </div>
      <div>
        <div>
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
        </div>
      </div>
    </div>
  );
}
