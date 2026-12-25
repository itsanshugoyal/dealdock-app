"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { EMPTY_DEAL_TERMS, invoiceProof, isDealOpen, isMoneyOpen, isShortlistLive, pipelineStage, reviewMessage, senderNotes, type DealDto, type DraftChip, type DraftPurpose, type InvoiceDto, type LeadEventDto, type LearnedSignal } from "@dealdock/core";
import { Archive, ArrowDown, ArrowLeft, ArrowRight, Check, ChevronDown, Clock, Copy, Download, ExternalLink, Handshake, Hourglass, Info, Link2, Lock, MoreHorizontal, PenLine, RefreshCw, ScrollText, ShieldAlert, Sparkles, Tag as TagIcon, TriangleAlert, Undo2 } from "lucide-react";
import { useCommand } from "../lib/commands";
import { dealBrief } from "../lib/deal-brief";
import { draftAnswersUnsent, draftIsBehind, draftNotes, namesPrice } from "../lib/draft-notes";
import { atHandle, byValueDesc, chipText, confidenceReason, confidenceWords, displayName, needsYou, replyWindowInfo, textLang } from "../lib/format";
import { useMediaQuery, useMinuteClock, useOnline, useReducedMotion, useShortcut } from "../lib/keyboard";
import { conversationHref, inboxHref } from "../lib/inbox-navigation";
import { markSeen } from "../lib/inbox-seen";
import { rowNextStep, suggestionText } from "../lib/next-step";
import { withShortlist } from "../lib/shortlist";
import { errorMessage } from "../lib/snapshot";
import { runUndoable, usePendingAction } from "../lib/undo";
import { appStore, useApp, useEmailAccounts, useShortlists, useThread } from "../lib/use-demo";
import type { SendResult } from "../lib/types";
import { busyWords, ComposerWell, DockyPutIn, DRAFT_FIELD, DraftWriting, EmailHead, InvoiceChip, LeftToYouNote, SendAs, SentPanel, SendingBanner, WhyDraftSheet } from "./thread/composer";
import { SenderName, SenderWarning } from "./thread/thread-header";
import { ExclusivityWarning, Timeline } from "./thread/timeline";
export { SendingBanner, SentPanel } from "./thread/composer";
import { ThreadBanner } from "./thread/banner";
import { DealStrip } from "./thread/deal-strip";
import { ReadCard } from "./thread/read-card";
import { openReviewFor, reviewUrl } from "./brand-review";
import { deliverableName } from "../lib/deals";
import { DockyMark } from "./docky";
import { SlideToSend, VoiceProvenance } from "./kit";
import { PushPrompt } from "./pwa";
import { ConversationDeals, DealSheet } from "./deals";
import { StageControl } from "./pipeline";
import { downloadInvoice, InvoicePreviewSheet } from "./invoices";
import { Button, IconButton, buttonClasses } from "./ui/button";
import { cx } from "./ui/cx";

import { Skeleton } from "./ui/feedback";
import { Menu, type MenuItem } from "./ui/menu";

import { Chip } from "./ui/selection";
import { Avatar } from "./ui/sender";

import { toast, toastAction } from "./ui/toast";

/** Steering chips under a draft, in the order the composer offers them. */
const COMPOSER_CHIPS: DraftChip[] = ["shorter", "warmer", "more_hinglish", "quote_rate", "ask_budget", "more_formal", "decline_politely"];
/** A recap or reminder restates agreed money: quoting a rate, asking a budget or declining don't fit it. */
const PRICE_CHIPS: DraftChip[] = ["quote_rate", "ask_budget", "decline_politely"];
const PURPOSE_TEXT: Record<DraftPurpose, string> = { recap: "Terms recap", payment_reminder: "Payment reminder", invoice: "Invoice note", usage_renewal: "Usage rights", renewal: "Pitch again" };

type Phase = "editing" | "sending" | "sent";

/** One conversation: history, the draft in the creator's voice, approval, and the sale. */
export function Conversation({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const account = params?.get("account");
  const { thread, row, status, error, notFound } = useThread(id);
  const view = thread ?? row;
  const { money, timezone, threads, voice, settings, features } = useApp();
  const now = useMinuteClock();
  const locale = money.locale ?? "en-IN";

  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [phase, setPhase] = useState<Phase>("editing");
  const [result, setResult] = useState<SendResult | null>(null);
  const [learned, setLearned] = useState<LearnedSignal[]>([]);
  const [busyChip, setBusyChip] = useState<DraftChip | "regenerate" | null>(null);
  const [confirmReplace, setConfirmReplace] = useState<DraftChip | "regenerate" | number | { dealId: string; purpose: DraftPurpose; invoiceId?: string } | { instruction: string } | { anyway: true } | null>(null);
  // "Tell Docky…": a free-text steer for the next draft (the API takes up to 200 characters).
  const [instruction, setInstruction] = useState("");
  // The deal the current recap or reminder is for (a draft doesn't say), and the one being written now.
  const [purposeDeal, setPurposeDeal] = useState<string | null>(null);
  const [drafting, setDrafting] = useState<string | null>(null);
  const [asVoice, setAsVoice] = useState(false);
  // What the draft said before each rewrite, newest last: "Undo change" steps back through them until you type or send.
  const [before, setBefore] = useState<string[]>([]);
  // The draft's height when a rewrite starts, so its placeholder takes the same room.
  const [busyHeight, setBusyHeight] = useState<number | null>(null);
  // The last send didn't go: the main button says "Try again".
  const [notSent, setNotSent] = useState(false);
  // Copied out to Instagram: "I sent it in Instagram" becomes the main button.
  const [copied, setCopied] = useState(false);
  // The voice note last heard in full: a voice send approves exactly that clip, for that draft and those words.
  const [voiceClip, setVoiceClip] = useState<{ draftId: string; text: string; clipId: string } | null>(null);
  const [sheet, setSheet] = useState<"deal" | "why" | null>(params?.get("record") === "1" ? "deal" : null);
  // A payment a tool reported, being recorded as the sale: it prefills the deal sheet.
  const [recording, setRecording] = useState<LeadEventDto | null>(null);
  const [previewing, setPreviewing] = useState<InvoiceDto | null>(null);
  // The invoice a note was approved with: the sent panel says whether its PDF went too.
  const [sentInvoice, setSentInvoice] = useState<InvoiceDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The send's undo window lives in lib/undo; its length is the creator's undo setting.
  const [sendId, setSendId] = useState<string | null>(null);
  const pendingSend = usePendingAction(sendId);
  const composer = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  // Scrolling up through the conversation folds the composer to one line, so the draft never covers what
  // you're reading; reaching the end, or "Review", opens it again. Typing in it keeps it open.
  const [readingBack, setReadingBack] = useState(false);
  const readingRef = useRef(false);
  // A message that lands while you're reading back doesn't pull the page down: a pill says so (design guide 08 · B9).
  const [newBelow, setNewBelow] = useState(false);
  const seenCount = useRef<number | null>(null);
  const phone = useMediaQuery("(max-width: 767.98px)");
  // Landing on their latest message when a conversation opens is not "reading back": the composer stays open for that scroll.
  const quietUntil = useRef(0);
  // The next scroll is the page's own move to the end, not theirs.
  const ownScroll = useRef(false);
  useEffect(() => { readingRef.current = readingBack; if (!readingBack) setNewBelow(false); }, [readingBack]);
  // Focus moving into the composer (editor, steers, Regenerate, the "Replace your edits?" prompt) opens it,
  // and while you type in it, scrolling doesn't fold it.
  const [typing, setTyping] = useState(false);
  const composerRef = useRef<HTMLDivElement>(null);
  // Scrolling up to read folds the composer to one line; scrolling down to the end (or Review) opens it again.
  // Direction, not "is the end visible": folding shortens the page, the browser pulls the scroll back, and
  // an end check would then unfold it at once.
  const ready = Boolean(view);
  useEffect(() => {
    readingRef.current = false;
    setReadingBack(false);
    const end = endRef.current;
    if (!ready || !end) return;
    const positions = new WeakMap<EventTarget, number>();
    const scroller = (event: Event) => {
      const target = (event.target === document ? document.scrollingElement : event.target) as Element | null;
      // Only the scroller holding this conversation counts: not the inbox list beside it, not the editor itself.
      return !target || !target.contains(end) || editorRef.current?.contains(target) ? null : target;
    };
    const bottom = (target: Element) => target.scrollHeight - target.clientHeight;
    const reopen = () => {
      if (!readingRef.current) return;
      readingRef.current = false;
      setReadingBack(false);
      // The composer grows back over the last messages: land on the end once it has.
      requestAnimationFrame(() => requestAnimationFrame(() => end.scrollIntoView({ block: "end" })));
    };
    const onScroll = (event: Event) => {
      const target = scroller(event);
      if (!target) return;
      if (ownScroll.current || Date.now() < quietUntil.current) {
        ownScroll.current = false;
        positions.set(target, target.scrollTop);
        return;
      }
      const top = target.scrollTop;
      // A conversation opens at its end, so the first move is measured from there.
      const previous = positions.get(target) ?? bottom(target);
      positions.set(target, top);
      // Scrolling while typing in the composer (a phone keyboard, reaching its own buttons) isn't reading back.
      const active = document.activeElement;
      const working = Boolean(active && composerRef.current?.contains(active) && active.matches("textarea, input"));
      // Still at the very end: the page got shorter (a rewrite, a shorter draft) and the browser moved it, nobody scrolled up.
      const pulled = top >= bottom(target) - 2;
      if (top < previous - 4 && !working && !pulled) { readingRef.current = true; setReadingBack(true); }
      else if (top > previous && top >= bottom(target) - 8) reopen();
    };
    // At the very end a wheel turn moves nothing, so it sends no scroll event: treat it as "back to the reply".
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY <= 0) return;
      let node = event.target instanceof Element ? event.target : null;
      while (node && !(node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) && node !== document.scrollingElement) node = node.parentElement;
      const target = node ?? document.scrollingElement;
      if (target && target.contains(end) && target.scrollTop >= bottom(target) - 8) reopen();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll, { capture: true }); window.removeEventListener("wheel", onWheel); };
  }, [id, ready]);

  // The page grows after the conversation has opened: a payment or a yes is spotted, the draft or a warning arrives. Someone at
  // the end would find their newest message under the composer, so the end stays in view. Someone reading further up stays put.
  useEffect(() => {
    const node = composerRef.current;
    const end = endRef.current;
    if (!ready || !node || !end) return;
    const messages = node.previousElementSibling as HTMLElement | null;
    const measure = () => node.offsetHeight + (messages?.offsetHeight ?? 0);
    let height = measure();
    const observer = new ResizeObserver(() => {
      const now = measure();
      const grown = now - height;
      height = now;
      if (grown <= 0 || readingRef.current) return;
      let target: Element | null = end.parentElement;
      while (target && !(target.scrollHeight > target.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(target).overflowY))) target = target.parentElement;
      target ??= document.scrollingElement;
      if (!target) return;
      const below = target.scrollHeight - target.clientHeight - target.scrollTop;
      if (below > 0 && below - grown <= 8) target.scrollTop += below;
    });
    observer.observe(node);
    if (messages) observer.observe(messages);
    return () => observer.disconnect();
  }, [id, ready]);

  // Load the draft into the composer whenever a new draft (or version) arrives.
  const draft = thread?.draft ?? null;
  // An invoice's cover note sends that invoice's PDF with it (nothing of it shows while Invoices is off).
  const draftInvoice = features.invoices && draft?.invoiceId ? thread?.deals.flatMap((deal) => deal.invoices ?? []).find((invoice) => invoice.id === draft.invoiceId) ?? null : null;
  // A new draft grows the composer, which would cover the last message: scroll to the end again once it has grown.
  const revealEnd = useRef(false);
  const draftKey = draft ? `${draft.id}:${draft.version}:${draft.chosenAlternative ?? ""}` : null;
  const loadedDraft = useRef<{ thread: string; key: string | null } | null>(null);
  // Docky wrote a new reply (they wrote again, or a teammate asked) while the creator was typing: the creator's stays, and a note offers Docky's.
  const [newerDraft, setNewerDraft] = useState(false);
  const loadDraft = () => {
    setText(draft?.body ?? "");
    setEdited(false);
    setNewerDraft(false);
    setNotSent(false);
    // Someone reading back stays where they are.
    revealEnd.current = !readingRef.current;
  };
  useEffect(() => {
    // The approved words stay put until the send is settled.
    if (phase === "sending") return;
    const last = loadedDraft.current;
    if (last?.thread === id && last.key === draftKey) return;
    loadedDraft.current = { thread: id, key: draftKey };
    if (last?.thread === id && phase === "editing" && edited && text.trim()) { setNewerDraft(draft !== null); return; }
    // They answered after the reply went: the composer comes back with the next one.
    if (draft && phase === "sent") setPhase("editing");
    // A swapped draft changes the composer's height, which moves the page: that isn't reading back, which would fold it.
    if (last?.thread === id && !readingRef.current) quietUntil.current = Date.now() + 800;
    loadDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, draftKey, phase]);

  // Opening a conversation lands at the start of their latest message, so Docky's read (right under it) is in view; a new
  // message or deal after that keeps the end in view.
  const openedAt = useRef<string | null>(null);
  useEffect(() => {
    const first = openedAt.current !== id && Boolean(thread);
    if (first) {
      openedAt.current = id;
      const latest = [...(thread?.messages ?? [])].reverse().find((message) => message.direction === "inbound");
      const target = latest && thread?.dealRead ? document.querySelector(`[data-message-id="${CSS.escape(latest.id)}"]`) : null;
      if (target) { quietUntil.current = Date.now() + 800; target.scrollIntoView({ block: "start" }); return; }
      // A banner arriving in the same frame leaves this short of the end; it still isn't reading back.
      ownScroll.current = true;
    }
    const count = thread?.messages.length ?? 0;
    const arrived = !first && seenCount.current !== null && count > seenCount.current;
    seenCount.current = thread ? count : null;
    if (arrived && readingRef.current) { setNewBelow(true); return; }
    endRef.current?.scrollIntoView({ block: "end" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread?.messages.length, thread?.deals.length, id]);
  useEffect(() => { setNewBelow(false); }, [id]);
  // Reopening brings the reply box back over the last message: keep the end in view, as a new message does.
  const stateSeen = useRef<{ id: string; state: string | null }>({ id, state: null });
  useEffect(() => {
    const before = stateSeen.current;
    stateSeen.current = { id, state: view?.state ?? null };
    if (before.id !== id || before.state !== "closed" || view?.state !== "open" || readingRef.current) return;
    quietUntil.current = Date.now() + 800;
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));
  }, [id, view?.state]);
  // Opening a conversation reads it: its row in the list loses the new-message dot (lib/inbox-seen, this browser only).
  const lastInboundAt = view?.lastInboundAt ?? null;
  useEffect(() => { markSeen(id, lastInboundAt); }, [id, lastInboundAt]);
  useEffect(() => { setPhase("editing"); setResult(null); setLearned([]); setActionError(null); setAsVoice(false); setPurposeDeal(null); setBefore([]); setNotSent(false); setCopied(false); }, [id]);

  // Until settings answer, nobody knows whether this creator lets DealDock write: the composer waits, so "Approve & send" never shows and then goes.
  const permissionKnown = settings.data !== null || settings.status === "error";

  // Auto-grow the draft bubble. On phones it shows three lines until focused; "clipped" fades the third only when there's more.
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const node = composer.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 320)}px`;
    setClipped(node.scrollHeight > node.clientHeight + 1);
    if (revealEnd.current) { revealEnd.current = false; endRef.current?.scrollIntoView({ block: "end" }); }
  }, [text, phase, typing, permissionKnown]);

  const windowInfo = view ? replyWindowInfo(view.replyWindow, now || Date.now(), "header") : null;
  const reviewItem = view?.routedTo === "review_queue";
  const email = view?.channel === "email";
  // An email thread belongs to its creator's account but sends from their Gmail inbox: that inbox's health is what matters.
  const inboxes = useEmailAccounts(email);
  // A Gmail-only creator's inbox owns its threads itself.
  const inbox = email ? inboxes.data?.accounts.find((item) => (item.ownerAccountId ?? item.id) === view?.igAccountId) : undefined;
  const accountConnection = email ? undefined : settings.data?.accounts.find((item) => item.id === view?.igAccountId);
  const needsReconnect = email ? inbox?.status === "token_expired" : Boolean(accountConnection && accountConnection.status !== "active");
  const recipient = view ? atHandle(view.handle) : "";
  const scam = Boolean(view?.scamReason);
  // Who is writing, next to what they wrote: a company pitch from a personal address or a tiny account (core senderNotes).
  const theirWords = (view?.messages ?? []).filter((message) => message.direction === "inbound" && message.text).slice(-10).map((message) => message.text).join("\n");
  const senderChecks = view && !scam && view.topLabel === "brand_deal" ? senderNotes({ channel: view.channel, handle: view.handle, text: theirWords, followerCount: view.participant?.followerCount ?? null, verified: view.participant?.verified ?? null }) : [];
  const brief = view ? dealBrief(view, now || Date.now(), features.dealRead) : null;
  const writingConsent = settings.data?.voiceConsent.find((item) => item.igAccountId === view?.igAccountId)?.consented;
  // A closed conversation still takes a recap or a payment reminder for one of its deals.
  const canReply = Boolean(view && permissionKnown && (view.state !== "closed" || draft?.purpose) && !reviewItem && windowInfo?.canSend && !needsReconnect && writingConsent !== false);
  const online = useOnline();
  const voiceSend = asVoice && Boolean(view?.canSendVoice);
  const voiceClipId = voiceClip && voiceClip.draftId === draft?.id && voiceClip.text === text.trim() ? voiceClip.clipId : null;
  // Inbox guide 02: offline, nothing is queued, so sending waits until the person is back. A voice note waits for a listen.
  // A draft reaches the field a moment after the composer opens; the send button doesn't start dimmed and fade in for that.
  const filling = Boolean(draft?.body.trim()) && !text && !edited && phase === "editing";
  const sendDisabled = (!text.trim() && !filling) || !draft || busyChip !== null || Boolean(view?.sendInFlight) || !online || (voiceSend && !voiceClipId);
  // Docky's read: "Use in reply" rewrites the draft to quote the creator's own price (the API takes the instruction).
  const quoteInReply = canReply && draft && !draft.purpose && phase === "editing" ? (steer: string) => void regenerate("regenerate", false, steer) : null;

  // Neighbours for "next conversation".
  const queue = useMemo(() => threads.filter((t) => needsYou(t) && (!account || t.igAccountId === account)).sort(byValueDesc), [threads, account]);
  const next = queue.find((t) => t.id !== id) ?? null;

  const navigation = params ?? new URLSearchParams();
  const backHref = inboxHref(navigation);
  const creatorHandle = settings.data?.accounts.find((item) => item.id === view?.igAccountId)?.handle ?? null;
  // The creator's private rate-card link, when they made one: a brand reply can share it in one tap.
  const rateCardToken = settings.data?.accounts.find((item) => item.id === view?.igAccountId)?.rateCardToken ?? null;
  const rateCardUrl = rateCardToken && typeof window !== "undefined" ? `${window.location.origin}/rates/${encodeURIComponent(rateCardToken)}` : null;
  // Brand review (flag brandReview): an open approval link on this conversation's deals goes into the reply in one tap.
  const openReview = features.brandReview && thread && typeof window !== "undefined" ? openReviewFor(thread.deals, now || Date.now()) : null;
  const openReviewUrl = openReview ? reviewUrl(openReview.link.token) : null;

  // The store applies every write below to this conversation itself; nothing here reloads it.
  // Leave to me: the topic this draft left to the creator. Once they asked for an answer, new takes on the same message stay answers.
  const left = features.leaveToMe ? draft?.context?.leftToYou ?? null : null;
  const answering = useRef<number | null>(null);

  async function regenerate(chip: DraftChip | "regenerate", force = false, steer?: string, anyway = false) {
    if (!view) return;
    if (edited && !force) { setConfirmReplace(anyway ? { anyway: true } : steer ? { instruction: steer } : chip); return; }
    const typed = edited;
    if (anyway || steer) answering.current = view.lastInboundAt;
    const answerAnyway = features.leaveToMe && !draft?.purpose && (anyway || (Boolean(draft) && !left && (chip !== "regenerate" || (answering.current !== null && answering.current === view.lastInboundAt))));
    setConfirmReplace(null);
    // They agreed to replace it, so the new draft may load over it.
    setEdited(false);
    setBusyHeight(composer.current?.offsetHeight ?? null);
    setBusyChip(chip);
    setActionError(null);
    const was = text;
    // A chip or a note changes the words on screen (an undone rewrite included); "Regenerate" writes a new reply.
    const changes = (chip !== "regenerate" || Boolean(steer)) && !left && !draft?.purpose && was.trim().length > 0 && was.trim().length <= 4_000;
    // Steering a recap, reminder or invoice note keeps its job, its deal and its invoice.
    const dealId = draftInvoice?.dealId ?? draft?.dealId ?? purposeDeal ?? thread?.deals.find(isDealOpen)?.id;
    const job = draft?.purpose && dealId ? { purpose: draft.purpose, dealId, ...(draft.invoiceId ? { invoiceId: draft.invoiceId } : {}) } : {};
    try {
      await appStore.generateDraft(view.id, { ...(chip === "regenerate" ? {} : { chips: [chip] }), ...(steer ? { instruction: steer.slice(0, 200) } : {}), ...(changes ? { current: was.trim() } : {}), ...(answerAnyway ? { answerAnyway } : {}), ...job });
      if (steer) setInstruction("");
      if (draft && was.trim()) setBefore((items) => [...items, was]);
    } catch (failure) {
      setEdited(typed);
      setActionError(errorMessage(failure, "DealDock couldn't write a draft right now."));
    } finally {
      setBusyChip(null);
    }
  }

  /** A deal's recap, payment reminder or invoice note, as a draft in the composer for the creator to approve. */
  async function draftFor(deal: DealDto, purpose: DraftPurpose, invoiceId?: string, force = false) {
    if (!view || phase === "sending") return;
    if (edited && !force) { setConfirmReplace({ dealId: deal.id, purpose, invoiceId }); return; }
    setConfirmReplace(null);
    const typed = edited;
    setEdited(false);
    setPurposeDeal(deal.id);
    setDrafting(deal.id);
    setActionError(null);
    setResult(null);
    setBefore([]);
    setPhase("editing");
    try {
      await appStore.generateDraft(view.id, { purpose, dealId: deal.id, ...(invoiceId ? { invoiceId } : {}) });
    } catch (failure) {
      setEdited(typed);
      // The composer may be hidden (a closed conversation), so the failure is a toast.
      toast(errorMessage(failure, "DealDock couldn't write that message right now."), { tone: "error" });
    } finally {
      setDrafting(null);
    }
  }

  // Revenue's and Today's "Remind" open the conversation with ?remind=<deal>: draft it once, then drop the parameter.
  const remindId = params?.get("remind") ?? null;
  const reminded = useRef<string | null>(null);
  useEffect(() => {
    if (!remindId || !thread || reminded.current === remindId) return;
    reminded.current = remindId;
    const deal = thread.deals.find((item) => item.id === remindId && isMoneyOpen(item));
    if (deal) void draftFor(deal, "payment_reminder");
    const rest = new URLSearchParams(params?.toString() ?? "");
    rest.delete("remind");
    router.replace(`/thread/${encodeURIComponent(id)}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remindId, thread]);

  // Today's "Draft a pitch" opens the conversation with ?pitch=<deal>: draft the renewal once, then drop the parameter.
  const pitchId = params?.get("pitch") ?? null;
  const pitched = useRef<string | null>(null);
  useEffect(() => {
    if (!pitchId || !thread || pitched.current === pitchId) return;
    pitched.current = pitchId;
    const deal = thread.deals.find((item) => item.id === pitchId && item.stage === "paid");
    if (deal) void draftFor(deal, "renewal");
    const rest = new URLSearchParams(params?.toString() ?? "");
    rest.delete("pitch");
    router.replace(`/thread/${encodeURIComponent(id)}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pitchId, thread]);

  // Today's "Draft renewal" for usage rights opens the conversation with ?usage=<deal>: draft the note once, then drop the parameter.
  const usageId = params?.get("usage") ?? null;
  const usageNoted = useRef<string | null>(null);
  useEffect(() => {
    if (!usageId || !thread || usageNoted.current === usageId) return;
    usageNoted.current = usageId;
    // Usage rights outlast the payment: any deal that wasn't cancelled.
    const deal = thread.deals.find((item) => item.id === usageId && item.stage !== "cancelled");
    if (deal) void draftFor(deal, "usage_renewal");
    const rest = new URLSearchParams(params?.toString() ?? "");
    rest.delete("usage");
    router.replace(`/thread/${encodeURIComponent(id)}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usageId, thread]);

  // "Put the link in the reply" on a shortlist opens the conversation with ?shortlist=<id>: its line goes under the draft, then the parameter is dropped.
  const shortlistId = features.brandShortlist ? params?.get("shortlist") ?? null : null;
  const shortlists = useShortlists(shortlistId !== null);
  const shortlisted = useRef<string | null>(null);
  useEffect(() => {
    if (!shortlistId || !thread || !shortlists.data || shortlisted.current === shortlistId) return;
    shortlisted.current = shortlistId;
    const row = shortlists.data.find((item) => item.id === shortlistId);
    if (row && isShortlistLive(row, Date.now())) {
      const url = `${window.location.origin}/s/${encodeURIComponent(row.token)}`;
      setText((current) => withShortlist(current, row.creators.length, url));
      setEdited(true);
      toast("The link is in your reply. Read it before you send it.", { tone: "success" });
    } else {
      toast("That link isn't on any more. Make a new one.", { tone: "error" });
    }
    const rest = new URLSearchParams(params?.toString() ?? "");
    rest.delete("shortlist");
    router.replace(`/thread/${encodeURIComponent(id)}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortlistId, thread, shortlists.data]);

  // Today's "Edit" on the reply it lines up opens the conversation with ?edit=1: put the cursor at the end of the draft, then drop the parameter.
  const editFirst = params?.get("edit") === "1";
  const editFocused = useRef(false);
  useEffect(() => {
    const box = composer.current;
    if (!editFirst || !thread || !box || editFocused.current) return;
    editFocused.current = true;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
    const rest = new URLSearchParams(params?.toString() ?? "");
    rest.delete("edit");
    router.replace(`/thread/${encodeURIComponent(id)}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editFirst, thread]);

  /** Closed reply window: copy the draft, then send it from Instagram. Copied inside the click, before the new tab takes focus. */
  function copyDraft() {
    if (!navigator.clipboard) { toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }); return; }
    // Copying a renewal pitch out to Instagram is pitching them: the brand leaves Today's "Pitch again".
    const renewal = draft?.purpose === "renewal" ? draft.dealId ?? purposeDeal : null;
    void navigator.clipboard.writeText(text.trim()).then(
      () => {
        // The composer says so itself (copied); a toast would cover its buttons.
        setCopied(true);
        if (renewal) void appStore.handleRenewal(renewal, "copied").catch(() => toast("Copied, but DealDock couldn't take it off Today. Use Not now there.", { tone: "error" }));
      },
      () => toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }),
    );
  }

  /** "Send your rates": the rate-card link goes into the draft on its own line, with no new draft written. */
  function addRateCard() {
    if (!rateCardUrl) return;
    setText((current) => (current.includes(rateCardUrl) ? current : `${current.trimEnd()}${current.trim() ? "\n" : ""}${rateCardUrl}`));
    setEdited(true);
    composer.current?.focus();
  }

  /** The approval link, with a line saying what it is, as its own paragraph. Still a draft: the creator sends it. */
  function addApprovalLink() {
    if (!openReview || !openReviewUrl) return;
    const line = reviewMessage(deliverableName(openReview.item.label), openReviewUrl, openReview.link.round);
    setText((current) => (current.includes(openReviewUrl) ? current : `${current.trimEnd()}${current.trim() ? "\n\n" : ""}${line}`));
    setEdited(true);
    composer.current?.focus();
  }

  async function chooseAlternative(index: number, force = false) {
    if (!view || !draft) return;
    if (edited && !force) { setConfirmReplace(index); return; }
    setConfirmReplace(null);
    const typed = edited;
    setEdited(false);
    setBusyHeight(composer.current?.offsetHeight ?? null);
    setBusyChip("regenerate");
    setActionError(null);
    const was = text;
    try {
      await appStore.chooseAlternative(view.id, { draftId: draft.id, alternative: index });
      if (was.trim()) setBefore((items) => [...items, was]);
    } catch (failure) {
      setEdited(typed);
      setActionError(errorMessage(failure, "Couldn't switch to that option. Try again."));
    } finally {
      setBusyChip(null);
    }
  }

  /** Puts back what the draft said before the last rewrite; three rewrites deep, it steps back one at a time. */
  function undoChange() {
    const last = before.at(-1);
    if (last === undefined) return;
    setBefore(before.slice(0, -1));
    setText(last);
    setEdited(false);
  }
  const typeDraft = (value: string) => { setText(value); setEdited(true); if (before.length) setBefore([]); };

  /** A reply that didn't go needs its composer on screen, whatever the page scrolled to while it was sending. */
  function openComposer() {
    readingRef.current = false;
    setReadingBack(false);
    quietUntil.current = Date.now() + 800;
  }

  function approve() {
    if (!view || sendDisabled || !text.trim() || phase !== "editing") return;
    const finalText = text.trim();
    const handle = view.handle;
    // What is approved is this draft, after reading up to this message; both are checked again when the undo window ends.
    const approved = { draftId: draft?.id, seenInboundAt: view.lastInboundAt };
    setSentInvoice(draftInvoice);
    setPhase("sending");
    setActionError(null);
    setNotSent(false);
    const pending = runUndoable({
      kind: "send",
      toast: false,
      message: `Sending to ${atHandle(handle)}`,
      commit: async () => {
        const sent = await appStore.send(view.id, finalText, { ...approved, asVoice: voiceSend, voiceClipId: voiceClipId ?? undefined });
        setResult(sent);
        setLearned(sent.learned ?? []);
      },
      onUndo: () => { setPhase("editing"); },
    });
    setSendId(pending.id);
    void pending.outcome.then((outcome) => {
      setSendId(null);
      if (outcome.status === "committed") { setPhase("sent"); setText(""); setBefore([]); }
      else if (outcome.status === "failed") { openComposer(); setPhase("editing"); setNotSent(true); setActionError(errorMessage(outcome.error, view.channel === "email" ? "The email wasn't sent. Try again." : "Instagram didn't accept this reply. It was not sent.")); }
      else if (outcome.status === "cancelled") { openComposer(); setPhase("editing"); setNotSent(true); setActionError(outcome.reason === "offline" ? "You went offline, so nothing was sent. Your draft is still here." : "Not sent. Your draft is still here."); }
      else setPhase("editing");
    });
  }

  async function moveTo(state: "open" | "waiting" | "closed") {
    if (!view) return;
    await toastAction(() => appStore.setState(view.id, state), {
      success: state === "waiting" ? `Moved to Waiting. DealDock will draft a follow-up if ${atHandle(view.handle)} goes quiet.` : state === "open" ? "Back in your inbox." : "Conversation closed.",
      fallback: "That didn't save. Try again.",
    });
  }
  /** Closing is neutral and undoable: the toast's Undo reopens it. */
  function closeConversation() {
    if (!view) return;
    const handle = view.handle;
    void appStore.setState(view.id, "closed").then(
      () => toast(`Closed the conversation with ${atHandle(handle)}.`, { action: { label: "Undo", onClick: () => void appStore.setState(id, "open") } }),
      () => toast("That didn't save. Try again.", { tone: "error" }),
    );
  }
  /** "I sent it in Instagram": the person sent the reply there themselves. Records it (nothing is sent by DealDock) and moves the thread to Waiting. */
  async function sentInInstagram() {
    if (!view) return;
    try {
      await appStore.markSentElsewhere(view.id);
      toast("Marked as sent. Moved to Waiting.", { tone: "success", action: { label: "Undo", onClick: () => void appStore.setState(id, "open") } });
    } catch (failure) {
      toast(errorMessage(failure, "That didn't save. Try again."), { tone: "error" });
    }
  }
  const toggleWaiting = () => { if (view && view.state !== "closed") void moveTo(view.state === "waiting" ? "open" : "waiting"); };

  useShortcut("mod+enter", (event) => { event.preventDefault(); approve(); }, { allowInInputs: true, enabled: canReply && phase === "editing" });
  useShortcut("e", (event) => { event.preventDefault(); composer.current?.focus(); }, { enabled: canReply });
  useShortcut("r", () => void regenerate("regenerate"), { enabled: canReply && phase === "editing" });
  useShortcut("c", () => setSheet("deal"), { enabled: Boolean(view) });
  useShortcut("w", toggleWaiting, { enabled: Boolean(view) });
  // The command palette's conversation actions, for this conversation only.
  useCommand("record-sale", (detail) => { if (view && detail.threadId === id) setSheet("deal"); });
  useCommand("toggle-waiting", (detail) => { if (detail.threadId === id) toggleWaiting(); });
  useCommand("regenerate-draft", (detail) => { if (detail.threadId === id && canReply && phase === "editing") void regenerate("regenerate"); });

  if (!view) {
    if (status === "error" || notFound) {
      return (
        <div className="flex min-h-[70dvh] flex-col items-center justify-center px-8 text-center">
          <span aria-hidden className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-ink-3 shadow-card"><Info size={24} /></span>
          <h1 className="text-title text-ink">This conversation isn&apos;t available.</h1>
          <p className="mt-1 max-w-sm text-body text-ink-2">{notFound ? "It may belong to another workspace, or it was deleted." : error}</p>
          <Link href={backHref} className={buttonClasses({ variant: "primary", className: "mt-5" })}>Back to inbox</Link>
        </div>
      );
    }
    return <ConversationSkeleton />;
  }

  const name = displayName(view.participant, view.handle);
  const classification = view.messages.find((message) => message.classification)?.classification ?? null;
  // Docky's read sits under the message it reads (the newest from them when the read doesn't name one), and folds once a reply goes after it.
  const readMessage = (brief?.read && view.messages.find((message) => message.id === brief.read!.messageId)) || [...view.messages].reverse().find((message) => message.direction === "inbound") || null;
  const readMessageId = readMessage?.id ?? null;
  const readAt = readMessage?.sentAt ?? 0;
  const replies = view.messages.filter((message) => message.direction === "outbound" && message.text).map((message) => ({ at: message.sentAt, text: message.text ?? "" }));
  // The match shown on drafts comes from data already loaded, never a fetch of the whole voice studio.
  const voiceMatch = voice.data?.igAccountId === view.igAccountId ? voice.data.metrics.voiceMatchPct : null;
  const draftTitle = draft?.purpose ? PURPOSE_TEXT[draft.purpose] : left ? "Your holding line" : view.state === "waiting" && !view.unreplied ? "Follow-up" : email ? "Email reply" : "Draft reply";
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const folded = readingBack && !phone && !typing && Boolean(draft) && phase === "editing" && confirmReplace === null && !busyChip;
  // Asked before a new draft replaces the creator's edits, in either composer.
  const replaceAlert = confirmReplace === null ? newerDraft && (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl bg-docky-tint py-2 pl-3.5 pr-2.5 text-[13.5px] text-ink-2 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-docky)_20%,transparent)]">
      <span className="min-w-0 flex-1 basis-56"><b className="font-semibold text-ink">Docky wrote a new reply.</b> What you typed is still here.</span>
      <Button size="sm" variant="secondary" onClick={() => setNewerDraft(false)}>Keep mine</Button>
      <Button size="sm" variant="primary" onClick={() => { openComposer(); loadDraft(); }}>Use Docky&apos;s</Button>
    </div>
  ) : (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-waiting-tint py-2 pl-3.5 pr-2.5 text-[13.5px] text-ink-2 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-waiting)_28%,transparent)]">
      <TriangleAlert aria-hidden size={16} className="shrink-0 text-waiting" />
      <span className="min-w-0 flex-1 basis-56"><b className="font-semibold text-ink">Replace your edits?</b> Docky&apos;s new version would replace the changes you typed.</span>
      <Button size="sm" variant="secondary" onClick={() => setConfirmReplace(null)}>Keep mine</Button>
      <Button size="sm" variant="primary" onClick={() => {
        if (typeof confirmReplace === "number") void chooseAlternative(confirmReplace, true);
        else if (typeof confirmReplace === "object" && "anyway" in confirmReplace) void regenerate("regenerate", true, undefined, true);
        else if (typeof confirmReplace === "object" && "instruction" in confirmReplace) void regenerate("regenerate", true, confirmReplace.instruction);
        else if (typeof confirmReplace === "object") { const deal = thread?.deals.find((item) => item.id === confirmReplace.dealId); if (deal) void draftFor(deal, confirmReplace.purpose, confirmReplace.invoiceId, true); else setConfirmReplace(null); }
        else void regenerate(confirmReplace, true);
      }}>Replace</Button>
    </div>
  );

  // The composer's header: Docky's next step for this conversation (the inbox row's chip, in words).
  const step = rowNextStep(view, { accountActive: !needsReconnect, now: now || Date.now() });
  const suggestion = draft && !draft.purpose && !left ? (view.state === "waiting" && !view.unreplied ? "Docky suggests: a gentle follow-up" : suggestionText(step)) : null;
  // The voice rule that held the price back (Docky's read): the composer says it kept it.
  const holdBack = !draft?.purpose ? brief?.read?.quote?.holdBack?.replace(/[.!\s]+$/, "") ?? null : null;
  // Said only while it's true: not once the reply names a price, whoever typed it.
  const keptRule = holdBack && !namesPrice(text) ? `${holdBack.charAt(0).toLowerCase()}${holdBack.slice(1)}` : null;
  const notes = draft ? draftNotes(draft.context, text, { rateCardUrl, igAccountId: view.igAccountId, aboutYou: features.creatorKnowledge, keptRule: keptRule ? holdBack : null, behind: draftIsBehind(draft, view.messages), unsent: draftAnswersUnsent(draft, view.messages) }) : [];
  // "22h" from "Reply window · 22h left": the header's pill and the footer say it their way.
  const windowLeft = !email && windowInfo?.visible && !windowInfo.closed ? windowInfo.text.match(/·\s*(.+?) left$/)?.[1] ?? null : null;
  // The reply window matters while there's something to send: not once the reply has gone ("34m to reply" after sending misled).
  const showWindow = !email && !scam && Boolean(windowInfo?.visible) && phase !== "sent" && (view.unreplied || Boolean(draft));
  const openDeal = thread?.deals.find(isDealOpen) ?? null;
  const dealHref = openDeal && features.dealsWorkspace ? `/deals/${encodeURIComponent(openDeal.id)}` : "/ledger";
  const staged = view.routedTo === "inbox" && pipelineStage(view) !== null;
  // When the deal card already offers the creator's own price ("Quote anyway" / "Use in reply"), "Add my rate" waits in More.
  const cardQuotes = Boolean(brief?.read?.quote && quoteInReply);
  const tools: DraftChip[] = left ? [] : draft?.purpose ? ["shorter", "warmer"] : cardQuotes ? ["shorter", "warmer", "more_formal"] : ["shorter", "warmer", "more_formal", "quote_rate"];
  const moreOptions: MenuItem[] = draft && !left ? [
    ...(draft.alternatives.length > 1 ? draft.alternatives.map((_, index) => ({ label: `Option ${index + 1}`, checked: (draft.chosenAlternative ?? 0) === index, disabled: busyChip !== null, onSelect: () => void chooseAlternative(index) })) : []),
    ...COMPOSER_CHIPS.filter((chip) => !tools.includes(chip) && (draft.purpose ? !PRICE_CHIPS.includes(chip) : true)).map((chip) => ({ label: chipText(chip), disabled: busyChip !== null, onSelect: () => void regenerate(chip) })),
  ] : [];
  const editDraft = () => {
    const box = composer.current;
    if (!box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  };

  return (
    <div className="relative flex min-h-dvh min-w-0 flex-col bg-canvas lg:min-h-full">
      {/* Header: who, where, and the conversation's own actions. The deal card is pinned under it. */}
      {/* md to lg the page scrolls under the desk's sticky top bar, so the header sticks below it; lg+ scrolls inside its pane. */}
      <header className="dd-glass sticky top-0 z-30 border-b border-hairline pt-[env(safe-area-inset-top)] md:max-lg:top-[var(--dd-topbar-h)]">
        <div className="mx-auto flex min-h-[60px] max-w-[1040px] items-center gap-2 px-2 py-1.5 md:min-h-[68px] md:gap-2.5 md:px-5">
          <Link href={backHref} aria-label="Back to inbox" className="dd-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-inset lg:hidden">
            <ArrowLeft aria-hidden size={22} />
          </Link>
          <Avatar handle={view.handle} name={view.participant.name} src={view.participant.avatarUrl} size={40} channel={view.channel} />
          <div className="min-w-0 flex-1">
            {/* The sender's name is the one way in to what we know about them: a card under it. */}
            <SenderName view={view} name={name} recipient={recipient} email={email} classification={classification} scam={scam} />
            {/* Where this conversation lives and whose inbox replies from. */}
            <p className="mt-0.5 flex min-w-0 items-center gap-1 text-caption text-ink-3">
              {/* Phones read the channel off the avatar's mark, and the reply window takes the place of the pill. */}
              <span className="shrink-0 max-sm:hidden">{email ? "Email" : "Instagram DM"}</span>
              <span aria-hidden className="max-sm:hidden">·</span>
              {showWindow && windowInfo && (windowInfo.closed || windowLeft) && (
                <span className={cx("inline-flex shrink-0 items-center gap-1 font-semibold tabular-nums sm:hidden", windowInfo.closed ? "text-ink-2" : windowInfo.tone === "danger" ? "text-danger" : windowInfo.tone === "strong" ? "text-docky-ink" : "text-ink-2")}>
                  <Clock aria-hidden size={12} />{windowInfo.closed ? "Closed" : windowLeft}<span className="sr-only">{windowInfo.closed ? " reply window" : " to reply"}</span><span aria-hidden className="ml-0.5 font-normal text-ink-3">·</span>
                </span>
              )}
              {email ? <span className="min-w-0 truncate">{inbox ? <>as <bdi>{inbox.address}</bdi></> : <bdi>{view.handle}</bdi>}</span> : creatorHandle ? <span className="min-w-0 truncate">as <bdi>@{creatorHandle}</bdi></span> : <bdi className="min-w-0 truncate">{recipient}</bdi>}
            </p>
          </div>
          {/* Instagram's reply window, while there's a reply to send: calm until its last hour. Email has none. */}
          {showWindow && windowInfo && (windowInfo.closed ? (
            <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-inset px-2.5 text-label font-semibold text-ink-2 max-sm:hidden"><Clock aria-hidden size={14} />Window closed</span>
          ) : windowLeft && (
            <span
              title={windowInfo.extended ? "Extended reply window" : "Instagram's reply window"}
              className={cx(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-label font-semibold tabular-nums ring-1 ring-inset max-sm:hidden",
                windowInfo.tone === "danger" ? "bg-danger-tint text-danger ring-[color-mix(in_oklab,var(--dd-danger)_28%,transparent)]" : windowInfo.tone === "strong" ? "bg-docky-tint text-docky-ink ring-[color-mix(in_oklab,var(--dd-docky)_26%,transparent)]" : "bg-inset text-ink-2 ring-hairline",
              )}
            >
              <Clock aria-hidden size={14} /><span>{windowLeft}<span className="@max-[40rem]:sr-only"> to reply</span></span>
            </span>
          ))}
          {/* Coaching and course conversations: where they stand, set by hand (on phones, in a row of its own below). */}
          {staged && <StageControl thread={view} className="max-sm:hidden" />}
          {/* A possible scam gets no prompt to record a deal; the menu still has it. */}
          {/* Neutral: the banner's button is the page's one green "Record deal". Once a deal exists this opens it. */}
          {!scam && (openDeal
            ? <Link href={dealHref} aria-label="Open deal" className={buttonClasses({ variant: "secondary", size: "sm" })}><Handshake aria-hidden size={16} /><span className="max-md:hidden">Open deal</span><span className="md:hidden">Deal</span></Link>
            : <Button size="sm" variant="secondary" icon={Handshake} aria-label="Record deal" onClick={() => setSheet("deal")}><span className="max-md:hidden">Record deal</span><span className="md:hidden">Record</span></Button>)}
          <Menu
            label={`More actions for ${recipient}`}
            icon={MoreHorizontal}
            items={[
              ...(view.state === "open" ? [{ label: "Move to waiting", icon: Hourglass, kbd: "w", onSelect: () => void moveTo("waiting") }] : []),
              ...(view.state === "waiting" ? [{ label: "Back to open", icon: Undo2, kbd: "w", onSelect: () => void moveTo("open") }] : []),
              ...(openDeal && features.dealsWorkspace ? [{ label: "Draft a terms recap", icon: ScrollText, onSelect: () => void draftFor(openDeal, "recap") }] : []),
              ...(scam || openDeal ? [{ label: openDeal ? "Record another deal" : "Record deal", icon: Handshake, kbd: "c", onSelect: () => setSheet("deal") }] : []),
              ...(email ? [] : [{ label: "Open in Instagram", icon: ExternalLink, onSelect: () => window.open(`https://ig.me/m/${encodeURIComponent(view.handle)}`, "_blank", "noopener") }]),
              { label: email ? "Copy their address" : "Copy their handle", icon: Copy, onSelect: () => { void navigator.clipboard?.writeText(email ? view.handle : atHandle(view.handle)).then(() => toast("Copied.", { tone: "success" }), () => toast("Couldn't copy it.", { tone: "error" })); } },
              ...(view.state !== "closed" ? [{ label: "Close conversation", icon: Archive, onSelect: () => closeConversation() }] : []),
            ]}
          />
        </div>
        {staged && (
          <div className="flex items-center justify-end px-3 pb-2 sm:hidden">
            <StageControl thread={view} />
          </div>
        )}
        {view.scamReason && (
          <SenderWarning tone="danger" title="Possible scam: check before you reply." action={view.state !== "closed" ? <Button size="sm" variant="secondary" onClick={closeConversation}>Close conversation</Button> : undefined}>
            {view.scamReason} Don&apos;t pay, share logins or open files they send.
          </SenderWarning>
        )}
        {senderChecks.length > 0 && <SenderWarning tone="waiting" title="Check before you reply.">{senderChecks.map((note) => note.text).join(" ")}</SenderWarning>}
        {thread && <DealStrip thread={thread} now={now || Date.now()} onRemind={(deal, invoiceId) => void draftFor(deal, "payment_reminder", invoiceId ?? undefined)} />}
      </header>

      {/* Conversation */}
      <div className="mx-auto w-full max-w-[1040px] flex-1 px-3 pb-6 md:px-5 [@media(max-height:820px)]:pb-2">
        <Timeline
          view={view}
          thread={thread}
          deals={thread?.deals ?? []}
          now={now || Date.now()}
          locale={locale}
          timezone={timezone}
          readMessageId={readMessageId}
          inboxAddress={inbox?.address ?? null}
          read={<ReadCard key={view.id} thread={view} brief={brief} readAt={readAt} replies={replies} agreed={Boolean(view.dealSignal && view.dealSignal.messageId === readMessageId) || view.deals.some(isDealOpen)} onUseQuote={quoteInReply} />}
        />
        {/* One deal, one place: with Deals on the strip carries it; the old card remains only for the flag-off fallback. */}
        {thread && !features.dealsWorkspace && <ConversationDeals thread={thread} now={now || Date.now()} drafting={drafting} onDraft={(deal, purpose, invoiceId) => void draftFor(deal, purpose, invoiceId)} />}
        {thread?.exclusivities?.length ? <ExclusivityWarning notes={thread.exclusivities} locale={locale} timezone={timezone} /> : null}
      </div>

      {/* Bottom: banners + composer */}
      <div
        ref={composerRef}
        onFocus={(event) => { readingRef.current = false; setReadingBack(false); setTyping(event.target.matches("textarea, input")); }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTyping(false); }}
        className="sticky bottom-0 z-20 bg-[color-mix(in_oklab,var(--dd-canvas)_86%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        {newBelow && (
          <div className="pointer-events-none absolute inset-x-0 -top-12 flex justify-center">
            <button
              type="button"
              onClick={() => { setNewBelow(false); setReadingBack(false); endRef.current?.scrollIntoView({ block: "end", behavior: reduced ? "auto" : "smooth" }); }}
              className="dd-press pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-label font-semibold text-canvas shadow-card"
            >
              New message<ArrowDown aria-hidden size={15} />
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-[1040px] flex-col gap-2.5 px-3 pb-3 pt-2 md:px-5">
          <ThreadBanner
            view={view}
            thread={thread}
            now={now || Date.now()}
            sending={phase === "sending"}
            windowClosed={Boolean(windowInfo?.closed)}
            suppressed={phase !== "editing" || reviewItem || needsReconnect || view.state === "closed"}
            onRecord={() => setSheet("deal")}
            onRecordPayment={(payment) => { setRecording(payment); setSheet("deal"); }}
          />

          {reviewItem ? (
            <div className="rounded-2xl bg-surface p-4 shadow-card">
              <p className="text-label font-semibold text-review">DealDock isn&apos;t sure what this is</p>
              <p className="mt-1 text-body text-ink">{classification ? confidenceWords(classification.confidence, classification.label) : "Not sure"}</p>
              <p className="text-[14px] text-ink-2">{confidenceReason(classification?.rationale ?? view.rationale)}</p>
              <Link href={`/review?item=${view.id}`} className={buttonClasses({ variant: "primary", className: "mt-3" })}>Sort it <ArrowRight aria-hidden size={16} /></Link>
            </div>
          ) : view.state === "closed" && !draft?.purpose && phase === "editing" ? (
            drafting
              ? <p role="status" className="py-2 text-center text-[14px] text-ink-2">Writing it in your voice…</p>
              : <p className="py-2 text-center text-[14px] text-ink-2">This conversation is closed. <button type="button" className="font-semibold text-brand" onClick={() => void moveTo("open")}>Reopen</button></p>
          ) : !permissionKnown && phase === "editing" ? (
            <Skeleton className="h-[168px] rounded-card" />
          ) : needsReconnect ? (
            <div role="status" className="rounded-2xl bg-waiting-tint p-4">
              <p className="text-label font-semibold text-ink">Reconnect {email ? <bdi>{inbox?.address}</bdi> : <>@{accountConnection?.handle}</>} to reply.</p>
              <p className="mt-1 text-[14px] text-ink-2">Your conversation stays here. DealDock can&apos;t send while this {email ? "Gmail inbox" : "Instagram account"} is disconnected.</p>
              <Link href={email ? "/settings#email" : "/settings#instagram"} className={buttonClasses({ variant: "primary", size: "sm", className: "mt-3" })}>{email ? "Reconnect Gmail" : "Reconnect Instagram"}</Link>
            </div>
          ) : windowInfo && !windowInfo.canSend && !windowInfo.closed ? (
            <div role="status" className="rounded-2xl bg-inset p-4 text-[14px] text-ink-2">
              <p>Instagram hasn't supplied a valid reply window for this conversation. DealDock can't approve a send yet.</p>
              <a href={`https://ig.me/m/${encodeURIComponent(view.handle)}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4">Open in Instagram <ExternalLink aria-hidden size={14} /></a>
            </div>
          ) : windowInfo?.closed && draft && phase === "editing" ? (
            <div className="flex flex-col gap-3">
              {replaceAlert}
              <section aria-label={draftTitle} className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-hairline">
                <p className="flex min-h-8 flex-wrap items-center gap-x-2.5 pl-3.5 pr-2 pt-1.5"><span className="flex items-center gap-1.5 text-label font-semibold text-ink"><DockyMark size={20} />{draftTitle}</span><VoiceProvenance matchPct={voiceMatch} /></p>
                <label className="sr-only" htmlFor={`handoff-${view.id}`}>Edit before copying</label>
                <textarea
                  ref={composer}
                  id={`handoff-${view.id}`}
                  value={text}
                  onChange={(event) => typeDraft(event.target.value)}
                  lang={textLang(text)}
                  rows={2}
                  className={cx(DRAFT_FIELD, "mb-1.5 max-h-[40dvh]")}
                />
              </section>
              {draftInvoice && <InvoiceChip invoice={draftInvoice} onOpen={() => setPreviewing(draftInvoice)} />}
              <p role="status" className="flex items-start gap-2 text-[14px] text-ink-2">{copied ? <Check aria-hidden size={18} className="mt-0.5 shrink-0 text-success" /> : <Clock aria-hidden size={18} className="mt-0.5 shrink-0 text-ink-3" />}<span>{copied ? <b className="font-semibold text-ink">Copied. Paste it into Instagram and send it there.</b> : <b className="font-semibold text-ink">Instagram&apos;s reply window has closed.</b>} {copied ? "Then tell DealDock it went." : draftInvoice ? "Download the PDF, copy this note, and send both from Instagram yourself." : "DealDock can't send this one: copy it and send it from Instagram."}</span></p>
              {draftInvoice && <Button variant="secondary" size="lg" fullWidth icon={Download} onClick={() => void downloadInvoice(draftInvoice)}>Download {draftInvoice.number}.pdf</Button>}
              {copied ? (
                <div className="flex gap-2">
                  <Button variant="secondary" size="lg" icon={Copy} className="shrink-0" onClick={copyDraft}>Copy again</Button>
                  <Button variant="primary" size="lg" icon={Check} className="min-w-0 flex-1" onClick={() => void sentInInstagram()}>I sent it in Instagram</Button>
                </div>
              ) : (
                <>
                  <a href={`https://ig.me/m/${encodeURIComponent(view.handle)}`} target="_blank" rel="noopener noreferrer" onClick={copyDraft} className={buttonClasses({ variant: "primary", size: "lg", fullWidth: true })}>
                    <Copy aria-hidden size={18} className="shrink-0" />Copy and open Instagram
                  </a>
                  <button type="button" onClick={() => void sentInInstagram()} className="dd-press dd-hit self-center text-label font-semibold text-brand hover:underline">I sent it in Instagram</button>
                </>
              )}
            </div>
          ) : windowInfo?.closed ? (
            <div className="flex items-center gap-3 rounded-2xl bg-surface p-4 shadow-card">
              <Clock aria-hidden size={20} className="shrink-0 text-ink-3" />
              <p className="min-w-0 flex-1 text-[14px] text-ink-2"><b className="font-semibold text-ink">Instagram&apos;s reply window has closed.</b> Reply from Instagram; DealDock can&apos;t send this one.</p>
              <a href={`https://ig.me/m/${encodeURIComponent(view.handle)}`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "primary", size: "sm", className: "shrink-0" })}>Open <ExternalLink aria-hidden size={14} /></a>
              {view.unreplied && <button type="button" onClick={() => void sentInInstagram()} className="dd-press dd-hit shrink-0 text-label font-semibold text-brand hover:underline">I sent it in Instagram</button>}
            </div>
          ) : writingConsent === false && phase === "editing" && !view.sendInFlight ? (
            <div role="status">
              <ComposerWell>
                <p><b className="block font-semibold text-ink">Writing-style permission is off for {creatorHandle ? `@${creatorHandle}` : "this creator"}</b>Your inbox and revenue tracking still work. Review the examples and permissions in Your voice before turning drafts on.</p>
                <Link href={`/voice${view.igAccountId ? `?account=${encodeURIComponent(view.igAccountId)}` : ""}`} className={buttonClasses({ variant: "primary", size: "sm" })}>Review writing permissions</Link>
              </ComposerWell>
            </div>
          ) : phase === "sent" ? (
            <SentPanel
              result={result}
              attachment={sentInvoice}
              learned={learned}
              recipient={recipient}
              email={email}
              igAccountId={view.igAccountId}
              waiting={view.state !== "open"}
              onWaiting={() => void moveTo("waiting")}
              onDismissLearned={(key) => setLearned((items) => items.filter((item) => item.key !== key))}
              next={next}
              onNext={() => next && router.push(conversationHref(next.id, navigation))}
            />
          ) : (
            <>
              {/* The undo window takes the top of the composer, over the draft it's sending (07 · D1); a send that didn't go says so there too. */}
              {phase === "sending" && <SendingBanner action={pendingSend} recipient={recipient} />}
              {actionError && <div role="alert" className="rounded-2xl bg-danger-tint px-3.5 py-2.5 text-[14px] text-danger"><p>{actionError}</p>{view.igAccountId && /permission|consent/i.test(actionError) && <Link href={`/voice?account=${encodeURIComponent(view.igAccountId)}`} className="mt-2 inline-block font-semibold underline underline-offset-4">Review this creator's voice permissions</Link>}</div>}
              {replaceAlert}
              {folded ? (
                <button
                  type="button"
                  onClick={() => { setReadingBack(false); endRef.current?.scrollIntoView({ block: "end", behavior: reduced ? "auto" : "smooth" }); }}
                  className="dd-press flex items-center gap-3 rounded-2xl bg-surface px-4 py-2.5 text-left shadow-card"
                >
                  <PenLine aria-hidden size={17} className="shrink-0 text-brand" />
                  <span className="min-w-0 flex-1 truncate text-label text-ink"><b className="font-semibold">{draft?.purpose || left ? draftTitle : email ? "Email" : "Reply"} ready</b><span className="text-ink-3"> · {wordCount} {wordCount === 1 ? "word" : "words"} · Not sent</span></span>
                  <span className="shrink-0 text-label font-semibold text-brand">Review</span>
                </button>
              ) : draft || text ? (
                // An editor, not a chat bubble: nothing here has been sent.
                <section
                  ref={editorRef}
                  aria-label={draftTitle}
                  className={cx("overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-hairline transition-opacity duration-200", phase === "sending" && "opacity-55")}
                >
                  {email && <EmailHead from={inbox?.address ?? null} to={name} address={view.handle} subject={view.subject ?? null} />}
                  {/* What Docky suggests (the inbox row's next step), in whose voice, and the rule it kept. */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-3.5 pr-1.5 pt-1.5">
                    <p role={busyChip ? "status" : undefined} className="flex min-h-8 min-w-0 items-center gap-1.5 text-label font-semibold text-ink">
                      <DockyMark mood={busyChip ? "thinking" : "happy"} size={20} />
                      <span className="truncate">{busyChip ? busyWords(busyChip, instruction.trim().length > 0) : suggestion ?? draftTitle}</span>
                    </p>
                    {draft && !left && <VoiceProvenance matchPct={voiceMatch} className="max-sm:hidden" />}
                    {keptRule && !busyChip && <span className="inline-flex min-w-0 items-center gap-1 text-caption font-medium text-ink-2 max-md:hidden"><Check aria-hidden size={13} strokeWidth={2.4} className="shrink-0 text-success" /><span className="truncate">Kept your rule: {keptRule}</span></span>}
                    {edited && <span role="status" className="text-caption text-ink-3">Edited by you</span>}
                    <span className="ml-auto flex shrink-0 items-center">
                      {draft && !left && (
                        <IconButton
                          label="Regenerate draft"
                          icon={RefreshCw}
                          size="sm"
                          shortcut="r"
                          disabled={busyChip !== null || phase !== "editing"}
                          className={busyChip === "regenerate" ? "[&_svg]:animate-spin" : undefined}
                          onClick={() => void regenerate("regenerate")}
                        />
                      )}
                    </span>
                  </div>
                  <label className="sr-only" htmlFor={`draft-${view.id}`}>Review and edit before sending</label>
                  {busyChip && <DraftWriting height={busyHeight} />}
                  <textarea
                    ref={composer}
                    id={`draft-${view.id}`}
                    value={text}
                    disabled={phase !== "editing"}
                    hidden={busyChip !== null}
                    onChange={(event) => typeDraft(event.target.value)}
                    lang={textLang(text)}
                    rows={1}
                    // Grows with the draft (field-sizing), within limits; phones show exactly three lines until it's focused
                    // (no sliver of a fourth under "Docky put in"), the third fading only when the draft goes on.
                    className={cx(
                      DRAFT_FIELD, "mb-1 max-h-[36dvh] [@media(max-height:820px)]:max-h-[24dvh] max-md:focus:max-h-[30dvh] max-md:[&:not(:focus)]:mb-2 max-md:[&:not(:focus)]:max-h-[calc(3lh+0.25rem)] max-md:[&:not(:focus)]:pb-0",
                      clipped && "max-md:[&:not(:focus)]:[mask-image:linear-gradient(to_bottom,#000_calc(100%_-_1lh),transparent)]",
                    )}
                  />
                  {draftInvoice && <div className="px-3.5 pb-2.5"><InvoiceChip invoice={draftInvoice} onOpen={() => setPreviewing(draftInvoice)} /></div>}
                  {left && (
                    <LeftToYouNote topic={left} className="px-3.5 pb-2.5">
                      <Button size="sm" variant="tinted" disabled={busyChip !== null || phase !== "editing"} onClick={() => void regenerate("regenerate", false, undefined, true)}>Draft an answer anyway</Button>
                    </LeftToYouNote>
                  )}
                  {draft && !left && !busyChip && notes.length > 0 && <DockyPutIn notes={notes} onWhy={() => setSheet("why")} />}

                  {/* One row of tools: tone, the rate, more options, then a note to Docky. Nothing here sends. */}
                  {draft && phase === "editing" && (
                    <div role="group" aria-label="Steer the draft" className="flex flex-wrap items-center gap-x-1.5 gap-y-2 border-t border-hairline px-2.5 py-2">
                      <div className="dd-scroll-x flex min-w-0 items-center gap-1.5 max-md:w-full">
                        {before.length > 0 && busyChip === null && (
                          <Chip variant="action" icon={Undo2} onClick={undoChange} className="!border-[color-mix(in_oklab,var(--dd-docky)_40%,transparent)] !text-brand font-semibold">Undo change</Chip>
                        )}
                        {tools.map((chip) => (
                          <Chip key={chip} variant="action" icon={chip === "quote_rate" ? TagIcon : undefined} loading={busyChip === chip} disabled={busyChip !== null} onClick={() => void regenerate(chip)}>{chipText(chip)}</Chip>
                        ))}
                        {/* "Send your rates": the creator's private rate-card link, put into the draft as it is, without writing a new one. */}
                        {rateCardUrl && !draft.purpose && view.topLabel === "brand_deal" && (
                          <Chip variant="action" icon={Link2} disabled={busyChip !== null || text.includes(rateCardUrl)} onClick={addRateCard}>Add rate card link</Chip>
                        )}
                        {openReviewUrl && (
                          <Chip variant="action" icon={Link2} disabled={busyChip !== null || text.includes(openReviewUrl)} onClick={addApprovalLink}>Add approval link</Chip>
                        )}
                        {moreOptions.length > 0 && (
                          <Menu
                            label="More reply options"
                            align="start"
                            items={moreOptions}
                            trigger={(props) => (
                              <button type="button" {...props} disabled={busyChip !== null} className="dd-press dd-hit inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface pl-3 pr-2 text-label text-ink hover:bg-inset disabled:opacity-45">
                                More<ChevronDown aria-hidden size={15} />
                              </button>
                            )}
                          />
                        )}
                      </div>
                      <form
                        className="flex min-w-[min(100%,14rem)] flex-1 items-center gap-1"
                        onSubmit={(event) => { event.preventDefault(); const steer = instruction.trim(); if (steer && busyChip === null) void regenerate("regenerate", false, steer); }}
                      >
                        <label className="sr-only" htmlFor={`steer-${view.id}`}>Ask Docky to change something</label>
                        <span className="relative min-w-0 flex-1">
                          <DockyMark size={18} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
                          <input
                            id={`steer-${view.id}`}
                            value={instruction}
                            onChange={(event) => setInstruction(event.target.value)}
                            onKeyDown={(event) => { if (event.key === "Escape" && instruction) { event.stopPropagation(); setInstruction(""); } }}
                            maxLength={200}
                            disabled={busyChip !== null}
                            placeholder="Ask Docky to change something…"
                            enterKeyHint="go"
                            className="h-8 w-full min-w-0 rounded-full bg-inset pl-8 pr-3 text-[13.5px] text-ink outline-none placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
                          />
                        </span>
                        {/* A plain word, not an arrow: this rewrites the draft, it never sends. */}
                        {instruction.trim() && <button type="submit" disabled={busyChip !== null} className="dd-hit shrink-0 rounded-full px-2 text-label font-semibold text-brand hover:underline disabled:opacity-45">Rewrite</button>}
                      </form>
                    </div>
                  )}
                  {/* An invoice goes as text with its PDF, never as a voice note. */}
                  {view.canSendVoice && phase === "editing" && draft && !draftInvoice && (
                    <SendAs
                      voice={asVoice}
                      onChange={setAsVoice}
                      text={text}
                      draftId={draft.id}
                      onPreviewed={(preview) => setVoiceClip({ draftId: draft.id, ...preview })}
                      needsPreview={asVoice && !voiceClipId}
                    />
                  )}
                </section>
              ) : scam ? (
                <ComposerWell>
                  <p className="flex items-start gap-2.5"><ShieldAlert aria-hidden size={18} className="mt-px shrink-0 text-ink-3" /><span><b className="font-semibold text-ink">DealDock doesn&apos;t draft replies to messages that look like scams.</b> If you know this sender, reply from {email ? "your email" : "Instagram"}.</span></p>
                  {!email && <a href={`https://ig.me/m/${encodeURIComponent(view.handle)}`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary", size: "sm" })}><ExternalLink aria-hidden size={14} />Open in Instagram</a>}
                </ComposerWell>
              ) : (
                <ComposerWell className="sm:flex-row sm:items-center">
                  <DockyMark mood={busyChip === "regenerate" ? "thinking" : "happy"} size={32} className="shrink-0" />
                  <p className="min-w-0 flex-1"><b className="block font-semibold text-ink">No draft yet</b>Docky writes one in your voice, from your offers and past replies. You can change every word before it goes.</p>
                  <Button variant="secondary" icon={Sparkles} loading={busyChip === "regenerate"} loadingLabel="Writing…" className="shrink-0" onClick={() => void regenerate("regenerate")}>Ask Docky for a draft</Button>
                </ComposerWell>
              )}
              {!folded && !(draft || text) && draftInvoice && <InvoiceChip invoice={draftInvoice} onOpen={() => setPreviewing(draftInvoice)} />}

              {!folded && phase !== "sending" && (
                // Desks: the promise on the left, Edit and Approve & send on the right. Phones: slide to send, the promise under it.
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
                  <p className="flex items-center justify-center gap-1.5 text-caption text-ink-3 max-lg:order-2 lg:min-w-0 lg:flex-1 lg:justify-start">
                    <Lock aria-hidden size={13} className="shrink-0" />
                    {/* The reply window is the header's pill (or, on phones, its line): not said twice. */}
                    <span>{online ? "Nothing sends without you" : "You're offline. Nothing is queued: send when you're back."}</span>
                  </p>
                  {draft && (
                    <div className="flex items-center gap-2 max-lg:order-1">
                      <Button variant="secondary" aria-label="Edit draft" disabled={phase !== "editing"} onClick={editDraft}>Edit</Button>
                      <SlideToSend onConfirm={approve} disabled={sendDisabled} recipient={recipient} action={notSent ? "Try again" : email ? "Approve & send email" : undefined} label={asVoice ? "Slide to send voice note" : email ? "Slide to send email" : "Slide to send"} className="max-lg:flex-1 lg:shrink-0" />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {/* After the composer: scrolled to the very end, the sticky composer sits below the last message instead of over it. */}
      <div ref={endRef} aria-hidden />

      {/* Opens once the conversation detail is here: its closing phrase prefills the amount and whether it's paid. */}
      <DealSheet open={sheet === "deal" && thread !== null} onClose={() => { setSheet(null); setRecording(null); }} thread={thread ?? undefined} payment={recording} />
      {phase === "sent" && <PushPrompt threadValueMinor={view.estValueMaxMinor ?? null} label={view.topLabel} igAccountId={view.igAccountId} />}
      <WhyDraftSheet open={sheet === "why"} onClose={() => setSheet(null)} thread={view} />
      <InvoicePreviewSheet invoice={previewing} proof={previewing ? invoiceProof(thread?.deals.find((deal) => deal.id === previewing.dealId)?.terms ?? EMPTY_DEAL_TERMS) : null} onClose={() => setPreviewing(null)} />
    </div>
  );
}

function ConversationSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-4 pt-6">
      <div className="flex items-center gap-3"><Skeleton className="h-10 w-10 rounded-full" /><Skeleton className="h-5 w-40" /></div>
      <div className="flex flex-col items-center gap-3 py-6"><Skeleton className="h-[72px] w-[72px] rounded-full" /><Skeleton className="h-5 w-48" /><Skeleton className="h-4 w-32" /></div>
      <Skeleton className="h-16 w-3/4 rounded-card" />
      <Skeleton className="ml-auto h-24 w-2/3 rounded-card" />
    </div>
  );
}
