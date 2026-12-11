import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useApp } from "../data";
import { Dates, serviceLabel } from "../model";
import { Modal, Muted, readFile } from "../ui";
export function PublishReport({ appointment: a, onClose }) {
    const { staff, run, busy } = useApp();
    const [summary, setSummary] = useState("");
    const [file, setFile] = useState(null);
    const [fileError, setFileError] = useState("");
    return (_jsxs(Modal, { title: "Publish report", onClose: onClose, children: [_jsxs("div", { className: "card card-soft", children: [_jsx("b", { children: a.patientName }), _jsxs("div", { children: [serviceLabel(a.type), " \u00B7 ", Dates.date(a.dateTime)] })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Impression / message to patient (optional)" }), _jsx("textarea", { rows: 5, value: summary, onChange: (e) => setSummary(e.target.value) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: "Signed report PDF (up to 5 MB)" }), _jsx("input", { type: "file", accept: "application/pdf", onChange: async (e) => {
                            setFileError("");
                            const f = e.target.files?.[0];
                            if (!f)
                                return setFile(null);
                            try {
                                setFile(await readFile(f));
                            }
                            catch (err) {
                                setFile(null);
                                setFileError(err.message);
                                e.target.value = "";
                            }
                        } })] }), fileError && _jsx("div", { className: "error", children: fileError }), !file && !summary.trim() && _jsx(Muted, { children: "Add a PDF, a message, or both." }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "btn-outline", onClick: onClose, children: "Cancel" }), _jsx("button", { disabled: busy || (!file && !summary.trim()), onClick: async () => {
                            if (await run(() => staff.publishReport(a, summary.trim(), file), "Report published. The patient has been told."))
                                onClose();
                        }, children: busy ? "Publishing…" : "Publish and notify patient" })] })] }));
}
