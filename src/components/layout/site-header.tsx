"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { SiteButtonLink } from "@/components/ui/site-button";

const navigation = [
  { href: "/about", label: "About" },
  { href: "/ministries", label: "Ministries" },
  { href: "/missions", label: "Missions" },
  { href: "/events", label: "Events" },
  { href: "/worship", label: "Worship" },
  { href: "/get-involved", label: "Get Involved" },
  { href: "/give", label: "Give" },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [open]);

  return (
    <header className="site-header shared-header">
      <Link
        className="brand brand-logo"
        href="/"
        aria-label="Salt & Light Church home"
      >
        <Image
          src="/images/brand/salt-and-light-primary.png"
          alt="Salt & Light Church"
          width={330}
          height={100}
          priority
        />
      </Link>

      <nav className="desktop-nav" aria-label="Primary navigation">
        {navigation.map((item) => (
          <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="desktop-header-cta">
        <SiteButtonLink href="/visit" variant="light">
          Plan Your Visit
        </SiteButtonLink>
      </div>

      <button
        className="mobile-menu-toggle"
        type="button"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="site-mobile-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        <span />
        <span />
        <span />
      </button>

      <div id="site-mobile-navigation" className={`mobile-menu ${open ? "mobile-menu-open" : ""}`}>
        <nav aria-label="Mobile navigation">
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
        </nav>

        <SiteButtonLink href="/visit" variant="light">
          Plan Your Visit
        </SiteButtonLink>
      </div>
    </header>
  );
}
