"use client";

import { useMemo, useState } from "react";
import { CUSTOM_TOPICS_MAX, DEFAULT_HOLDING_LINE, HOLDING_LINE_MAX, LEAVE_TOPICS, LeaveToMeSchema, leaveTopicOf, type LeaveToMe } from "@dealdock/core";
import { Ellipsis, Hand, Pencil, Plus, Trash2 } from "lucide-react";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useCan, useFeature, useLeaveToMe } from "../../lib/use-demo";
import { DockyMark } from "../docky";
import { Group } from "../kit";
import { Button } from "../ui/button";
import { ErrorState, Skeleton } from "../ui/feedback";
import { Switch, TextArea, TextField } from "../ui/field";
import { Menu } from "../ui/menu";
import { Chip } from "../ui/selection";
import { Sheet } from "../ui/sheet";
import { toast } from "../ui/toast";

type OwnTopic = LeaveToMe["custom"][number];

const TRY_EXAMPLES = [
  { id: "contract", title: "A contract", text: "Can you sign our contract by Friday? There's an exclusivity clause." },
  { id: "pain", title: "An injury", text: "My knee hurts after squats, what should I do?" },
  { id: "rates", title: "Your rates", text: "Hi! What do you charge for one reel?" },
];

/** "contract, nda, , Agreement" → ["contract", "nda", "Agreement"]. */
const wordsOf = (text: string) => [...new Set(text.split(/[,\n]/).map((word) => word.trim()).filter(Boolean))];

/**
 * Leave to me (flag leaveToMe): topics the creator answers themselves. Docky
 * writes only their holding line and marks the conversation. Nothing here
 * sends: the line is a draft like any other.
 */
export function LeaveToMeCard({ igAccountId, handle }: { igAccountId: string; handle: string }) {
  const enabled = useFeature("leaveToMe");
  const slice = useLeaveToMe(igAccountId, enabled);
  const canEdit = useCan("manage_settings") === true;
  const [editing, setEditing] = useState<OwnTopic | "new" | null>(null);
  if (!enabled) return null;
  const settings = slice.data?.igAccountId === igAccountId ? slice.data.settings : null;

  const save = async (next: LeaveToMe, done?: string) => {
    try {
      await appStore.saveLeaveToMe(igAccountId, next);
      if (done) toast(done, { tone: "success" });
      return true;
    } catch (failure) {
      toast(errorMessage(failure, "That didn't save. Try again."), { tone: "error" });
      return false;
    }
  };
  const full = settings !== null && settings.custom.length >= CUSTOM_TOPICS_MAX;

  return (
    <Group
      id="leave-to-me"
      title="Leave to me"
      description="Docky won't answer these for you. It drafts only your holding line and marks the conversation, so you can reply yourself."
      action={settings && canEdit ? (
        <Button variant="ghost" size="sm" icon={Plus} disabled={full} title={full ? `You can add up to ${CUSTOM_TOPICS_MAX} topics` : undefined} onClick={() => setEditing("new")}>Add a topic</Button>
      ) : undefined}
    >
      {slice.status === "error" && !settings ? (
        <ErrorState thing="these topics" reason={slice.error} onRetry={() => void appStore.loadLeaveToMe(igAccountId)} />
      ) : !settings ? (
        <div className="space-y-3 p-5"><Skeleton className="h-10 rounded-xl" /><Skeleton className="h-10 rounded-xl" /><Skeleton className="h-10 rounded-xl" /></div>
      ) : (
        <>
          <ul className="divide-y divide-hairline">
            {LEAVE_TOPICS.map((topic) => (
              <li key={topic.id} className="px-4 py-3 md:px-5">
                <Switch
                  checked={settings.topics[topic.id]}
                  disabled={!canEdit}
                  label={topic.label}
                  description={topic.hint}
                  onChange={(on) => void save({ ...settings, topics: { ...settings.topics, [topic.id]: on } })}
                />
              </li>
            ))}
            {settings.custom.map((topic) => (
              <li key={topic.id} className="flex items-start gap-1 px-4 py-3 md:px-5">
                <Switch
                  className="min-w-0 flex-1"
                  checked={topic.on}
                  disabled={!canEdit}
                  label={topic.label}
                  description={`Added by you · ${topic.words.join(", ")}`}
                  onChange={(on) => void save({ ...settings, custom: settings.custom.map((item) => (item.id === topic.id ? { ...item, on } : item)) })}
                />
                {canEdit && (
                  <Menu
                    label={`Options for “${topic.label}”`}
                    icon={Ellipsis}
                    items={[
                      { label: "Edit", icon: Pencil, onSelect: () => setEditing(topic) },
                      { label: "Remove", icon: Trash2, destructive: true, onSelect: () => void save({ ...settings, custom: settings.custom.filter((item) => item.id !== topic.id) }, `Removed ${topic.label}.`) },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
          <HoldingLine key={`${igAccountId}|${settings.holdingLine}`} settings={settings} canEdit={canEdit} onSave={save} />
          <TryAMessage settings={settings} />
          <TopicSheet
            key={editing === "new" ? "new" : editing?.id ?? "closed"}
            topic={editing}
            settings={settings}
            handle={handle}
            onClose={() => setEditing(null)}
            onSave={save}
          />
        </>
      )}
    </Group>
  );
}

function HoldingLine({ settings, canEdit, onSave }: { settings: LeaveToMe; canEdit: boolean; onSave: (next: LeaveToMe, done?: string) => Promise<boolean> }) {
  const [text, setText] = useState(settings.holdingLine);
  const [busy, setBusy] = useState(false);
  const clean = text.trim();
  const dirty = clean !== settings.holdingLine;
  const keep = async () => {
    setBusy(true);
    await onSave({ ...settings, holdingLine: clean }, "Holding line saved. New drafts use it.");
    setBusy(false);
  };
  return (
    <div className="border-t border-hairline px-4 py-4 md:px-5">
      <TextArea
        label="Your holding line"
        helper="What Docky drafts for these topics. You still approve it before it goes."
        error={clean ? undefined : "Write a line to hold the conversation."}
        value={text}
        rows={2}
        maxLength={HOLDING_LINE_MAX}
        disabled={!canEdit}
        className="[&_textarea]:min-h-[64px]"
        onChange={(event) => setText(event.target.value)}
      />
      {canEdit && (dirty || settings.holdingLine !== DEFAULT_HOLDING_LINE) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {dirty && <Button size="sm" variant="primary" disabled={!clean} loading={busy} loadingLabel="Saving…" onClick={() => void keep()}>Save line</Button>}
          {dirty && <Button size="sm" variant="ghost" onClick={() => setText(settings.holdingLine)}>Cancel</Button>}
          {!dirty && <Button size="sm" variant="ghost" onClick={() => setText(DEFAULT_HOLDING_LINE)}>Use Docky&apos;s line</Button>}
        </div>
      )}
    </div>
  );
}

/** Checked here, by the same rules the drafts use. Nothing is saved or sent. */
function TryAMessage({ settings }: { settings: LeaveToMe }) {
  const [text, setText] = useState("");
  const topic = useMemo(() => leaveTopicOf(text, settings), [text, settings]);
  return (
    <div className="border-t border-hairline px-4 py-4 md:px-5">
      <TextField label="Try a message" value={text} maxLength={500} placeholder="Paste something a brand or follower might write" onChange={(event) => setText(event.target.value)} />
      <div className="mt-2.5 flex flex-wrap gap-2">
        {TRY_EXAMPLES.map((example) => <Chip key={example.id} variant="action" onClick={() => setText(example.text)}>{example.title}</Chip>)}
      </div>
      <div aria-live="polite">
        {text.trim() && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-inset px-3.5 py-3">
            {topic ? <Hand aria-hidden size={18} className="mt-0.5 shrink-0 text-docky-ink" /> : <DockyMark size={20} className="mt-px shrink-0" />}
            <p className="min-w-0 text-[14px] leading-5 text-ink-2">
              {topic
                ? <><b className="font-semibold text-ink">Left to you: {topic.label}.</b> The draft is “{settings.holdingLine}”</>
                : <><b className="font-semibold text-ink">Docky would draft an answer.</b> None of your topics are in this message.</>}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function TopicSheet({ topic, settings, handle, onClose, onSave }: { topic: OwnTopic | "new" | null; settings: LeaveToMe; handle: string; onClose: () => void; onSave: (next: LeaveToMe, done?: string) => Promise<boolean> }) {
  const existing = topic && topic !== "new" ? topic : null;
  const [label, setLabel] = useState(existing?.label ?? "");
  const [words, setWords] = useState(existing?.words.join(", ") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ label?: string; words?: string } | null>(null);
  const dirty = label !== (existing?.label ?? "") || words !== (existing?.words.join(", ") ?? "");

  const submit = async () => {
    const list = wordsOf(words);
    const problems = {
      ...(label.trim().length >= 2 ? {} : { label: "Name the topic." }),
      ...(list.length === 0 ? { words: "Add at least one word or phrase to look for." } : list.length > 8 ? { words: "Keep it to 8 words or phrases." } : list.some((word) => word.length < 2) ? { words: "Each word needs at least 2 letters." } : {}),
    };
    if (Object.keys(problems).length) { setError(problems); return; }
    const own: OwnTopic = { id: existing?.id ?? `own_${Date.now().toString(36)}`, label: label.trim(), words: list, on: existing?.on ?? true };
    const next = { ...settings, custom: existing ? settings.custom.map((item) => (item.id === own.id ? own : item)) : [...settings.custom, own] };
    if (!LeaveToMeSchema.safeParse(next).success) { setError({ words: "Keep each word or phrase short." }); return; }
    setBusy(true);
    const saved = await onSave(next, existing ? "Topic saved." : `Docky now leaves ${own.label} to you.`);
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      open={topic !== null}
      onClose={onClose}
      title={existing ? "Edit topic" : "Add a topic"}
      description={`For @${handle}. Docky looks for these words in their messages.`}
      dirty={dirty && !busy}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" onClick={() => void submit()} loading={busy} loadingLabel="Saving…">{existing ? "Save topic" : "Add topic"}</Button></>}
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <TextField label="Topic" value={label} maxLength={40} placeholder="Interviews" error={error?.label} onChange={(event) => { setLabel(event.target.value); setError(null); }} />
        <TextField label="Words to look for" value={words} maxLength={300} placeholder="interview, podcast, press" helper="Separate them with commas. Up to 8." error={error?.words} onChange={(event) => { setWords(event.target.value); setError(null); }} />
        {/* A form needs a submit button for Enter to work. */}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>Save</button>
      </form>
    </Sheet>
  );
}
