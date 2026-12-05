import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { useSystem } from "../../stores/system";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";

export function AppShell() {
  const load = useSystem((s) => s.load);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="flex h-[100svh] overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </div>
      <CommandPalette />
    </div>
  );
}
