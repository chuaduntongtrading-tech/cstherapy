/*
 * Configure API_URL with the deployed Apps Script Web App /exec URL.
 * Keep ADMIN_KEY out of this file. This is the public booking interface only.
 */
const API_URL = "https://script.google.com/macros/s/AKfycbxlAgyuFKgjphjX3BbPGr6uXvXREHdVGsWn7PkLVaNsWJJFm9-LIDB0E4ess-7-vKw8KA/exec";

const form = document.getElementById("bookingForm");
const dateInput = document.getElementById("appointmentDate");
const slotList = document.getElementById("slotList");
const statusBox = document.getElementById("formStatus");
const submitBtn = document.getElementById("submitBtn");
let selectedSlot = null;

function selectedType() {
  return form.querySelector('input[name="appointmentType"]:checked')?.value || "Routine";
}
function showStatus(message, kind) {
  statusBox.textContent = message;
  statusBox.className = "status " + (kind || "");
}
function localDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth()+1).padStart(2,"0");
  const d = String(date.getDate()).padStart(2,"0");
  return `${y}-${m}-${d}`;
}
function setMinDate() {
  dateInput.min = localDateString(new Date());
}
async function api(payload) {
  if (!API_URL.startsWith("https://script.google.com/")) {
    throw new Error("Pautan sistem belum dipasang. Sila hubungi pentadbir.");
  }
  // text/plain avoids a JSON preflight request. Browser/CORS behavior must still be
  // verified against the actual Apps Script deployment before public launch.
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
    redirect: "follow"
  });
  if (!response.ok) throw new Error("Sistem tidak dapat dihubungi. Cuba lagi sebentar.");
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "Permintaan tidak berjaya.");
  return result.data;
}
function renderSlots(slots) {
  slotList.replaceChildren();
  selectedSlot = null;
  if (!slots.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Tiada slot rutin tersedia pada tarikh ini. Sila pilih Jumaat atau Sabtu yang lain.";
    slotList.appendChild(p);
    return;
  }
  slots.forEach((slot, i) => {
    const label = document.createElement("label");
    label.className = "slot";
    const radio = document.createElement("input");
    radio.type = "radio"; radio.name = "selectedSlot"; radio.value = `${slot.start}|${slot.end}`;
    radio.required = true;
    radio.addEventListener("change", () => { selectedSlot = slot; });
    const text = document.createElement("span");
    text.textContent = `${slot.start} – ${slot.end}`;
    label.append(radio, text);
    slotList.appendChild(label);
  });
}
async function loadAvailability() {
  const date = dateInput.value;
  selectedSlot = null;
  if (!date) { slotList.textContent = "Pilih tarikh untuk melihat slot."; return; }
  if (selectedType() === "Outreach") {
    slotList.textContent = "Outreach tidak menggunakan slot rutin. Masa akan diselaraskan oleh kaunselor.";
    return;
  }
  slotList.textContent = "Sedang menyemak slot…";
  try {
    const data = await api({ action: "availability", date, appointmentType: "Routine" });
    renderSlots(data.slots || []);
  } catch (err) {
    slotList.textContent = err.message;
  }
}
dateInput.addEventListener("change", loadAvailability);
form.querySelectorAll('input[name="appointmentType"]').forEach(r => r.addEventListener("change", () => {
  const outreach = selectedType() === "Outreach";
  document.getElementById("routineArea").hidden = outreach;
  form.elements.outreachDetails.required = outreach;
  if (outreach) { selectedSlot = null; slotList.textContent = "Outreach tidak menggunakan slot rutin."; }
  else loadAvailability();
}));
form.addEventListener("submit", async event => {
  event.preventDefault();
  showStatus("", "");
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const type = selectedType();
  if (type === "Routine" && !selectedSlot) {
    showStatus("Sila pilih satu slot temu janji yang tersedia.", "error"); return;
  }
  const payload = {
    action: "createBooking",
    fullName: data.fullName, dob: data.dob, gender: data.gender,
    faculty: data.faculty, whatsapp: data.whatsapp, email: data.email,
    category: data.category, date: data.date, appointmentType: type,
    outreachDetails: data.outreachDetails || "",
    startTime: type === "Routine" ? selectedSlot.start : "",
    endTime: type === "Routine" ? selectedSlot.end : "",
    consentWhatsApp: form.elements.consentWhatsApp.checked,
    consentEmail: form.elements.consentEmail.checked
  };
  submitBtn.disabled = true; submitBtn.textContent = "Menghantar…";
  try {
    const result = await api(payload);
    showStatus(`Permohonan diterima. Nombor rujukan: ${result.reference}. Status: ${result.status}. Tempahan belum disahkan sehingga diluluskan oleh kaunselor.`, "success");
    form.reset(); selectedSlot = null; slotList.textContent = "Pilih tarikh untuk melihat slot.";
    document.getElementById("routineArea").hidden = false;
  } catch (err) {
    showStatus(err.message || "Permohonan tidak berjaya dihantar.", "error");
  } finally {
    submitBtn.disabled = false; submitBtn.textContent = "Hantar Permohonan";
  }
});
setMinDate();
