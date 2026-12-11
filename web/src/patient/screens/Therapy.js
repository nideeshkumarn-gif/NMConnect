import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { CYCLE_STATUS_LABEL, Dates, serviceLabel } from "../../model";
import { PrepGuide, RadiationSafety } from "../guides";
import { go } from "../router";
import { useApp } from "../store";
import { Bullets, Card, Field, Muted, Row, SectionTitle, Title } from "../ui";
const nextCycle = (p) => p.cycles.filter((c) => c.status === "PLANNED" && c.date > 0).sort((a, b) => a.date - b.date)[0];
const cycleText = (c) => c.status === "DONE" ? "Done" + (c.date > 0 ? ` · ${Dates.date(c.date)}` : "")
    : c.status === "PLANNED" ? (c.date > 0 ? Dates.dateTime(c.date) : "Date to be fixed")
        : c.status === "POSTPONED" ? CYCLE_STATUS_LABEL.POSTPONED : "Not going ahead";
export function TherapyScreen() {
    const { therapyPlans, act, run, busy } = useApp();
    const [feeling, setFeeling] = useState("");
    const active = therapyPlans.filter((p) => p.active);
    return (_jsxs("div", { className: "screen", children: [!active.length && _jsx(Muted, { children: "No therapy planned yet. Your doctor will plan it with you after your consultation, and we'll walk you through every step." }), active.map((p) => {
                const nxt = nextCycle(p);
                return (_jsxs(Card, { highlight: true, children: [_jsx(Title, { children: serviceLabel(p.type) }), _jsxs(Muted, { children: ["For ", p.patientName, " \u00B7 ", p.cycles.filter((c) => c.status === "DONE").length, " of ", p.totalCycles, " cycles done"] }), _jsx("div", { className: "cycles", children: [...p.cycles].sort((a, b) => a.number - b.number).map((c) => (_jsxs("div", { className: `cycle ${c === nxt ? "next" : ""} cy-${c.status.toLowerCase()}`, children: [_jsxs("span", { children: ["Cycle ", c.number] }), _jsx("span", { children: cycleText(c) })] }, c.number))) }), p.investigationsNeeded && _jsxs("p", { className: "strong", children: ["Before each cycle, please send: ", p.investigationsNeeded] }), _jsxs(Row, { children: [_jsx("button", { className: "btn-text", onClick: () => go("documents/THERAPY_DOCUMENT"), children: "Send investigations" }), _jsx("button", { className: "btn-text", onClick: () => go(`prep/${p.type}`), children: "How to prepare" })] })] }, p.id));
            }), active.length > 0 && (_jsxs(_Fragment, { children: [_jsx(SectionTitle, { children: "How are you feeling?" }), _jsx(Muted, { children: "Tell us about appetite, tiredness, pain, dry mouth, or anything new since the last cycle. It helps us plan the next one safely." }), _jsx(Field, { label: "In your own words", children: _jsx("textarea", { rows: 3, value: feeling, onChange: (e) => setFeeling(e.target.value) }) }), _jsx("button", { className: "btn", disabled: busy || !feeling.trim(), onClick: async () => { if (await run(() => act.sendConditionUpdate(feeling.trim()), "Thank you for telling us. Your care team will read it."))
                            setFeeling(""); }, children: "Send to the care team" })] })), active[0] && (_jsxs(_Fragment, { children: [_jsxs(SectionTitle, { children: ["Before your ", serviceLabel(active[0].type)] }), _jsx(Bullets, { items: PrepGuide.forType(active[0].type) })] })), _jsx(SectionTitle, { children: "After therapy" }), _jsx(Bullets, { items: RadiationSafety.afterTherapy }), _jsx("button", { className: "btn-outline btn-wide", onClick: () => go("newconsult"), children: "Ask a doctor (teleconsultation)" })] }));
}
