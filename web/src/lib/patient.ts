/**
 * Waits before each new try, in ms. The database sleeps when nobody's here, and the first requests
 * after that can fail or go unanswered while it wakes up.
 */
const WAITS = [400, 800, 1500, 3000, 5000, 8000];
/** How long to wait for an answer before asking again. It grows with each try, in case the connection is just slow. */
const patience = (tries: number) => 5000 * (tries + 1);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Asks again, for a while, until the answer is good. Only for reading: saving again could save twice. */
export async function untilGood<Answer>(ask: (tries: number) => Promise<Answer>, good: (answer: Answer) => boolean, waits = WAITS): Promise<Answer> {
  for (const [tries, ms] of waits.entries()) {
    try {
      const answer = await ask(tries);
      if (good(answer)) return answer;
    } catch {
      // The last try below says what's wrong, if it still is
    }
    await wait(ms);
  }
  return ask(waits.length);
}

/** What we ask for is always there, so any failure is worth another try, except being told it's private. */
const settled = ({ ok, status }: Response) => ok || status === 403;

async function fetchOnce(tries: number, input: RequestInfo | URL, init?: RequestInit) {
  const quiet = new AbortController();
  const timer = setTimeout(() => quiet.abort(), patience(tries));
  try {
    return await fetch(input, { ...init, signal: quiet.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** `fetch` for reading things, which doesn't give up straight away. */
export const patientFetch: typeof fetch = (input, init) =>
  untilGood((tries) => fetchOnce(tries, input, init), settled);

/** For the database: patient when reading, one try when saving. */
export const databaseFetch: typeof fetch = (input, init) =>
  (init?.method ?? "GET") === "GET" ? patientFetch(input, init) : fetch(input, init);
