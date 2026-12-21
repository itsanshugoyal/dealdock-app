"use client";

import { Link2, Link2Off } from "lucide-react";
import type { InvoiceDto } from "@dealdock/core";
import type { MenuItem } from "../components/ui/menu";
import { toast } from "../components/ui/toast";
import { copyText } from "./clipboard";
import { errorMessage } from "./snapshot";
import { appStore } from "./use-demo";

/** The invoice's private page (flag invoiceLinks): a person copies its address and pastes it themselves. Nothing here sends it or marks the invoice sent. */

export const invoiceLinkUrl = (token: string): string => `${window.location.origin}/invoice/${encodeURIComponent(token)}`;

/** Copies the invoice's link, making it the first time. When the browser won't copy after the request, the toast offers Copy instead. */
export async function copyInvoiceLink(invoice: Pick<InvoiceDto, "id" | "linkToken">, name: string): Promise<void> {
  const done = `Link copied. Paste it to ${name}; DealDock doesn't send it.`;
  if (invoice.linkToken) { await copyText(invoiceLinkUrl(invoice.linkToken), done); return; }
  try {
    const { linkToken } = await appStore.setInvoiceLink(invoice.id, true);
    if (!linkToken) throw new Error("The link couldn't be made. Try again.");
    const url = invoiceLinkUrl(linkToken);
    try {
      await navigator.clipboard.writeText(url);
      toast(done, { tone: "success" });
    } catch {
      toast("The invoice link is ready.", { tone: "success", action: { label: "Copy link", onClick: () => void copyText(url, done) } });
    }
  } catch (failure) {
    toast(errorMessage(failure, "The link couldn't be made. Try again."), { tone: "error" });
  }
}

async function turnOff(invoice: Pick<InvoiceDto, "id">): Promise<void> {
  try {
    await appStore.setInvoiceLink(invoice.id, false);
    toast("Invoice link turned off. The old link no longer opens.", { tone: "success" });
  } catch (failure) {
    toast(errorMessage(failure, "The link is still on. Try again."), { tone: "error" });
  }
}

/** The link's items for an invoice's menu: copy it while the invoice stands, and turn it off once it exists. */
export function invoiceLinkItems(invoice: Pick<InvoiceDto, "id" | "status" | "linkToken">, name: string, disabled = false): MenuItem[] {
  return [
    ...(invoice.status === "issued" || invoice.status === "paid" ? [{ label: "Copy invoice link", icon: Link2, disabled, onSelect: () => void copyInvoiceLink(invoice, name) }] : []),
    ...(invoice.linkToken ? [{ label: "Turn off invoice link", icon: Link2Off, disabled, onSelect: () => void turnOff(invoice) }] : []),
  ];
}
