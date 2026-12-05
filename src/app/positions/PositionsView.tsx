"use client";
import { Button, InlineNotice, PageHeader, Table } from "@team-mirae/superpos";
import { Px, Signed } from "@/components/Figures";
import { useRouter } from "next/navigation";
import { usePoll } from "@/lib/client";
import type { Balance, Instrument, Position } from "@/lib/contract";
import { NA, direction, formatPct, formatPrice, isNum, relativeChange } from "@/lib/format";

/** Return on entry: N/A when the entry price is zero or negative (no meaningful base). */
function returnOnEntry(p: Position): number | null {
  const r = relativeChange(p.averagePrice, p.markPrice);
  return r === null ? null : r * Math.sign(p.quantity);
}

export function PositionsView() {
  const router = useRouter();
  const { data: positions, loading, error } = usePoll<Position[]>("/positions", 3000);
  const { data: balances } = usePoll<Balance[]>("/balances", 3000);
  const { data: instruments } = usePoll<Instrument[]>("/instruments", 0);
  const inst = (id: string) => instruments?.find((i) => i.id === id);

  return (
    <div className="gp-page">
      <PageHeader title="Positions" />
      {error && <InlineNotice tone="error">Couldn&apos;t load positions: {error}</InlineNotice>}
      <div className="gp-scroll">
        <Table
          label="Positions"
          loading={loading && !positions}
          rows={(positions ?? []).filter((p) => p.quantity !== 0 || p.realizedPnl !== 0)}
          rowKey={(p) => p.instrumentId}
          empty={{ reason: "No positions.", action: <Button onClick={() => router.push("/trade")}>Go to Trade</Button> }}
          columns={[
            { key: "instrument", header: "Instrument", cell: (p) => p.instrumentId },
            { key: "qty", header: "Quantity", numeric: true, cell: (p) => <span className="num">{p.quantity === 0 ? "Flat" : p.quantity}</span> },
            { key: "avg", header: "Avg. entry", numeric: true, cell: (p) => <Px value={p.averagePrice} inst={inst(p.instrumentId)} /> },
            { key: "mark", header: "Mark", numeric: true, cell: (p) => <Px value={p.markPrice} inst={inst(p.instrumentId)} /> },
            { key: "upnl", header: "Unrealised P&L", numeric: true, cell: (p) => <Signed value={p.unrealizedPnl} /> },
            {
              key: "ret", header: "Return", numeric: true,
              cell: (p) => {
                const r = returnOnEntry(p);
                const text = formatPct(r);
                return <span className={`num ${text === NA ? "na" : direction(r, 4)}`} title={text === NA ? "No percent return from an entry price of zero or below" : undefined}>{text}</span>;
              },
            },
            { key: "rpnl", header: "Realised P&L", numeric: true, cell: (p) => <Signed value={p.realizedPnl} /> },
            { key: "ccy", header: "Currency", cell: (p) => inst(p.instrumentId)?.currency ?? NA },
          ]}
        />
      </div>
      <h2 style={{ margin: "16px 0 0", fontSize: 20, fontWeight: 500 }}>Balances</h2>
      <div className="gp-scroll">
        <Table
          label="Balances"
          loading={!balances}
          rows={balances ?? []}
          rowKey={(b) => b.currency}
          empty={{ reason: "No balances on this venue.", action: <Button onClick={() => router.push("/settings")}>Check connection</Button> }}
          columns={[
            { key: "ccy", header: "Currency", cell: (b) => b.currency },
            { key: "total", header: "Total", numeric: true, cell: (b) => <span className="num">{formatPrice(b.total)}</span> },
            { key: "avail", header: "Available", numeric: true, cell: (b) => <span className="num">{isNum(b.available) ? formatPrice(b.available) : NA}</span> },
          ]}
        />
      </div>
    </div>
  );
}
