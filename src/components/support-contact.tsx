"use client";

import { useState } from "react";
import { Check, Headset, Mail, MessageSquareText, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ContactBy = "email" | "call" | "text";

const field =
  "h-12 rounded-lg border-transparent bg-surface px-3.5 text-[0.9375rem] focus-visible:border-ink focus-visible:ring-0";

const ways: { id: ContactBy; label: string; icon: typeof Mail }[] = [
  { id: "email", label: "Email", icon: Mail },
  { id: "call", label: "Call", icon: Phone },
  { id: "text", label: "Text", icon: MessageSquareText },
];

/**
 * "Talk to support" on the checkout screen: buyers can ask how delivery works
 * before they pay. Messages go to POST /api/support and show in Admin → Messages.
 * The chat assistant will sit in this panel too once it's connected.
 */
export function SupportContact({
  name: initialName = "",
  email: initialEmail = "",
  phone: initialPhone = "",
  cart = [],
}: {
  /** Prefilled from the checkout form when the panel opens. */
  name?: string;
  email?: string;
  phone?: string;
  /** Product names in the order, sent along so support has context. */
  cart?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "", website: "" });
  const [contactBy, setContactBy] = useState<ContactBy>("email");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const start = () => {
    // Carry over whatever the buyer already typed in checkout.
    setForm((f) => ({
      ...f,
      name: f.name || initialName,
      email: f.email || initialEmail,
      phone: f.phone || initialPhone,
    }));
    setOpen(true);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const problems: string[] = [];
    if (!form.name.trim()) problems.push("Enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) problems.push("Enter a valid email.");
    if (contactBy !== "email" && form.phone.replace(/\D/g, "").length < 10) problems.push("Add a phone number so we can call or text you.");
    if (!form.message.trim()) problems.push("Write your question.");
    if (problems.length) {
      setError(problems.join(" "));
      return;
    }
    setError(null);
    setSending(true);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          contactBy,
          message: form.message.trim(),
          source: "checkout",
          cart: cart.slice(0, 30),
          website: form.website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Your message didn’t send. Please try again.");
        return;
      }
      setSentTo(contactBy === "email" ? form.email.trim() : form.phone.trim());
      setForm((f) => ({ ...f, message: "" }));
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-labelledby="support-h" className="rounded-lg border border-ink/15 p-4 md:p-5">
      <div className="flex items-start gap-3">
        <Headset className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 id="support-h" className="text-lg leading-tight font-extrabold">Talk to support first</h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-ink-2">
            Not sure how delivery works for your order? Ask our support team before you pay. Leave your details and
            we’ll get back to you by email, call or text.
          </p>
        </div>
      </div>

      {sentTo ? (
        <div role="status" className="mt-4 flex gap-3 rounded-lg bg-surface p-4 text-sm leading-relaxed">
          <Check className="mt-0.5 size-5 shrink-0" strokeWidth={2.5} />
          <p>
            <strong className="block">Message sent</strong>
            We’ll reply to <span className="font-semibold">{sentTo}</span>. You can keep checking out in the meantime.{" "}
            <button type="button" onClick={() => setSentTo(null)} className="cursor-pointer font-bold underline underline-offset-2">
              Send another
            </button>
          </p>
        </div>
      ) : !open ? (
        <Button type="button" variant="outline" size="lg" onClick={start} className="mt-4 w-full md:w-auto">
          Message support
        </Button>
      ) : (
        <form onSubmit={send} noValidate className="mt-4 grid grid-cols-6 gap-3">
          <div className="col-span-6 md:col-span-2">
            <Label htmlFor="s-name" className="mb-1.5 block text-xs font-bold text-ink-2">Name</Label>
            <Input id="s-name" autoComplete="name" value={form.name} onChange={set("name")} className={field} />
          </div>
          <div className="col-span-6 md:col-span-2">
            <Label htmlFor="s-email" className="mb-1.5 block text-xs font-bold text-ink-2">Email</Label>
            <Input id="s-email" type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set("email")} className={field} />
          </div>
          <div className="col-span-6 md:col-span-2">
            <Label htmlFor="s-tel" className="mb-1.5 block text-xs font-bold text-ink-2">
              Phone{contactBy === "email" ? " (optional)" : ""}
            </Label>
            <Input id="s-tel" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} className={field} />
          </div>

          <fieldset className="col-span-6">
            <legend className="mb-1.5 block text-xs font-bold text-ink-2">How should we reach you?</legend>
            <div className="grid grid-cols-3 gap-2">
              {ways.map(({ id, label, icon: Icon }) => (
                <label
                  key={id}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-bold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink",
                    contactBy === id ? "border-ink bg-surface-2" : "border-transparent bg-surface hover:bg-surface-2"
                  )}
                >
                  <input
                    type="radio"
                    name="contact-by"
                    value={id}
                    checked={contactBy === id}
                    onChange={() => setContactBy(id)}
                    className="sr-only"
                  />
                  <Icon className="size-4" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="col-span-6">
            <Label htmlFor="s-msg" className="mb-1.5 block text-xs font-bold text-ink-2">Your question</Label>
            <Textarea
              id="s-msg"
              rows={4}
              maxLength={2000}
              value={form.message}
              onChange={set("message")}
              placeholder="e.g. How long does delivery take to my area?"
              className="min-h-28 rounded-lg border-transparent bg-surface px-3.5 py-3 text-[0.9375rem] focus-visible:border-ink focus-visible:ring-0"
            />
          </div>

          {/* Honeypot: hidden from people and screen readers; bots fill it. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
            </label>
          </div>

          {error && (
            <p role="alert" className="col-span-6 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <div className="col-span-6 flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={sending}>
              {sending ? "Sending…" : "Send to support"}
            </Button>
            <button type="button" onClick={() => setOpen(false)} className="cursor-pointer text-sm font-bold underline underline-offset-2">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
