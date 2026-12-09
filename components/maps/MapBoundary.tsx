"use client";

import { Component, type ReactNode } from "react";

// A map failure shows a small placeholder instead of the Next.js error overlay.
export default class MapBoundary extends Component<{ children: ReactNode; className?: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Intentionally silent: the rest of the page keeps working without the map.
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className={`flex items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-sm text-stone-600 ${this.props.className ?? "h-56 w-full"}`}
        >
          Map unavailable
        </div>
      );
    }
    return this.props.children;
  }
}
