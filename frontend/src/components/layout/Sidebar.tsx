import { Crosshair } from "lucide-react";
import { NavLink } from "react-router-dom";

import { cn } from "../../lib/cn";
import {
  NAVIGATION,
  NAVIGATION_GROUPS,
  phaseLabel,
  type NavigationItem,
} from "../../lib/navigation";
import { APP_PHASE, APP_VERSION } from "../../lib/version";

function AvailableItem({ item }: { item: NavigationItem }) {
  const Icon = item.icon;
  return (
    <li>
      <NavLink
        to={item.path}
        end={item.path === "/"}
        title={item.description}
        className={({ isActive }) =>
          cn(
            "group flex h-8 items-center gap-2 border-l-2 px-2 pl-2.5 text-[13px] transition-colors duration-150",
            isActive
              ? "border-accent bg-elevated font-medium text-ink"
              : "border-transparent text-muted hover:border-edge hover:bg-elevated/70 hover:text-ink",
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              className={cn(
                "size-3.5 shrink-0",
                isActive ? "text-accent-strong" : "text-faint group-hover:text-muted",
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
            {isActive && (
              <span className="ml-auto font-mono text-3xs tracking-[0.1em] text-accent/80">
                ACTIVE
              </span>
            )}
          </>
        )}
      </NavLink>
    </li>
  );
}

function PlannedItem({ item }: { item: NavigationItem }) {
  const Icon = item.icon;
  return (
    <li>
      <div
        aria-disabled="true"
        title={`${item.description} (${phaseLabel(item)})`}
        className="flex h-8 cursor-not-allowed items-center gap-2 border-l-2 border-transparent px-2 pl-2.5 text-[13px] text-faint/80"
      >
        <Icon className="size-3.5 shrink-0 text-faint/50" aria-hidden="true" />
        <span className="truncate">{item.label}</span>
        <span className="ml-auto font-mono text-3xs tracking-[0.06em] text-faint/60">
          {item.phase === null ? "—" : `P${item.phase}`}
        </span>
      </div>
    </li>
  );
}

export function Sidebar() {
  return (
    <aside className="flex w-[236px] shrink-0 flex-col border-r border-line bg-void">
      <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-3.5">
        <div className="relative grid size-7 shrink-0 place-items-center border border-edge bg-elevated">
          <Crosshair className="size-4 text-accent" strokeWidth={1.6} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] leading-none font-semibold tracking-[0.22em] text-ink">
            BLACKSITE
          </p>
          <p className="mt-1 font-mono text-3xs tracking-[0.12em] text-faint">
            INVESTIGATION WORKSTATION
          </p>
        </div>
      </div>

      <nav
        aria-label="Primary"
        className="flex-1 overflow-y-auto px-2 py-3"
        data-testid="primary-navigation"
      >
        {NAVIGATION_GROUPS.map((group) => {
          const items = NAVIGATION.filter((item) => item.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="mb-4 last:mb-0">
              <p className="label-caps mb-1.5 px-2.5">{group}</p>
              <ul className="space-y-px">
                {items.map((item) =>
                  item.status === "available" ? (
                    <AvailableItem key={item.id} item={item} />
                  ) : (
                    <PlannedItem key={item.id} item={item} />
                  ),
                )}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line px-3.5 py-3">
        <div className="flex items-center justify-between">
          <span className="label-caps">Build</span>
          <span className="font-mono text-3xs text-muted">v{APP_VERSION}</span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="label-caps">Milestone</span>
          <span className="text-right font-mono text-3xs text-faint">{APP_PHASE}</span>
        </div>
        <p className="mt-2 border-t border-line pt-2 font-mono text-3xs leading-relaxed text-faint/70">
          LOCAL WORKSPACE · NO TELEMETRY
        </p>
      </div>
    </aside>
  );
}
