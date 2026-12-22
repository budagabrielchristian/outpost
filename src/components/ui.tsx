import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" | "lg" = "md") {
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-[15px]" };
  return `btn btn-${variant} inline-flex items-center justify-center gap-2 rounded-[10px] font-medium select-none disabled:pointer-events-none disabled:opacity-50 ${sizes[size]}`;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return <button className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

/**
 * A surface. `interactive` lifts it on hover with a glow that follows the cursor;
 * use it for cards that are links or buttons.
 */
export function Card({ className = "", interactive = false, ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return <div className={`card rounded-2xl ${interactive ? "card-hover spotlight" : ""} ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { className?: string }) {
  return (
    <input
      className={`h-11 w-full rounded-[10px] border border-line bg-surface-2/70 px-3.5 text-sm text-text shadow-[inset_0_1px_2px_rgb(0_0_0/0.15)] placeholder:text-faint transition-[border-color,box-shadow] duration-200 hover:border-line-strong focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] focus:outline-none ${className}`}
      {...props}
    />
  );
}

export function Label({ className = "", ...props }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={`mb-1.5 block text-[13px] font-medium text-muted ${className}`} {...props} />;
}

/** Small uppercase label that sits above a heading. */
export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent-glow)]" />
      {children}
    </p>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
      <div className="rise">
        {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
        <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] md:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {children && <div className="rise delay-2">{children}</div>}
    </div>
  );
}

/** Rounded-square icon tile used in cards and lists. */
export function IconTile({ children, active = false, className = "" }: { children: React.ReactNode; active?: boolean; className?: string }) {
  return (
    <span
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-[background-color,color,border-color,box-shadow] duration-300 ${
        active
          ? "border-accent/30 bg-accent-soft text-accent shadow-[0_0_24px_-6px_var(--accent-glow)]"
          : "border-line bg-surface-2 text-muted"
      } ${className}`}
    >
      {children}
    </span>
  );
}
