"use client";
import { Button, DestructiveButton, Field, LanguageSetting, PageHeader, Segmented, SettingsSection, ThemeSetting, TimeZoneSetting } from "@team-mirae/superpos";
import { useState } from "react";
import { useMarketPrefs } from "@/components/MarketPrefs";
import { setToken, usePoll, useToken } from "@/lib/client";

interface Meta { venue: string; name: string; contract: string }

export function SettingsView() {
  const { convention, setConvention } = useMarketPrefs();
  const { data: meta } = usePoll<Meta>("/meta", 0);
  const saved = useToken();
  const [draft, setDraft] = useState("");

  return (
    <div className="gp-page" style={{ maxWidth: 760 }}>
      <PageHeader title="Settings" />
      <SettingsSection title="Appearance">
        <ThemeSetting />
        <LanguageSetting />
        <TimeZoneSetting />
      </SettingsSection>
      <SettingsSection title="Market colours">
        <Segmented
          label="Up and down"
          options={[{ value: "global", label: "Green up, red down" }, { value: "kr", label: "Red up, blue down (Korea)" }]}
          value={convention}
          onChange={setConvention}
        />
      </SettingsSection>
      <SettingsSection title="Connection">
        <p style={{ margin: 0 }}>
          Venue: <strong>{meta?.name ?? "Loading…"}</strong>{meta?.venue === "mock" ? ". Orders here are simulated; no money moves." : "."}
        </p>
        <p className="gp-hint" style={{ fontSize: 14, lineHeight: "22px" }}>
          On a server trading a real venue, the API needs the server&apos;s GP_API_TOKEN. It is kept in this browser only.
        </p>
        {saved ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className="mono">Token ending …{saved.slice(-4)}</span>
            <DestructiveButton id="remove-token" confirm="Remove the API token from this browser?" onConfirm={() => setToken(null)}>
              Remove token
            </DestructiveButton>
          </div>
        ) : (
          <form
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
            onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setToken(draft.trim()); setDraft(""); } }}
          >
            <Field label="API token" type="password" autoComplete="off" value={draft} onChange={setDraft} />
            <div><Button type="submit" disabled={!draft.trim()}>Save token</Button></div>
          </form>
        )}
      </SettingsSection>
    </div>
  );
}
