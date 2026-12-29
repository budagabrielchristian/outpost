import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" | "lg" = "md") {
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-[15px]" };
  return `btn btn-${variant} inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 ${sizes[size]}`;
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
 * A flat panel with a line around it. `interactive` answers to hover; use it for links and buttons.
 */
export function Card({ className = "", interactive = false, ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return <div className={`card ${interactive ? "card-hover" : ""} ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { className?: string }) {
  return (
    <input
      className={`h-11 w-full border border-line-strong bg-surface px-3.5 text-sm text-text placeholder:text-faint transition-colors duration-150 hover:border-muted focus:border-accent focus:outline-none ${className}`}
      {...props}
    />
  );
}

export function Label({ className = "", ...props }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={`mb-1.5 block text-[13px] font-medium text-muted ${className}`} {...props} />;
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[44px] md:text-[60px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {children && <div>{children}</div>}
    </div>
  );
}

/** Square icon tile used in cards and lists. */
export function IconTile({ children, active = false, className = "" }: { children: React.ReactNode; active?: boolean; className?: string }) {
  return (
    <span
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-[background-color,color,border-color,box-shadow] duration-300 ${
        active
          ? "border-accent bg-accent text-accent-ink"
          : "border-line bg-surface-2 text-muted"
      } ${className}`}
    >
      {children}
    </span>
  );
}
