"use client";
import { useEffect, useState } from "react";
import { giveawayOn } from "@/lib/campaign";

// The same server timestamp is used for hydration; the browser then updates once per second.
export function useCampaign(initialNow: number) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return {
    now,
    live: giveawayOn(new Date(now)),
  };
}
export default function CampaignClock({
  deadline,
  now,
  compact = false,
}: {
  deadline: string;
  now: number;
  compact?: boolean;
}) {
  const seconds = Math.max(0, Math.floor((Date.parse(deadline) - now) / 1000));
  const values = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  return (
    <div
      className={`mc-clock${compact ? " mc-clock-small" : ""}`}
      role="timer"
      aria-label={`${values[0]} days, ${values[1]} hours, ${values[2]} minutes remaining`}
    >
      {values.map((value, i) => (
        <div key={i}>
          <strong>{String(value).padStart(2, "0")}</strong>
          <span>{["Days", "Hours", "Mins", "Secs"][i]}</span>
        </div>
      ))}
    </div>
  );
}
