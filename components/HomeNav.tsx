"use client";

import { Compass, Home, Search, User } from "./icons";
import { cn } from "@/lib/utils";

interface HomeNavProps {
  onDiscover: () => void;
  onYou: () => void;
  savedCount: number;
  active?: "home" | "discover" | "you";
  onSearch?: () => void;
  onHome?: () => void;
}

// Bottom tab bar on phones/tablets, left sidebar on laptops.
export default function HomeNav({ onDiscover, onYou, savedCount, active = "home", onHome, onSearch }: HomeNavProps) {
  const items = [
    {
      id: "home",
      label: "Home",
      Icon: Home,
      active: active === "home",
      onClick: onHome ?? (() => window.scrollTo({ top: 0, behavior: "smooth" })),
      badge: 0,
    },
    ...(onSearch
      ? [{ id: "search", label: "Search", Icon: Search, active: false, onClick: onSearch, badge: 0 }]
      : []),
    { id: "discover", label: "Discover", Icon: Compass, active: active === "discover", onClick: onDiscover, badge: 0 },
    { id: "you", label: "You", Icon: User, active: active === "you", onClick: onYou, badge: savedCount },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-bg-elevated/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:inset-y-0 lg:left-0 lg:right-auto lg:w-64 lg:border-r lg:border-t-0 lg:pb-0"
    >
      <div className="mx-auto flex max-w-md items-center justify-around px-2 py-2 lg:mx-0 lg:h-full lg:max-w-none lg:flex-col lg:items-stretch lg:justify-start lg:gap-1 lg:px-5 lg:pt-8">
        <div className="mb-8 hidden items-center gap-3 px-2 lg:flex" aria-hidden="true">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-red-primary to-red-deep text-xl shadow-red-glow">
            🎬
          </div>
          <div className="leading-tight">
            <p className="text-[19px] font-bold tracking-tight">
              <span className="text-ink-primary">Cine</span>
              <span className="text-red-primary">Finder</span>
            </p>
            <p className="text-[11px] font-semibold tracking-widest2 text-ink-muted">
              BY <span className="text-red-primary">ASG</span>
            </p>
          </div>
        </div>

        {items.map(({ id, label, Icon, active, onClick, badge }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            aria-current={active ? "page" : undefined}
            aria-label={badge > 0 ? `${label} (${badge} saved)` : label}
            className={cn(
              "relative flex min-w-[72px] flex-col items-center gap-1 rounded-2xl px-3 py-2 text-[11px] font-semibold transition-colors duration-200 ease-out",
              "lg:min-w-0 lg:flex-row lg:gap-3 lg:px-4 lg:py-3 lg:text-[14px]",
              active
                ? "text-red-bright lg:bg-red-primary/10"
                : "text-ink-muted hover:text-ink-primary lg:hover:bg-white/5"
            )}
          >
            <span className="relative">
              <Icon className="h-[22px] w-[22px]" />
              {badge > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-primary px-1 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </span>
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}
