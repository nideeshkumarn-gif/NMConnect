import { useApp, useCollection, useMyConsults } from "../data";
import { Icon } from "../theme";
import { awaitingReply } from "./Teleconsult";
import {
  Appointment, Dates, SERVICE_TYPES, ServiceType, byPriority, dayKind, isScan, isUnplanned, isUrgent, scanDayFor, serviceLabel,
} from "../model";
import { Card, Empty, Muted, PriorityTag, Section, StatusChip, shortDate } from "../ui";
import { useFollowUpsDue } from "./FollowUps";
import { MobilityChip, usePeople } from "./Patients";
import { StorageHomeCard } from "./Storage";

function Tile({ n, label, sub, href, tone }: { n: number; label: string; sub?: string; href: string; tone?: "warn" | "ok" | "bad" }) {
  return (
    <a className={`tile ${tone ? "tile-" + tone : ""}`} href={href}>
      <b>{n}</b>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
    </a>
  );
}

/** What the coloured line on top of each Home tile means. Keep in step with the tone rules in Home(). */
function TileKey() {
  return (
    <div className="tile-key" role="note" aria-label="Colour key for the tiles">
      <span title="Ward, ICU or priority patients are waiting"><i className="tk tk-bad" />Urgent waiting</span>
      <span title="Something here needs a member of staff to act"><i className="tk tk-warn" />Needs staff action</span>
      <span title="Nothing for staff to do now; the number is for information"><i className="tk tk-none" />Nothing to do</span>
    </div>
  );
}

const live = (a: Appointment) => a.status !== "CANCELLED" && a.status !== "NO_SHOW";

export function Home() {
  const { user } = useApp();
  const { rows: appts } = useCollection("appointments");
  const { rows: reqs } = useCollection("changeRequests");
  const { rows: docs } = useCollection("documents");
  const { rows: reports } = useCollection("reports");
  const { rows: slots } = useCollection("openSlots");
  const { rows: scanDays } = useCollection("scanDays");
  const { rows: holidays } = useCollection("holidays");
  const { due } = useFollowUpsDue();
  const { people } = usePeople();

  const today = Dates.today();
  const todays = appts.filter((a) => a.dateTime > 0 && Dates.sameDay(a.dateTime, today) && live(a)).sort((a, b) => a.dateTime - b.dateTime);
  const waitingIn = todays.filter((a) => a.status === "CHECKED_IN").length;
  const doneToday = todays.filter((a) => a.status === "COMPLETED" || a.status === "REPORT_READY").length;
  const toCome = todays.filter((a) => a.status === "CONFIRMED" || a.status === "REQUESTED");
  const scanReqs = appts.filter((a) => isUnplanned(a) && isScan(a.type));
  const urgent = scanReqs.filter(isUrgent).sort(byPriority);
  const claimed = slots.filter((s) => s.status === "CLAIMED").length;
  const toNotify = slots.filter((s) => s.status === "NEW" && s.dateTime > Date.now()).length;
  const opd = appts.filter((a) => a.status === "REQUESTED" && a.dateTime > 0).length;
  const changes = reqs.filter((r) => r.status === "PENDING").length;
  const newDocs = docs.filter((d) => !d.reviewed).length;
  const toPublish = appts.filter((a) => a.status === "COMPLETED").length;
  const toCollect = reports.filter((r) => !r.collectedAt).length;
  const soon = appts
    .filter((a) => a.status === "CONFIRMED" && a.dateTime >= Dates.addDays(today, 1) && a.dateTime < Dates.addDays(today, 3) && !a.patientConfirmedAt)
    .sort((a, b) => a.dateTime - b.dateTime);
  const week = Array.from({ length: 7 }, (_, i) => Dates.addDays(today, i));
  const load = (day: number, cat: "PET" | "GAMMA") =>
    appts.filter((a) => a.dateTime > 0 && live(a) && Dates.sameDay(a.dateTime, day) && SERVICE_TYPES[a.type]?.category === cat).length;
  /** Patients per day for the scans of a kind that run that day (0 = no limit set). */
  const capacity = (day: number, cat: "PET" | "GAMMA") => {
    if (holidays.some((h) => Dates.sameDay(h.date, day))) return 0;
    return (Object.keys(SERVICE_TYPES) as ServiceType[])
      .filter((t) => SERVICE_TYPES[t].category === cat)
      .map((t) => scanDayFor(t, scanDays))
      .filter((sd) => sd.capacity > 0 && ["regular", "extra"].includes(dayKind(sd, day)))
      .reduce((sum, sd) => sum + sd.capacity, 0);
  };
  const maxLoad = Math.max(1, ...week.flatMap((d) => [load(d, "PET"), load(d, "GAMMA"), capacity(d, "PET"), capacity(d, "GAMMA")]));
  const personOf = (a: Appointment) => people.find((p) => p.id && p.id === a.personId);
  const hour = new Date().getHours();
  const { rows: consults } = useMyConsults();
  const { rows: plans } = useCollection("therapyPlans");
  const waitingConsults = consults.filter((c) => awaitingReply(c, user.uid)).length;
  const active = plans.filter((p) => p.active);
  const therapySoon = active.flatMap((p) => p.cycles).filter((c) => c.status === "PLANNED" && c.date >= today && c.date < Dates.addDays(today, 7)).length;
  const therapyUnset = active.filter((p) => { const nx = p.cycles.find((c) => c.status === "PLANNED" || c.status === "POSTPONED"); return nx && !nx.date; }).length;

  return (
    <>
      <h1>{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}{user.name ? `, ${user.name}` : ""}</h1>
      <p className="muted" style={{ marginTop: -12, marginBottom: 20 }}>{Dates.date(today)}</p>

      <nav className="quick" aria-label="Go to">
        {([
          ["today", "Appointments", "Day list, check-in"],
          ["planning", "Scan planning", "PET and gamma requests"],
          ["reports", "Reports", "Hard copy collection"],
          ["followups", "Follow-ups", "Histopathology, condition"],
          ["teleconsult", "Teleconsult", "Patients asking for advice"],
          ["requests", "OPD & requests", "OPD and change requests"],
          ["therapy", "Therapy planning", "Lu-177 and I-131 cycles"],
          ["patients", "Patients", "Profiles and history"],
        ] as const).map(([k, label, sub]) => (
          <a key={k} href={`#${k}`} className="quick-btn">
            <span className="quick-ic"><Icon name={k} /></span>
            <span><b>{label}</b><small>{sub}</small></span>
          </a>
        ))}
      </nav>

      <TileKey />
      <div className="tiles">
        <Tile n={todays.length} label="Booked today" sub={`${waitingIn} waiting · ${doneToday} done`} href="#today" />
        <Tile n={scanReqs.length} label="Scan requests to plan" sub={urgent.length ? `${urgent.length} ward / ICU / priority` : undefined} href="#planning" tone={urgent.length ? "bad" : scanReqs.length ? "warn" : undefined} />
        <Tile n={claimed} label="Freed slots asked for" sub={toNotify ? `${toNotify} free slot${toNotify === 1 ? "" : "s"} not notified yet` : undefined} href="#planning" tone={claimed || toNotify ? "warn" : undefined} />
        <Tile n={toPublish} label="Reports to publish" href="#today" tone={toPublish ? "warn" : undefined} />
        <Tile n={toCollect} label="Hard copies to collect" sub={toCollect ? "Waiting for the patient to come" : undefined} href="#reports" />
        <Tile n={due.length} label="Follow-ups due" href="#followups" tone={due.length ? "warn" : undefined} />
        <Tile n={waitingConsults} label="Teleconsults waiting for you" href="#teleconsult" tone={waitingConsults ? "warn" : undefined} />
        <Tile n={opd + changes} label="OPD & change requests" sub={`${opd} OPD · ${changes} changes`} href="#requests" tone={opd + changes ? "warn" : undefined} />
        <Tile n={therapySoon} label="Therapy cycles in 7 days" sub={therapyUnset ? `${therapyUnset} next cycle without a date` : undefined} href="#therapy" tone={therapyUnset ? "warn" : undefined} />
        <Tile n={newDocs} label="New documents" href="#documents" tone={newDocs ? "warn" : undefined} />
      </div>

      <div className="two-col" style={{ marginTop: 26 }}>
        <div>
          <Section title="Still to come today" count={toCome.length}>
            <Card>
              {toCome.length === 0 ? <Empty>Everyone booked for today has arrived.</Empty> : (
                <table className="table dense">
                  <tbody>
                    {toCome.slice(0, 8).map((a) => {
                      const p = personOf(a);
                      return (
                        <tr key={a.id}>
                          <td className="nowrap">{Dates.time(a.dateTime)}</td>
                          <td><span className="name-line"><b>{a.patientName}</b><PriorityTag a={a} icons />{p && <MobilityChip m={p.mobility} icon />}</span><span className="muted clip" title={serviceLabel(a.type)}>{serviceLabel(a.type)}</span></td>
                          <td><StatusChip status={a.status} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {toCome.length > 8 && <Muted>and {toCome.length - 8} more on the <a href="#today">Day list</a>.</Muted>}
            </Card>
          </Section>

          <Section title="Not yet confirmed by patient" count={soon.length}>
            <Card>
              {soon.length === 0 ? <Empty>Everyone due in the next two days has confirmed.</Empty> : (
                <table className="table dense">
                  <tbody>
                    {soon.slice(0, 10).map((a) => (
                      <tr key={a.id}>
                        <td className="nowrap">{shortDate(a.dateTime)} · {Dates.time(a.dateTime)}</td>
                        <td><b className="nowrap">{a.patientName}</b><span className="muted clip" title={serviceLabel(a.type)}>{serviceLabel(a.type)}</span></td>
                        <td className="nowrap">{personOf(a)?.mobile}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {soon.length > 10 && <Muted>and {soon.length - 10} more. Call them, or see the Planned list in <a href="#planning">Scan planning</a>.</Muted>}
            </Card>
          </Section>
        </div>

        <div>
          <Section title="Scan load, next 7 days">
            <Card>
              <div className="load">
                <div className="load-legend"><span><i className="lg lg-pet" />PET</span><span><i className="lg lg-gamma" />Gamma</span></div>
                {week.map((d) => (
                  <div key={d} className="load-row">
                    <span className="load-day">{d === today ? "Today" : new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}</span>
                    <div className="load-bars">
                      <LoadBar kind="pet" n={load(d, "PET")} cap={capacity(d, "PET")} max={maxLoad} />
                      <LoadBar kind="gamma" n={load(d, "GAMMA")} cap={capacity(d, "GAMMA")} max={maxLoad} />
                    </div>
                  </div>
                ))}
                <Muted>Booked / patients per day. Set the daily limit for each scan in Scan planning.</Muted>
              </div>
            </Card>
          </Section>

          <Section title="Ward, ICU and priority requests" count={urgent.length}>
            <Card>
              {urgent.length === 0 ? <Empty>No urgent scan requests waiting.</Empty> : (
                <table className="table dense">
                  <tbody>
                    {urgent.slice(0, 8).map((a) => (
                      <tr key={a.id}>
                        <td><span className="name-line"><b>{a.patientName}</b><PriorityTag a={a} icons /></span>{a.priorityReason && <span className="muted clip prio-line" title={a.priorityReason}>{a.priorityReason}</span>}</td>
                        <td><span className="clip" title={serviceLabel(a.type)}>{serviceLabel(a.type)}</span></td>
                        <td className="nowrap muted" title={`Asked ${Dates.date(a.createdAt)}`}>{shortDate(a.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {urgent.length > 0 && <div className="row"><a className="btn-link" href="#planning">Plan them</a></div>}
            </Card>
          </Section>

          <StorageHomeCard />
        </div>
      </div>
    </>
  );
}

/** One bar: booked out of the day's capacity, with any overbooking in red. */
function LoadBar({ kind, n, cap, max }: { kind: "pet" | "gamma"; n: number; cap: number; max: number }) {
  const over = cap > 0 && n > cap ? n - cap : 0;
  const label = cap > 0 ? `${n}/${cap}${over ? ` · ${over} over` : n === cap ? " · full" : ""}` : n ? `${n} booked` : "";
  const name = kind === "pet" ? "PET" : "Gamma";
  return (
    <div className="lbar" title={`${name}: ${cap > 0 ? `${n} of ${cap} booked${over ? `, ${over} over capacity` : ""}` : `${n} booked, no daily limit set`}`}>
      <div className="lbar-track" style={{ width: `${(Math.max(cap, n) / max) * 100}%` }}>
        {cap > 0 && <div className="lbar-cap" style={{ width: `${(cap / Math.max(cap, n)) * 100}%` }} />}
        <div className={`lbar-fill bar-${kind}`} style={{ width: `${((n - over) / Math.max(cap, n, 1)) * 100}%` }} />
        {over > 0 && <div className="lbar-over" style={{ width: `${(over / n) * 100}%` }} />}
      </div>
      <span className={`lbar-label ${over ? "bad" : ""}`}>{label}</span>
    </div>
  );
}
