"use client";

import { FormEvent, useState } from "react";

const MAX_LEN = 120;

type Status = "idle" | "sending" | "sent" | "error";

export default function SuggestionsPot({ endpoint }: { endpoint: string }) {
  const [text, setText] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [lastWithEmail, setLastWithEmail] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const phrase = text.trim();
    if (phrase.length < 5) {
      setStatus("error");
      setError("Give it a bit more sass than that (5 characters minimum).");
      return;
    }
    if (!endpoint) {
      setStatus("error");
      setError("The suggestions pot isn’t switched on yet. Try again soon!");
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const res = await fetch(`${endpoint}/suggest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: phrase, email: email.trim(), website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setLastWithEmail(Boolean(email.trim()));
      setText("");
      setEmail("");
      setStatus("sent");
    } catch {
      setStatus("error");
      setError("Network error. Please try again.");
    }
  };

  return (
    <div className="mt-20 w-full max-w-2xl">
      <div className="relative rounded-3xl border-2 border-dashed border-cream/40 bg-white/5 p-8 text-left backdrop-blur-sm sm:p-10">
        <div
          aria-hidden="true"
          className="absolute -top-8 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-cream text-3xl shadow-lg ring-4 ring-navy"
        >
          🫙
        </div>
        <p className="mt-4 text-center text-xs font-semibold uppercase tracking-[0.3em] text-teal">
          The suggestions pot
        </p>
        <h2 className="mt-2 text-center text-3xl font-bold">Got a better deflection?</h2>
        <p className="mx-auto mt-2 max-w-md text-center text-white/75">
          Drop it in the pot. If it&rsquo;s sassy enough, it goes into the 🎁 mystery gift slice of the wheel.
        </p>

        {status === "sent" ? (
          <div className="reveal mt-8 rounded-2xl bg-cream p-6 text-center text-navy">
            <p className="text-2xl font-bold">In the pot! 🎄</p>
            <p className="mt-2 text-navy/75">
              {lastWithEmail
                ? "Michael will take a look, and you’ll get an email if it makes the cut."
                : "Michael will take a look. Keep spinning to see if it turns up."}
            </p>
            <button
              type="button"
              onClick={() => setStatus("idle")}
              className="mt-4 rounded-full border-2 border-navy px-5 py-2 text-sm font-semibold transition-colors hover:border-teal hover:text-teal"
            >
              Suggest another
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="pot-phrase" className="block text-sm font-semibold">
                Your catch phrase
              </label>
              <textarea
                id="pot-phrase"
                required
                rows={2}
                maxLength={MAX_LEN}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={"e.g. Let\u2019s take that offline. Very offline. Like, January."}
                className="mt-2 w-full resize-none rounded-xl border-0 bg-white px-4 py-3 text-lg font-semibold text-navy placeholder:font-normal placeholder:text-navy/40 focus:outline-none focus:ring-4 focus:ring-teal"
              />
              <p className="mt-1 text-right text-xs text-white/50">
                {text.length}/{MAX_LEN}
              </p>
            </div>

            <div>
              <label htmlFor="pot-email" className="block text-sm font-semibold">
                Email <span className="font-normal text-white/60">(optional, to hear if it&rsquo;s approved)</span>
              </label>
              <input
                id="pot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2 w-full rounded-xl border-0 bg-white px-4 py-3 text-navy placeholder:text-navy/40 focus:outline-none focus:ring-4 focus:ring-teal"
              />
              <p className="mt-1 text-xs text-white/50">
                Only used to tell you the verdict, then deleted.
              </p>
            </div>

            {/* Honeypot: hidden from people, irresistible to bots. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </label>
            </div>

            {status === "error" && (
              <p role="alert" className="rounded-xl bg-[#c8102e]/20 px-4 py-3 text-sm font-semibold text-white">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={status === "sending"}
              className="w-full rounded-full bg-cream px-6 py-3.5 text-base font-bold text-navy transition-colors hover:bg-teal disabled:cursor-wait disabled:opacity-70"
            >
              {status === "sending" ? "Dropping it in…" : "Drop it in the pot"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
