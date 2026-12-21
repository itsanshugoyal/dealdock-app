"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { parseMoneyInput, type DealType } from "@dealdock/core";
import { whoFrom } from "../lib/deals";
import { errorMessage } from "../lib/snapshot";
import { appStore, useMoneyContext, type DemoLedgerEntry } from "../lib/use-demo";
import { Button } from "./ui/button";
import { DealTypeSelect, MONEY_INPUT_ERROR, MoneyField, TextArea, TextField, moneyFieldText } from "./ui/field";
import { dayKey } from "../lib/format";
import { Sheet } from "./ui/sheet";
import { toast, toastAction } from "./ui/toast";

interface SaleForm { amount: string; dealType: DealType; note: string; day: string }

/**
 * "Edit sale" in Revenue: what was actually paid, the offer type and a note.
 * Sales are recorded from a conversation with "Record a deal" (deals.tsx).
 * `entry` is null while the sheet is closed.
 */
export function SaleSheet({ open, onClose, entry }: { open: boolean; onClose: () => void; entry: DemoLedgerEntry | null }) {
  const { timezone } = useMoneyContext();
  const handle = entry?.handle ?? null;
  const today = dayKey(Date.now(), timezone);
  const initial: SaleForm = { amount: moneyFieldText(entry?.amountMinor), dealType: entry?.dealType ?? "brand", note: entry?.note ?? "", day: entry ? dayKey(entry.closedAt, timezone) : today };
  const start = useRef(initial);
  start.current = initial;
  const startKey = `${entry?.id ?? ""}|${initial.amount}|${initial.dealType}|${initial.note}|${initial.day}`;
  const [form, setForm] = useState<SaleForm>(initial);
  const [error, setError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(start.current);
    setError(null);
    setDayError(null);
    setFailed(null);
    // Resets when the sheet opens and when what it starts from changes; `startKey` covers the entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startKey]);

  const set = <K extends keyof SaleForm>(key: K, value: SaleForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const dirty = form.amount !== initial.amount || form.dealType !== initial.dealType || form.note !== initial.note || form.day !== initial.day;

  const submit = async () => {
    const minor = parseMoneyInput(form.amount);
    if (!minor || minor <= 0) { setError(MONEY_INPUT_ERROR); return; }
    // Pinned 6: the day it arrived, never a future one.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.day) || form.day > today) { setDayError("Choose today or an earlier day."); return; }
    if (!entry) return;
    setBusy(true);
    setError(null);
    setFailed(null);
    const id = entry.id;
    const before = { amountMinor: entry.amountMinor, dealType: entry.dealType, note: entry.note ?? "", ...(form.day !== initial.day ? { closedOn: initial.day } : {}) };
    try {
      await appStore.updateLedger(entry.id, { amountMinor: minor, dealType: form.dealType, note: form.note.trim() || undefined, ...(form.day !== initial.day ? { closedOn: form.day } : {}) });
      toast(`Saved ${entry.counterpartyName?.trim() || whoFrom(entry.handle, entry.threadId != null)}'s sale`, { tone: "success", action: { label: "Undo", onClick: () => void toastAction(() => appStore.updateLedger(id, before), { fallback: "Couldn't undo that." }) } });
      onClose();
    } catch (failure) {
      setFailed(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit sale"
      description={handle === null ? undefined : <>With <bdi>{entry?.counterpartyName?.trim() || whoFrom(handle, entry?.threadId != null)}</bdi>{entry?.dealTitle ? <> · from the deal &ldquo;{entry.dealTitle}&rdquo;</> : null}</>}
      placement="side"
      dirty={dirty && !busy}
      footer={<Button variant="primary" loading={busy} loadingLabel="Saving…" onClick={() => void submit()}>Save</Button>}
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <MoneyField
          label="Amount that reached you"
          value={form.amount}
          onChange={(text) => set("amount", text)}
          error={error}
          placeholder="45000"
          helper="The fee, without GST. TDS kept by the payer still counts."
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <DealTypeSelect label="Type" value={form.dealType} onChange={(type) => set("dealType", type)} />
          <TextField label="Paid on" type="date" max={today} value={form.day} error={dayError ?? undefined} onChange={(event) => set("day", event.target.value)} />
        </div>
        <TextArea label="Note (optional)" rows={2} value={form.note} onChange={(event) => set("note", event.target.value)} placeholder="2 reels + 3 stories, paid via UPI" />
        {failed && <p role="alert" className="flex items-center gap-2 text-[13.5px] font-semibold text-danger"><CircleAlert aria-hidden size={16} className="shrink-0" />{failed}</p>}
      </form>
    </Sheet>
  );
}
