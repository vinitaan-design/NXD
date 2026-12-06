import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export type ButtonVariant = "default" | "primary" | "brand" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface StyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
}

export function buttonClass({ variant = "default", size = "md", block = false, className }: StyleProps): string {
  return [
    "btn",
    variant !== "default" ? `btn-${variant}` : "",
    size !== "md" ? `btn-${size}` : "",
    block ? "btn-block" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

type ButtonProps = StyleProps & ComponentProps<"button">;

export function Button({ variant, size, block, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, block, className })} {...rest} />;
}

type LinkButtonProps = StyleProps & { href: string; children: ReactNode; external?: boolean } & Omit<ComponentProps<"a">, "href">;

export function LinkButton({ variant, size, block, className, href, external = false, children, ...rest }: LinkButtonProps) {
  const cls = buttonClass({ variant, size, block, className });
  if (external) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer" {...rest}>
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={cls} {...rest}>
      {children}
    </Link>
  );
}
