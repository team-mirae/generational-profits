"use client";
import { Button, InlineNotice, PageHeader, Table, UrlSegmented, codecs, useFormat, useUrlParam } from "@team-mirae/superpos";
import { useState } from "react";
import { ConfirmTrade } from "@/components/ConfirmTrade";
import { Px } from "@/components/Figures";
import { useRouter } from "next/navigation";
import { api, usePoll } from "@/lib/client";
import type { Instrument, Order } from "@/lib/contract";
import { formatPrice } from "@/lib/format";

const STATUSES = ["all", "open", "filled", "cancelled", "rejected"] as const;

export function OrdersView() {
  const router = useRouter();
  const [status] = useUrlParam("status", codecs.oneOf(STATUSES), "all");
  const { data: orders, loading, error, reload } = usePoll<Order[]>(`/orders${status === "all" ? "" : `?status=${status}`}`, 3000);
  const { data: instruments } = usePoll<Instrument[]>("/instruments", 0);
  const [notice, setNotice] = useState<string | null>(null);
  const fmt = useFormat();
  const inst = (id: string) => instruments?.find((i) => i.id === id);

  const cancel = async (o: Order) => {
    try {
      await api<Order>(`/orders/${encodeURIComponent(o.id)}`, { method: "DELETE" });
      setNotice(null);
      void reload();
    } catch (e) {
      setNotice(`Couldn't cancel: ${e instanceof Error ? e.message : e}`);
    }
  };

  return (
    <div className="gp-page">
      <PageHeader title="Orders" />
      <UrlSegmented label="Status" param="status" defaultValue="all" options={STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) })) as never} />
      {notice && <InlineNotice tone="error" onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
      {error && <InlineNotice tone="error">Couldn&apos;t load orders: {error}</InlineNotice>}
      <p className="gp-hint"><kbd>⌘</kbd> or <kbd>Ctrl</kbd>+click Cancel to cancel without the confirmation step.</p>
      <div className="gp-scroll">
        <Table
          label="Orders"
          loading={loading && !orders}
          rows={orders ?? []}
          rowKey={(o) => o.id}
          empty={{ reason: status === "all" ? "No orders yet." : `No ${status} orders.`, action: <Button onClick={() => router.push("/trade")}>Go to Trade</Button> }}
          columns={[
            { key: "time", header: "Placed", cell: (o) => <span className="num">{fmt.dateTime(o.createdAt, { seconds: true })}</span> },
            { key: "instrument", header: "Instrument", cell: (o) => o.instrumentId },
            { key: "side", header: "Side", cell: (o) => <span className={o.side === "buy" ? "up" : "down"}>{o.side === "buy" ? "Buy" : "Sell"}</span> },
            { key: "type", header: "Type", cell: (o) => (o.type === "limit" ? "Limit" : "Market") },
            { key: "qty", header: "Quantity", numeric: true, cell: (o) => <span className="num">{o.filledQuantity} / {o.quantity}</span> },
            { key: "price", header: "Limit", numeric: true, cell: (o) => (o.type === "market" ? <span className="subtle">Market</span> : <Px value={o.price} inst={inst(o.instrumentId)} />) },
            { key: "fill", header: "Avg. fill", numeric: true, cell: (o) => <Px value={o.averageFillPrice} inst={inst(o.instrumentId)} /> },
            { key: "fee", header: "Fee", numeric: true, cell: (o) => <span className="num">{formatPrice(o.fee)}</span> },
            { key: "status", header: "Status", cell: (o) => (o.status === "rejected" ? `Rejected: ${o.rejectReason}` : o.status[0].toUpperCase() + o.status.slice(1)) },
            {
              key: "actions", header: "Actions", hideHeader: true,
              cell: (o) => o.status === "open"
                ? <ConfirmTrade quiet label="Cancel" question={`Cancel ${o.side} ${o.quantity} ${o.instrumentId}?`} onConfirm={() => cancel(o)} />
                : null,
            },
          ]}
        />
      </div>
    </div>
  );
}
