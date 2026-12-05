"use client";
/**
 * A trading action that confirms in place: [Buy] → "Buy 10 CL-F at −37.63? [Yes] [No]".
 *
 * ⌘+click or Ctrl+click skips the confirmation and acts at once. Ctrl counts on
 * macOS too, where Ctrl+click normally opens the context menu and fires no
 * click event, so that case is caught on `contextmenu`.
 *
 * Only for trading (place, cancel). Account and security actions must never
 * use this: they always confirm.
 */
import { useEffect, useRef, useState, type MouseEvent } from "react";

export function isBypassClick(e: { metaKey: boolean; ctrlKey: boolean }) {
  return e.metaKey || e.ctrlKey;
}

export interface ConfirmTradeProps {
  /** Button text: "Buy", "Sell", "Cancel order". */
  label: string;
  /** The question naming the trade: "Buy 10 CL-F at −37.63?" */
  question: string;
  onConfirm: () => void;
  className?: string;
  side?: "buy" | "sell";
  disabled?: boolean;
  /** Smaller, quiet styling for row actions. */
  quiet?: boolean;
}

export function ConfirmTrade({ label, question, onConfirm, className, side, disabled, quiet }: ConfirmTradeProps) {
  const [open, setOpen] = useState(false);
  const lastFire = useRef(0);
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) noRef.current?.focus();
  }, [open]);

  const fire = () => {
    const now = Date.now();
    if (now - lastFire.current < 400) return; // contextmenu + click from one press
    lastFire.current = now;
    setOpen(false);
    onConfirm();
  };

  const onClick = (e: MouseEvent) => {
    if (disabled) return;
    if (isBypassClick(e)) fire();
    else setOpen(true);
  };

  // macOS: Ctrl+click arrives as contextmenu, not click.
  const onContextMenu = (e: MouseEvent) => {
    if (disabled || !e.ctrlKey) return;
    e.preventDefault();
    fire();
  };

  if (open) {
    return (
      <div className="gp-confirm" role="group" aria-label={question} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
        <p>{question}</p>
        <button type="button" className="sp-button" data-variant="brand" onClick={fire}>
          Yes
        </button>
        <button type="button" className="sp-button" ref={noRef} onClick={() => setOpen(false)}>
          No
        </button>
      </div>
    );
  }

  return (
    // Not a hidden action: Ctrl+click on macOS arrives as contextmenu on this visible button.
    // eslint-disable-next-line superpos/no-hidden-actions
    <button
      type="button"
      className={quiet ? "sp-button" : className ?? "gp-trade-btn"}
      data-variant={quiet ? "quiet" : undefined}
      data-side={side}
      disabled={disabled}
      onClick={onClick}
      onContextMenu={onContextMenu}
      title={`${label}. ⌘ or Ctrl+click to skip confirmation`}
      aria-keyshortcuts="Control+Click Meta+Click"
    >
      {label}
    </button>
  );
}
