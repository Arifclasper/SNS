import { NotebookEditor } from "@/components/admin/NotebookEditor";
import { PageHeader } from "@/components/admin/PageHeader";
import { STORE_DATE_LOCALE } from "@/lib/config";
import {
  getNotebookEntryByDay,
  listNotebookEntries,
  storeDayKey,
} from "@/lib/queries";
import { STORE_TIME_ZONE } from "@/lib/utils";

export const metadata = { title: "Pookie notebook" };

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar day keys are formatted in UTC so the day never shifts. */
function formatDay(day: string) {
  if (!DAY_KEY_RE.test(day)) return day;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(STORE_DATE_LOCALE, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Time of the last save in the store's timezone. */
function formatSavedTime(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(STORE_DATE_LOCALE, {
    timeZone: STORE_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** One-line preview of a past page for the closed <details> summary. */
function excerptOf(body: string) {
  const flat = body.replace(/\s+/g, " ").trim();
  if (!flat) return "A blank page.";
  return flat.length > 120 ? `${flat.slice(0, 119)}…` : flat;
}

export default async function NotebookPage() {
  const today = storeDayKey();
  const [todayEntry, entries] = await Promise.all([
    getNotebookEntryByDay(today),
    listNotebookEntries(),
  ]);

  const pastEntries = entries.filter((entry) => entry.day !== today);

  return (
    <>
      <PageHeader
        title="Pookie notebook"
        description="A private page for today — thoughts, reminders, little wins. Older pages stay read-only."
        action={
          <span className="pill bg-brand-soft text-brand-ink">
            <span aria-hidden="true">♡</span> Private
          </span>
        }
      />

      <section className="pookie-paper px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-brand/80">
              {todayEntry ? "Today’s page" : "A fresh page"}
            </p>
            <h2 className="pookie-title mt-1 text-[27px] leading-tight text-brand-ink sm:text-[32px]">
              Today · {formatDay(today)}
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="pookie-title text-[28px] leading-none text-brand/60"
          >
            ♡
          </span>
        </div>

        <div className="mt-5">
          <NotebookEditor
            initialBody={todayEntry?.body ?? ""}
            initialSavedAt={todayEntry?.updated_at ?? null}
          />
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="pookie-title text-[24px] leading-tight text-ink">
              Past pages
            </h2>
            <span className="pill bg-brand-soft text-brand-ink">
              {pastEntries.length}{" "}
              {pastEntries.length === 1 ? "page" : "pages"}
            </span>
          </div>
          <p className="text-[11px] text-muted">Little moments, kept safe.</p>
        </div>

        {pastEntries.length === 0 ? (
          <div className="card px-6 py-14 text-center">
            <p
              aria-hidden="true"
              className="pookie-title text-[26px] leading-none text-brand/60"
            >
              ☾ ♡
            </p>
            <p className="pookie-title mt-2 text-[22px] text-ink">
              No past pages yet
            </p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[12px] leading-relaxed text-muted">
              Tomorrow, today&rsquo;s page will be tucked in here for you to read
              back. For now, this little corner is brand new.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {pastEntries.map((entry) => {
              const savedTime = formatSavedTime(entry.updated_at);
              return (
                <li key={entry.id} className="pookie-paper overflow-hidden">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden sm:px-6">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 text-[12px] leading-none text-brand/70 transition-transform group-open:rotate-90"
                      >
                        ▸
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="pookie-title block text-[19px] leading-snug text-brand-ink">
                          {formatDay(entry.day)}
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] leading-relaxed text-ink-soft/80">
                          {excerptOf(entry.body)}
                        </span>
                      </span>
                      <span className="shrink-0 pt-0.5 text-right text-[10px] leading-relaxed text-muted">
                        {savedTime ? `Saved ${savedTime}` : "Saved"}
                      </span>
                    </summary>
                    <div className="border-t border-line/70 px-5 py-4 sm:px-6">
                      <p className="whitespace-pre-line break-words font-brand-serif text-[16px] leading-8 text-ink-soft">
                        {entry.body || "This page stayed blank."}
                      </p>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
