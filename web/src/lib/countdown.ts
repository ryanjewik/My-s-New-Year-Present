export interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Time until `target`, or null once it has arrived. */
export function timeLeft(target: Date, now: Date): TimeLeft | null {
  const total = Math.ceil((target.getTime() - now.getTime()) / 1000);
  if (total <= 0) return null;
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 13 days, 3 hours, 48 minutes, 24 seconds -> "13:03:48:24" */
export function formatTimeLeft({ days, hours, minutes, seconds }: TimeLeft): string {
  return [days, hours, minutes, seconds].map(pad).join(":");
}

/** The value a <input type="datetime-local"> expects, in this device's time zone. */
export function toInputValue(date: Date): string {
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
