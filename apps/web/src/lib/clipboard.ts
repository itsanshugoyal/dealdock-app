"use client";

import { toast } from "../components/ui/toast";

/** Copies text a person will send themselves, and says what happened. Resolves true once it's on the clipboard. */
export async function copyText(text: string, done: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done, { tone: "success" });
    return true;
  } catch {
    toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" });
    return false;
  }
}
