"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  FileText,
  Home,
  LockKeyhole,
  PenLine,
  BriefcaseBusiness,
  MessageSquare,
  Settings,
} from "lucide-react";

export function AppNavigation() {
  const path = usePathname();
  return (
    <aside className="sidebar">
      <Link href="/" className="brand">
        <span className="brand-symbol">
          <PenLine size={22} />
        </span>
        <span>
          scribe<span className="brand-caption">YOUR NEXT CHAPTER</span>
        </span>
      </Link>
      <p className="nav-label">WORKSPACE</p>
      <nav aria-label="Main navigation">
        {[
          { href: "/", label: "Overview", Icon: Home },
          {
            href: "/applications",
            label: "Applications",
            Icon: BriefcaseBusiness,
          },
          { href: "/master-resume", label: "Master résumé", Icon: FileText },
          { href: "/career", label: "Career knowledge", Icon: BookOpen },
          { href: "/answers", label: "Answer bank", Icon: MessageSquare },
          { href: "/settings", label: "Settings & usage", Icon: Settings },
        ].map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={
              path === href ||
              (href === "/applications" && path.startsWith("/applications/"))
                ? "page"
                : undefined
            }
          >
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="upcoming">
        <p className="nav-label">COMING NEXT</p>
        <span>Tailoring & PDF export</span>
      </div>
      <div className="local-note">
        <LockKeyhole size={17} />
        <div>
          <strong>Private by default</strong>
          <p>
            Stored on your computer.
            <br />
            Paid AI requires opt-in.
          </p>
        </div>
      </div>
    </aside>
  );
}
