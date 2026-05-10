"use client";
import { cn } from "@/lib/utils";
import React from "react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  full?: boolean;
  loading?: boolean;
  href?: string;
}

export function Button({ variant = "primary", size = "md", full, loading, children, className, disabled, ...props }: ButtonProps) {
  const base = cn(
    "zw-btn",
    variant === "primary" && "zw-btn-primary",
    variant === "ghost"   && "zw-btn-ghost",
    variant === "danger"  && "zw-btn-danger",
    size === "sm"         && "zw-btn-sm",
    size === "lg"         && "zw-btn-lg",
    full                  && "zw-btn-full",
    className
  );

  return (
    <button className={base} disabled={disabled || loading} {...props}>
      {loading ? (
        <span className="flex items-center gap-1">
          <LoadingDots />
        </span>
      ) : children}
    </button>
  );
}

function LoadingDots() {
  return (
    <span className="flex items-center gap-1">
      {[0,1,2].map(i => (
        <span key={i} className="loading-dot" style={{ animationDelay: `${i * 0.2}s` }} />
      ))}
    </span>
  );
}
