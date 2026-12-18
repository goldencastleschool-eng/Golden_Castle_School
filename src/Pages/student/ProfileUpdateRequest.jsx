import { useEffect, useState } from "react";
import { FaUserPen } from "react-icons/fa6";

import API from "../../api/axios.jsx";
import AdminNotification from "../../components/common/AdminNotification.jsx";

const emptyProfile = {
  full_name: "",
  date_of_birth: "",
  guardian: { full_name: "", phone: "", email: "", address: "" },
};

const toDateInput = (value) => (value ? value.slice(0, 10) : "");

const requestStatusStyle = {
  pending: "ui-status--pending",
  approved: "ui-status--approved",
  rejected: "ui-status--rejected",
};

function ProfileUpdateRequest() {
  const [profile, setProfile] = useState(emptyProfile);
  const [form, setForm] = useState(emptyProfile);
  const [reason, setReason] = useState("");
  const [requests, setRequests] = useState([]);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const load = async () => {
    const { data } = await API.get("/students/me/profile-update-requests");
    const nextProfile = {
      ...data.profile,
      date_of_birth: toDateInput(data.profile?.date_of_birth),
      guardian: { ...emptyProfile.guardian, ...(data.profile?.guardian || {}) },
    };
    setProfile(nextProfile);
    setForm(nextProfile);
    setRequests(data.requests || []);
    setRemaining(data.requests_remaining || 0);
  };

  useEffect(() => {
    load().catch((error) => setStatus({ type: "error", message: error.response?.data?.message || "Unable to load your profile." })).finally(() => setLoading(false));
  }, []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const updateGuardian = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, guardian: { ...current.guardian, [name]: value } }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus({ type: "", message: "" });
    try {
      const { data } = await API.post("/students/me/profile-update-requests", {
        requested_values: form,
        reason,
      });
      setRequests((current) => [data.request, ...current]);
      setRemaining(data.requests_remaining);
      setReason("");
      setStatus({ type: "success", message: "Your profile update request has been sent for school approval." });
    } catch (error) {
      setStatus({ type: "error", message: error.response?.data?.message || "Unable to submit the request." });
    } finally {
      setSaving(false);
    }
  };

  return <div className="px-6 py-8 lg:px-10">
    <AdminNotification status={status} onDismiss={() => setStatus({ type: "", message: "" })} />
    <div className="mb-8"><p className="ui-page-header__eyebrow">Student self-service</p><div className="mb-5 mt-3 flex h-14 w-14 items-center justify-center rounded-lg bg-button text-xl text-secondary"><FaUserPen /></div><h2 className="text-3xl font-extrabold text-secondary">Profile Update Request</h2><p className="mt-3 max-w-2xl text-secondary/75">Submit corrections to your official profile. The school must approve every change before it takes effect.</p></div>
    <div className="ui-notice mb-6 p-4 font-semibold"><strong className="text-button">{remaining ? `${remaining} of 3 requests remaining.` : "No requests remaining."}</strong> A submitted request uses one request even if it is rejected.</div>
    <form onSubmit={submit} className="ui-card p-6">
      <fieldset disabled={loading || saving || remaining === 0} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <input className="ui-input" name="full_name" value={form.full_name} onChange={updateField} placeholder="Child's full name" required />
        <input className="ui-input" name="date_of_birth" type="date" value={form.date_of_birth} onChange={updateField} max={new Date().toISOString().slice(0, 10)} required />
        <input className="ui-input" name="full_name" value={form.guardian.full_name} onChange={updateGuardian} placeholder="Parent or guardian full name" required />
        <input className="ui-input" name="phone" type="tel" value={form.guardian.phone} onChange={updateGuardian} placeholder="Parent or guardian phone number" required />
        <input className="ui-input" name="email" type="email" value={form.guardian.email} onChange={updateGuardian} placeholder="Parent or guardian email (optional)" />
        <textarea className="ui-input min-h-24 md:col-span-2" name="address" value={form.guardian.address} onChange={updateGuardian} placeholder="Home address" required />
        <textarea className="ui-input min-h-28 md:col-span-2" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this update needed?" maxLength="1000" required />
        <button type="submit" className="ui-button-primary md:col-span-2" disabled={loading || saving || remaining === 0}>{saving ? "Submitting request..." : "Submit for approval"}</button>
      </fieldset>
    </form>
    <section className="ui-card mt-8 overflow-hidden"><div className="border-b border-primary/10 p-5"><h3 className="text-xl font-extrabold text-primary">Request history</h3></div><div className="divide-y divide-primary/10">{requests.length ? requests.map((request) => <div key={request._id} className="p-5 text-primary"><div className="flex items-center justify-between gap-4"><span className={`ui-status ${requestStatusStyle[request.status] || "ui-status--rejected"}`}>{request.status}</span><span className="text-sm font-semibold text-primary/70">Submitted {new Date(request.createdAt).toLocaleDateString()}</span></div><p className="mt-3 text-sm font-medium text-primary/90">{request.reason}</p>{request.review_note && <p className="mt-3 rounded-md bg-primary/5 p-3 text-sm font-semibold text-primary">School note: {request.review_note}</p>}</div>) : <p className="p-5 text-primary/60">No profile update requests yet.</p>}</div></section>
  </div>;
}

export default ProfileUpdateRequest;
