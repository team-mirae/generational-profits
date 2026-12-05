"use client";
import "@team-mirae/superpos/superpos.css";
import { AppShell, FontLinks, LanguageToast, SettingsProvider, UrlProvider, icons, type RenderLink, type UrlAdapter } from "@team-mirae/superpos";
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { setToken } from "@/lib/client";
import { Lockup } from "./Brand";
import { MarketPrefsProvider } from "./MarketPrefs";

/** superpos's URL state, driven by the Next.js router. */
function useNextAdapter(): UrlAdapter {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const listeners = useRef(new Set<() => void>());
  const adapter = useMemo<UrlAdapter>(() => ({
    get: () => (typeof window === "undefined" ? "/" : window.location.pathname + window.location.search + window.location.hash),
    push: (href) => router.push(href, { scroll: false }),
    replace: (href) => router.replace(href, { scroll: false }),
    subscribe: (fn) => {
      listeners.current.add(fn);
      return () => listeners.current.delete(fn);
    },
  }), [router]);
  useEffect(() => {
    for (const fn of listeners.current) fn();
  }, [pathname, search]);
  return adapter;
}

const renderLink: RenderLink = ({ href, className, children, ...rest }) => (
  <NextLink href={href} className={className} aria-current={rest["aria-current"]}>
    {children}
  </NextLink>
);

const NAV = [
  { href: "/trade", label: "Trade", icon: icons.ChartCandlestick },
  { href: "/orders", label: "Orders", icon: icons.ListOrdered },
  { href: "/positions", label: "Positions", icon: icons.Wallet },
  { href: "/developers", label: "Developers", icon: icons.Braces },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const adapter = useNextAdapter();
  const router = useRouter();
  return (
    <UrlProvider adapter={adapter}>
      <SettingsProvider>
        <MarketPrefsProvider>
          <FontLinks />
          <AppShell
            nav={NAV}
            brand={<Lockup />}
            renderLink={renderLink}
            account={{
              name: "Demo trader",
              profileHref: "/settings",
              settingsHref: "/settings",
              onSignOut: () => {
                setToken(null);
                router.push("/trade");
              },
            }}
          >
            {children}
            <LanguageToast />
          </AppShell>
        </MarketPrefsProvider>
      </SettingsProvider>
    </UrlProvider>
  );
}
