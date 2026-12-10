"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "prism.sidebar.collapsed";

// Owns the collapsed state of the sidebar and remembers it in localStorage.
export default function useSidebarCollapse() {
  const [collapsed, setCollapsed] = useState(false);

  // Restore the saved sidebar state.
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      setCollapsed(saved === "1");
    } else if (window.innerWidth < 1024) {
      setCollapsed(true);
    }
  }, []);

  function toggle() {
    const next = !collapsed;

    setCollapsed(next);
    localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  }

  return { collapsed, toggle };
}