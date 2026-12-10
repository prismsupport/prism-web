"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { usePermissions } from "@/lib/supervisor/PermissionsContext";
import SidebarCooperative from "@/components/navigation/SidebarCooperative";
import SidebarNavItem from "@/components/navigation/SidebarNavItem";
import SidebarHelpMenu from "@/components/navigation/SidebarHelpMenu";
import { Icon, LockIcon } from "@/components/navigation/SidebarIcons";
import Logo from "@/components/ui/Logo";
import PrivacyPolicyModal from "@/components/ui/PrivacyPolicyModal";
import TermsModal from "@/components/ui/TermsModal";
import useNavCounts from "@/lib/supervisor/useNavCounts";
import useBillingHealth from "@/lib/supervisor/useBillingHealth";
import useSidebarCollapse from "@/lib/supervisor/useSidebarCollapse";
import supervisorNavItems from "./supervisorNavItems";

// Groups the flat nav list, keeping the order items were written in.
function groupItems(items) {
  const groups = [];
  items.forEach((item) => {
    const name = item.group || "";
    let group = groups.find((g) => g.name === name);
    if (!group) {
      group = { name, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  });
  return groups;
}

const NAV_GROUPS = groupItems(supervisorNavItems);

export default function SupervisorSidebar() {
  const pathname = usePathname();
  const { loading, canAccessPath, isOwner } = usePermissions();
  const counts = useNavCounts();
  const billingHealth = useBillingHealth(!loading && isOwner, pathname);

  const { collapsed, toggle } = useSidebarCollapse();
  const [lockedMessage, setLockedMessage] = useState("");
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const compact = collapsed;

  // Automatically dismiss the restriction message.
  useEffect(() => {
    if (!lockedMessage) return;

    const timeout = setTimeout(() => {
      setLockedMessage("");
    }, 3500);

    return () => clearTimeout(timeout);
  }, [lockedMessage]);

  function handleLockedClick(label) {
    setLockedMessage(
      `Access restricted: You don't have permission to access ${label}.`
    );
  }

  const itemBase = `relative flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium ${
    compact ? "justify-center px-0" : "px-3"
  }`;

  return (
    <>
      <aside
        className={`relative z-40 flex h-screen shrink-0 flex-col bg-blue-950 transition-[width] duration-200 ${
          compact ? "w-[76px]" : "w-64"
        }`}
      >
        {/* Logo */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-white/10 ${
            compact ? "justify-center" : "px-5"
          }`}
        >
          <Logo onDark compact={compact} subtitle="SUPERVISOR PORTAL" />
        </div>

        {/* Navigation */}
        <nav
          aria-label="Supervisor navigation"
          className="flex-1 overflow-y-auto px-3 py-3"
        >
          {NAV_GROUPS.map((group, groupIndex) => (
            <div
              key={group.name || groupIndex}
              role="group"
              aria-label={group.name || undefined}
              className={groupIndex > 0 ? "mt-3" : ""}
            >
              {/* Heading when expanded, a thin divider when collapsed */}
              {group.name &&
                (compact ? (
                  groupIndex > 0 && <div className="mx-3 mb-3 border-t border-white/10" />
                ) : (
                  <p className="px-3 pb-1.5 pt-2 text-xs font-semibold text-blue-300/70">
                    {group.name}
                  </p>
                ))}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                  // Avoid showing locked states before permissions are loaded.
                  const locked = !loading && !canAccessPath(item.href);
                  const count = counts[item.href] || 0;
                  const health = item.href === "/supervisor/billing" ? billingHealth : null;

                  return (
                    <SidebarNavItem
                      key={item.href}
                      item={item}
                      compact={compact}
                      itemBase={itemBase}
                      isActive={isActive}
                      locked={locked}
                      count={count}
                      health={health}
                      onLockedClick={handleLockedClick}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Restriction message */}
        {lockedMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mx-3 mb-3 rounded-lg border border-amber-400/30 bg-blue-900 px-3 py-3 text-xs leading-relaxed text-blue-100 shadow-lg"
          >
            <div className="flex items-start gap-2">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />

              <p className="min-w-0 flex-1">{lockedMessage}</p>

              <button
                type="button"
                onClick={() => setLockedMessage("")}
                aria-label="Dismiss restriction message"
                className="shrink-0 text-blue-300 hover:text-white"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <SidebarCooperative collapsed={compact} />

        {/* Help + collapse / expand */}
        <div className="shrink-0 space-y-1 border-t border-white/10 p-3">
          <SidebarHelpMenu
            compact={compact}
            onShowPrivacy={() => setShowPrivacy(true)}
            onShowTerms={() => setShowTerms(true)}
          />

          <button
            type="button"
            onClick={toggle}
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!compact}
            className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium text-blue-200 transition-colors hover:bg-white/10 hover:text-white ${
              compact ? "justify-center px-0" : "px-3"
            }`}
          >
            <Icon>
              {compact ? (
                <>
                  <path d="m6 17 5-5-5-5" />
                  <path d="m13 17 5-5-5-5" />
                </>
              ) : (
                <>
                  <path d="m11 17-5-5 5-5" />
                  <path d="m18 17-5-5 5-5" />
                </>
              )}
            </Icon>

            {!compact && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Rendered outside the aside: its transform would otherwise trap fixed modals */}
      {showPrivacy && <PrivacyPolicyModal onClose={() => setShowPrivacy(false)} />}
      {showTerms && (
        <TermsModal onClose={() => setShowTerms(false)} onAccept={() => setShowTerms(false)} />
      )}
    </>
  );
}