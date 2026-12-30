"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Overview"], ["/shortlist", "Shortlist"], ["/companies", "Companies"], ["/contacts", "Contacts"], ["/follow-ups", "Follow-ups"], ["/duplicates", "Duplicates"]] as const;
export function Nav() {
  const path = usePathname();
  const flip = () => { const el = document.documentElement, t = el.dataset.theme === "dark" ? "light" : "dark"; el.dataset.theme = t; localStorage.setItem("theme", t); };
  return (
    <header className="border-b border-line bg-panel">
      <nav aria-label="Main" className="mx-auto flex max-w-[1240px] items-center gap-1 px-2 sm:px-4">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {LINKS.map(([href, label]) => {
            const on = href === "/" ? path === "/" : path.startsWith(href);
            return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`whitespace-nowrap border-b-2 px-2.5 py-3 ${on ? "border-accent font-semibold" : "border-transparent text-mute hover:text-ink"}`}>{label}</Link>;
          })}
        </div>
        <button type="button" onClick={flip} className="btn shrink-0"><span className="dark:hidden">Dark</span><span className="hidden dark:inline">Light</span></button>
      </nav>
    </header>
  );
}
