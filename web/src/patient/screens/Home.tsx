import { Appointment, Dates, SERVICE_TYPES, serviceLabel } from "../../model";
import { isActive } from "../actions";
import { addToCalendar } from "../calendar";
import { comfortForToday, PrepGuide } from "../guides";
import { go } from "../router";
import { useApp } from "../store";
import { EnquiryReplies, NoticeCards } from "./Desk";
import { RestoreCard } from "./Account";
import { Card, CareIllustration, Muted, Row, SectionTitle, SoftIcon, StatusChip, Title } from "../ui";

const DAY = 86_400_000;

const greeting = () => {
  const h = new Date().getHours();
  return h >= 4 && h <= 11 ? "Good morning" : h >= 12 && h <= 16 ? "Good afternoon" : "Good evening";
};
const isScan = (a: Appointment) => ["PET", "GAMMA"].includes(SERVICE_TYPES[a.type]?.category);
const isTherapy = (a: Appointment) => SERVICE_TYPES[a.type]?.category === "THERAPY";
export const waitingScans = (appts: Appointment[]) => appts.filter((a) => isScan(a) && a.dateTime === 0 && a.status === "REQUESTED");

/** Cancelled or missed in the last 3 weeks and not re-booked: we gently offer a new time. */
function needsNewTime(appts: Appointment[], now: number) {
  return appts.filter((a) =>
    (a.status === "CANCELLED" || a.status === "NO_SHOW") && a.dateTime > now - 21 * DAY &&
    !appts.some((x) => x.type === a.type && isActive(x) && x.createdAt > a.createdAt));
}
export const rebookPath = (a: Appointment) => (isTherapy(a) ? "contact" : `book/${a.type}`);

export function HomeScreen() {
  const { user, appointments: appts, reports, holidays, loaded } = useApp();
  const now = Date.now();
  const next = appts.find((a) => isActive(a) && a.dateTime >= Dates.today());
  const toRebook = needsNewTime(appts, now);
  const nextHoliday = holidays.find((h) => h.date >= Dates.today());
  const firstName = user.name.trim(); // full name, so titles/ranks ("Lt Col", "Dr") are not shown alone
  const waiting = waitingScans(appts);
  const fresh = reports.filter((r) => now - r.readyAt < 14 * DAY);

  return (
    <div className="screen">
      <div className="hello">
        <CareIllustration size={80} />
        <div>
          <p className="hello-greet">{greeting()},</p>
          <p className="hello-name">{firstName}</p>
          <Muted>We're glad you're here.</Muted>
        </div>
      </div>

      <RestoreCard />
      <NoticeCards />
      <ConfirmCards />
      <ConsultReplies />
      <EnquiryReplies />
      <CompleteDetailsCard />
      <SlotOffers />

      {waiting.length > 0 && (
        <Card onClick={() => go("visits")}>
          <Title>We're planning your {waiting.map((a) => serviceLabel(a.type)).join(", ")}</Title>
          <Muted>We have your request and form. We'll let you know the date here as soon as it's planned.</Muted>
        </Card>
      )}

      {toRebook.map((a) => (
        <Card key={"rb" + a.id}>
          <div className="with-icon">
            <SoftIcon name="heart" tone="rose" />
            <div className="stack-sm">
              <Title>{a.status === "NO_SHOW" ? `We missed you, ${firstName || "friend"}` : `We're sorry about your ${serviceLabel(a.type)}`}</Title>
              <p>
                {a.status === "NO_SHOW"
                  ? "We hope everything is alright. Your health still matters to us, so whenever you're ready, we'll find you a new time."
                  : `Your visit${a.dateTime ? ` on ${Dates.date(a.dateTime)}` : ""} couldn't go ahead${a.notes ? ` (${a.notes.charAt(0).toLowerCase()}${a.notes.slice(1)})` : ""}. We know plans matter, and we've kept room for you. Pick a time that suits you and we'll take care of the rest.`}
              </p>
              <Row>
                <button className="btn" onClick={() => go(rebookPath(a))}>Find a new time</button>
                <button className="btn-text" onClick={() => go("contact")}>Talk to us</button>
              </Row>
            </div>
          </div>
        </Card>
      ))}

      {next ? (
        <Card highlight>
          <Muted>{isTherapy(next) ? "Your next therapy" : "We'll see you on"}</Muted>
          <p className="big-date">{Dates.date(next.dateTime)}</p>
          <p className="big-sub">{Dates.time(next.dateTime)} · {serviceLabel(next.type)}</p>
          {next.doctorName && <Muted>With {next.doctorName}</Muted>}
          <StatusChip status={next.status} />
          {next.status === "CHECKED_IN" && next.queueNumber > 0 && (
            <p className="token">Your token: {next.queueNumber}. Please relax, we'll call you soon.</p>
          )}
          <p>{PrepGuide.whatToExpect(next.type)}</p>
          <Row>
            <button className="btn-text" onClick={() => go(`prep/${next.type}`)}>How to prepare</button>
            {next.status !== "REQUESTED" && <button className="btn-text" onClick={() => addToCalendar(next)}>Add to Calendar</button>}
            <button className="btn-text" onClick={() => go(`change/${next.id}`)}>Need to change it?</button>
          </Row>
        </Card>
      ) : loaded && toRebook.length === 0 && (
        <Card>
          <Title>Nothing booked right now</Title>
          <Muted>Whenever you need us, booking takes less than a minute.</Muted>
          <button className="btn" onClick={() => go("book")}>Book a visit</button>
        </Card>
      )}

      {fresh.length > 0 && (
        <Card onClick={() => go("reports")}>
          <div className="with-icon">
            <SoftIcon name="reports" tone="honey" />
            <div>
              <Title>Your report is ready</Title>
              <Muted>{fresh.map((r) => r.title).join(", ")}. Tap to read it.</Muted>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="with-icon">
          <SoftIcon name="spa" tone="sage" />
          <p>{comfortForToday()}</p>
        </div>
      </Card>

      <SectionTitle>How can we help?</SectionTitle>
      <div className="tiles">
        <Tile label="Scan request" icon="scan" to="book/SCAN" />
        <Tile label="OPD visit" icon="doctor" to="book/OPD_CONSULT" />
        <Tile label="Teleconsult" icon="chat" to="consults" />
        <Tile label="My therapy" icon="spa" to="therapy" />
        <Tile label="My reports" icon="reports" to="reports" />
        <Tile label="Send a document" icon="upload" to="documents" />
        <Tile label="Doctors & holidays" icon="people" to="doctors" />
        <Tile label="Call, visit or ask us" icon="phone" to="contact" />
      </div>
      {nextHoliday && <Muted>A small heads-up: we're closed on {Dates.date(nextHoliday.date)} for {nextHoliday.name}.</Muted>}
    </div>
  );
}

function Tile({ label, icon, to }: { label: string; icon: string; to: string }) {
  return (
    <button type="button" className="tile" onClick={() => go(to)}>
      <SoftIcon name={icon} />
      <span>{label}</span>
    </button>
  );
}

/** Visits in the next 2 days not yet confirmed: "Can you make it?" (the app's 2-day reminder). */
export function ConfirmCards() {
  const { appointments, act, run, busy } = useApp();
  const today = Dates.today();
  const due = appointments.filter((a) =>
    isActive(a) && a.dateTime > 0 && a.patientConfirmedAt === 0 && a.status !== "REQUESTED" &&
    Dates.startOfDay(a.dateTime) >= today && Dates.startOfDay(a.dateTime) <= Dates.addDays(today, 2));
  return (
    <>
      {due.map((a) => (
        <Card key={"cf" + a.id} highlight>
          <Title>Can you make it?</Title>
          <p>{serviceLabel(a.type)}{a.patientName ? ` for ${a.patientName}` : ""} · {Dates.dateTime(a.dateTime)}</p>
          <Muted>Please confirm so we can keep everything ready for you. If the day doesn't work, just ask to reschedule.</Muted>
          <Row>
            <button className="btn" disabled={busy} onClick={() => run(() => act.confirmAttendance(a), "Thank you, we'll see you then")}>Yes, I'll come</button>
            <button className="btn-outline" onClick={() => go(`change/${a.id}`)}>Reschedule</button>
          </Row>
        </Card>
      ))}
    </>
  );
}

function ConsultReplies() {
  const { consults, user } = useApp();
  const replies = consults.filter((c) => c.status === "OPEN" && c.lastMessageBy && c.lastMessageBy !== user.uid);
  return (
    <>
      {replies.map((c) => (
        <Card key={"cr" + c.id} highlight onClick={() => go(`consult/${c.id}`)}>
          <Title>{c.doctorName} replied</Title>
          <Muted>{c.lastMessagePreview} · tap to read</Muted>
        </Card>
      ))}
    </>
  );
}

function CompleteDetailsCard() {
  const { people } = useApp();
  // Same rule as the Android app: a patient signed up with name and mobile only (age 0) still needs the full details.
  const p = people.find((x) => !x.id || x.age <= 0);
  if (!p) return null;
  return (
    <Card onClick={() => go(`person/${p.id || "self"}`)}>
      <Title>Please complete {people.length > 1 ? `${p.name.split(" ")[0]}'s` : "your"} details</Title>
      <Muted>Age, service details and where you're staying, so we can plan your visit well.</Muted>
    </Card>
  );
}

/** Freed scan times offered to a patient waiting for the same scan. */
export function SlotOffers() {
  const { user, appointments, openSlots, act, run, busy } = useApp();
  const now = Date.now();
  const waiting = waitingScans(appointments);
  const mine = openSlots.filter((s) => s.status === "CLAIMED" && s.claimedBy === user.uid);
  const offers = openSlots.filter((s) => s.status === "OPEN" && s.dateTime > now && waiting.some((w) => w.type === s.type));
  return (
    <>
      {mine.map((s) => (
        <Card key={"m" + s.id}>
          <Title>We're confirming your time</Title>
          <p>{serviceLabel(s.type)} · {Dates.dateTime(s.dateTime)}</p>
          <Muted>You asked for this time. We'll confirm it very soon.</Muted>
        </Card>
      ))}
      {offers.map((s) => {
        const w = waiting.find((x) => x.type === s.type)!;
        return (
          <Card key={"o" + s.id} highlight>
            <Title>A time just opened up for you</Title>
            <p>{serviceLabel(s.type)} · {Dates.dateTime(s.dateTime)}</p>
            <Muted>Someone couldn't make it, so this time is free. Would you like it? If not, no problem, we'll still plan a date for you.</Muted>
            <button className="btn" disabled={busy} onClick={() => run(() => act.claimSlot(s, w), "Lovely, we'll confirm it very soon")}>
              Yes, I'd like this time
            </button>
          </Card>
        );
      })}
    </>
  );
}


