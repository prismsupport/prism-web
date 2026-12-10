import Link from "next/link";
import { Icon, LockIcon, iconFor } from "@/components/navigation/SidebarIcons";

// One sidebar item: a locked button (shows a restriction message) or a normal link.
// itemBase = the shared class string the sidebar builds from `compact`.
// onLockedClick(label) = shows the restriction message.
export default function SidebarNavItem({
  item,
  compact,
  itemBase,
  isActive,
  locked,
  count,
  health,
  onLockedClick,
}) {
  // Locked items are buttons, not links.
  // Clicking them displays a restriction message.
  if (locked) {
    return (
      <button
        type="button"
        onClick={() => onLockedClick(item.label)}
        title={
          compact
            ? `${item.label} — Access restricted`
            : "You don't have access to this section"
        }
        aria-label={`${item.label}, access restricted`}
        aria-disabled="true"
        className={`${itemBase} cursor-not-allowed transition-colors ${
          isActive
            ? "bg-white/10 text-blue-200/50"
            : "text-blue-200/40 hover:bg-white/5 hover:text-blue-200/60"
        }`}
      >
        <Icon>{iconFor(item.href)}</Icon>

        {!compact && (
          <>
            <span className="truncate">{item.label}</span>
            <LockIcon className="ml-auto h-3.5 w-3.5 shrink-0" />
          </>
        )}

        {compact && (
          <span className="absolute right-1 top-1 rounded-full bg-blue-900 p-0.5 text-blue-300">
            <LockIcon className="h-3 w-3" />
          </span>
        )}
      </button>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={isActive ? "page" : undefined}
      title={health ? health.text : undefined}
      className={`group ${itemBase} transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        isActive
          ? "bg-white/[0.18] text-white shadow-sm ring-1 ring-inset ring-white/10"
          : "text-blue-200 hover:bg-white/10 hover:text-white"
      }`}
    >
      {/* Accent bar sits inside the pill so it reads as part of it */}
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute bottom-2.5 -left-3 top-2.5 w-1 rounded-r-full bg-amber-400"
        />
      )}

      <Icon
        className={`h-5 w-5 transition-colors ${
          isActive ? "text-amber-300" : ""
        }`}
      >
        {iconFor(item.href)}
      </Icon>

      {!compact && (
        <span className="truncate">{item.label}</span>
      )}

      {count > 0 &&
        (compact ? (
          <span className="absolute right-1.5 top-1 min-w-[18px] rounded-full bg-amber-400 px-1 text-center text-[10px] font-bold leading-[18px] text-blue-950">
            {count > 99 ? "99+" : count}
          </span>
        ) : (
          <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold leading-none text-blue-950">
            {count > 99 ? "99+" : count}
          </span>
        ))}

      {health && (
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-blue-950 ${
            health.level === "error" ? "bg-red-500" : "bg-amber-400"
          } ${compact ? "absolute right-2 top-2" : "ml-auto"}`}
        >
          <span className="sr-only">{health.text}</span>
        </span>
      )}

      {compact && (
        <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
          {item.label}
          {count > 0 ? ` (${count})` : ""}
          {health ? ` — ${health.text}` : ""}
        </span>
      )}
    </Link>
  );
}