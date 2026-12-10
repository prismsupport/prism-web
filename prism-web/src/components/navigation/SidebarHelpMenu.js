"use client";

import { useState } from "react";
import { Icon } from "@/components/navigation/SidebarIcons";

const SUPPORT_EMAIL = "prismsupport01@gmail.com";

// The Help & support button and its menu. Owns only whether the menu is open.
// onShowPrivacy / onShowTerms open the dialogs, which the sidebar renders outside the aside.
export default function SidebarHelpMenu({ compact, onShowPrivacy, onShowTerms }) {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="relative">
      {helpOpen && (
        <>
          <button
            type="button"
            aria-label="Close help menu"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setHelpOpen(false)}
          />
          <div
            role="menu"
            className={`absolute z-20 w-60 overflow-hidden rounded-xl border border-white/10 bg-blue-900 shadow-xl ${
              compact ? "bottom-0 left-full ml-3" : "bottom-full left-0 mb-2"
            }`}
          >
            <a
              role="menuitem"
              href={`mailto:${SUPPORT_EMAIL}`}
              className="block border-b border-white/10 px-4 py-3 text-sm text-blue-100 hover:bg-white/10"
            >
              <span className="block font-semibold text-white">Contact support</span>
              <span className="block truncate text-xs text-blue-300">{SUPPORT_EMAIL}</span>
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                onShowPrivacy();
              }}
              className="block w-full px-4 py-2.5 text-left text-sm text-blue-100 hover:bg-white/10"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setHelpOpen(false);
                onShowTerms();
              }}
              className="block w-full px-4 py-2.5 text-left text-sm text-blue-100 hover:bg-white/10"
            >
              Terms and Conditions
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setHelpOpen(!helpOpen)}
        aria-haspopup="menu"
        aria-expanded={helpOpen}
        title={compact ? "Help & support" : undefined}
        className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-medium text-blue-200 transition-colors hover:bg-white/10 hover:text-white ${
          compact ? "justify-center px-0" : "px-3"
        }`}
      >
        <Icon>
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="4" />
          <path d="m4.93 4.93 4.24 4.24" />
          <path d="m14.83 9.17 4.24-4.24" />
          <path d="m14.83 14.83 4.24 4.24" />
          <path d="m9.17 14.83-4.24 4.24" />
        </Icon>
        {!compact && <span>Help &amp; support</span>}
      </button>
    </div>
  );
}