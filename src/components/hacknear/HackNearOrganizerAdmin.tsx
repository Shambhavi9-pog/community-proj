import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { CampusUser } from '../../types/campus';
import type {
  HackathonDifficulty,
  HackathonDomain,
  HackathonEvent,
  HackathonMode,
  HackNearOrganizer,
  HackNearReport,
} from '../../types/hacknear';
import { CITY_PRESETS, HACKNEAR_DOMAINS } from '../../data/hacknearSeed';
import {
  detectDuplicateHackathons,
  formatINR,
  getHackathonStatus,
  sanitizeExternalUrl,
} from '../../services/hacknearUtils';

/* ---------------- ORGANIZER PORTAL ---------------- */

interface OrganizerPortalProps {
  currentUser: CampusUser;
  organizers: HackNearOrganizer[];
  hackathons: HackathonEvent[];
  onRegisterOrganizer: (org: Omit<HackNearOrganizer, 'id' | 'createdAt' | 'verified'>) => Promise<void>;
  onSaveHackathon: (event: Omit<HackathonEvent, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
}

export function OrganizerPortalView({
  currentUser,
  organizers,
  hackathons,
  onRegisterOrganizer,
  onSaveHackathon,
}: OrganizerPortalProps) {
  const myOrg = organizers.find((o) => o.userId === currentUser.id);
  const myEvents = hackathons.filter(
    (h) => h.createdByUserId === currentUser.id || (myOrg && h.organizerId === myOrg.id)
  );

  // Register organizer form
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState(currentUser.email);
  const [orgCity, setOrgCity] = useState('Davangere');
  const [orgWeb, setOrgWeb] = useState('');

  // Event form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [evName, setEvName] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evCity, setEvCity] = useState('Davangere');
  const [evState, setEvState] = useState('Karnataka');
  const [evVenue, setEvVenue] = useState('');
  const [evLat, setEvLat] = useState('14.4644');
  const [evLng, setEvLng] = useState('75.9218');
  const [evStart, setEvStart] = useState('2027-02-10');
  const [evEnd, setEvEnd] = useState('2027-02-11');
  const [evDeadline, setEvDeadline] = useState('2027-02-01');
  const [evMode, setEvMode] = useState<HackathonMode>('Offline');
  const [evFee, setEvFee] = useState('0');
  const [evFirst, setEvFirst] = useState('25000');
  const [evSecond, setEvSecond] = useState('15000');
  const [evThird, setEvThird] = useState('10000');
  const [evInternships, setEvInternships] = useState('');
  const [evGoodies, setEvGoodies] = useState('Certificates & swag');
  const [evEligibility, setEvEligibility] = useState('College students (teams of 2–4)');
  const [evRegUrl, setEvRegUrl] = useState('');
  const [evPoster, setEvPoster] = useState('');
  const [evDifficulty, setEvDifficulty] = useState<HackathonDifficulty>('Beginner');
  const [evDomains, setEvDomains] = useState<HackathonDomain[]>(['AI/ML', 'Web Development']);

  const applyCityPreset = (cityName: string) => {
    setEvCity(cityName);
    const preset = CITY_PRESETS.find((c) => c.name === cityName);
    if (preset) {
      setEvState(preset.state);
      setEvLat(String(preset.lat));
      setEvLng(String(preset.lng));
    }
  };

  const handlePosterFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFormErr('Poster image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setEvPoster(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const startEdit = (ev: HackathonEvent) => {
    setEditingId(ev.id);
    setEvName(ev.name);
    setEvDesc(ev.description);
    setEvCity(ev.city);
    setEvState(ev.state);
    setEvVenue(ev.venue);
    setEvLat(String(ev.lat));
    setEvLng(String(ev.lng));
    setEvStart(ev.startDate);
    setEvEnd(ev.endDate);
    setEvDeadline(ev.registrationDeadline);
    setEvMode(ev.mode);
    setEvFee(String(ev.registrationFee));
    setEvFirst(String(ev.prizes.firstCash));
    setEvSecond(String(ev.prizes.secondCash));
    setEvThird(String(ev.prizes.thirdCash));
    setEvInternships(ev.prizes.internships);
    setEvGoodies(ev.prizes.goodies);
    setEvEligibility(ev.eligibility);
    setEvRegUrl(ev.registrationUrl);
    setEvPoster(ev.posterUrl);
    setEvDifficulty(ev.difficulty);
    setEvDomains(ev.domains);
    setFormErr('');
    setShowForm(true);
  };

  const handleSubmitOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 3) {
      setFormErr('Enter your organization or club name.');
      return;
    }
    setFormErr('');
    await onRegisterOrganizer({
      userId: currentUser.id,
      organizationName: orgName.trim(),
      contactEmail: orgEmail.trim(),
      website: sanitizeExternalUrl(orgWeb),
      city: orgCity,
    });
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const latNum = Number(evLat);
    const lngNum = Number(evLng);
    if (evName.trim().length < 4) return setFormErr('Event name must be at least 4 characters.');
    if (evDesc.trim().length < 15) return setFormErr('Description must be at least 15 characters.');
    if (!evVenue.trim()) return setFormErr('Venue is required.');
    if (!Number.isFinite(latNum) || Math.abs(latNum) > 90 || !Number.isFinite(lngNum) || Math.abs(lngNum) > 180) {
      return setFormErr('Enter valid latitude (-90..90) and longitude (-180..180).');
    }
    if (evEnd < evStart) return setFormErr('End date cannot be earlier than start date.');
    if (evDomains.length === 0) return setFormErr('Select at least one domain.');
    if (evRegUrl && !sanitizeExternalUrl(evRegUrl)) {
      return setFormErr('Registration link must start with https:// or http://');
    }

    const firstCash = Math.max(0, Number(evFirst) || 0);
    const secondCash = Math.max(0, Number(evSecond) || 0);
    const thirdCash = Math.max(0, Number(evThird) || 0);
    const totalCash = firstCash + secondCash + thirdCash;
    const isAdmin = currentUser.role === 'admin';

    await onSaveHackathon({
      ...(editingId ? { id: editingId } : {}),
      name: evName.trim(),
      organizerId: myOrg?.id || `org_${currentUser.id}`,
      organizerName: myOrg?.organizationName || currentUser.name,
      description: evDesc.trim(),
      posterUrl: evPoster,
      city: evCity.trim(),
      state: evState.trim(),
      venue: evVenue.trim(),
      lat: latNum,
      lng: lngNum,
      startDate: evStart,
      endDate: evEnd,
      registrationDeadline: evDeadline,
      mode: evMode,
      prizes: {
        totalCash,
        firstCash,
        secondCash,
        thirdCash,
        specialAwards: [],
        internships: evInternships.trim() || 'None',
        goodies: evGoodies.trim(),
        certificates: true,
      },
      registrationFee: Math.max(0, Number(evFee) || 0),
      domains: evDomains,
      difficulty: evDifficulty,
      eligibility: evEligibility.trim(),
      registrationUrl: sanitizeExternalUrl(evRegUrl),
      sourceType: isAdmin ? 'admin' : 'organizer',
      sourceUrl: sanitizeExternalUrl(evRegUrl),
      lastVerifiedAt: new Date().toISOString().slice(0, 10),
      verified: isAdmin,
      approvalStatus: isAdmin ? 'Approved' : 'Pending',
      featured: false,
      isDemo: false,
      createdByUserId: currentUser.id,
    });

    setShowForm(false);
    setEditingId(null);
    setEvName('');
    setEvDesc('');
    setEvVenue('');
    setEvRegUrl('');
    setEvPoster('');
  };

  if (!myOrg && currentUser.role !== 'admin') {
    return (
      <form onSubmit={handleSubmitOrg} className="surface-card rounded-xl p-6 max-w-xl space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-blue-600" />
          <h2 className="font-display font-bold text-lg">Register as an Event Organizer</h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Submit hackathons for your club, college department, or tech community. Submissions require admin verification before appearing publicly.
        </p>
        {formErr && <div className="text-xs text-rose-600 font-semibold">{formErr}</div>}
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Organization / Club Name *</label>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="input-field text-xs" placeholder="e.g. UBDTCE Coding Club" />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Contact Email *</label>
              <input type="email" value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Base City</label>
              <input value={orgCity} onChange={(e) => setOrgCity(e.target.value)} className="input-field text-xs" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Website (optional, https://)</label>
            <input value={orgWeb} onChange={(e) => setOrgWeb(e.target.value)} className="input-field text-xs" placeholder="https://..." />
          </div>
        </div>
        <button type="submit" className="btn-primary text-xs">
          Create Organizer Profile
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Building2 className="h-5 w-5 text-blue-600" /> Organizer Portal
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {myOrg
              ? `${myOrg.organizationName} · ${myOrg.verified ? 'Verified Organizer' : 'Verification Pending'}`
              : 'Administrator publishing mode (auto-verified)'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setFormErr('');
            setShowForm((v) => !v);
          }}
          className="btn-primary text-xs py-1.5"
        >
          <Plus className="h-3.5 w-3.5" /> {showForm ? 'Close Form' : 'Submit Hackathon'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmitEvent} className="surface-card rounded-xl p-5 space-y-4 text-xs">
          <h3 className="font-display font-bold text-sm">
            {editingId ? 'Edit Hackathon Listing' : 'Submit New Hackathon (Admin Approval Required)'}
          </h3>
          {formErr && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
              {formErr}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Event Name *</label>
              <input value={evName} onChange={(e) => setEvName(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">City Preset (fills coordinates)</label>
              <select
                value={CITY_PRESETS.some((c) => c.name === evCity) ? evCity : ''}
                onChange={(e) => e.target.value && applyCityPreset(e.target.value)}
                className="input-field text-xs"
              >
                <option value="">Choose city preset...</option>
                {CITY_PRESETS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Description *</label>
            <textarea rows={3} value={evDesc} onChange={(e) => setEvDesc(e.target.value)} className="input-field text-xs" />
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Venue *</label>
              <input value={evVenue} onChange={(e) => setEvVenue(e.target.value)} className="input-field text-xs" placeholder="Auditorium / Block name" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Latitude *</label>
              <input value={evLat} onChange={(e) => setEvLat(e.target.value)} className="input-field text-xs font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Longitude *</label>
              <input value={evLng} onChange={(e) => setEvLng(e.target.value)} className="input-field text-xs font-mono" />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">Start Date *</label>
              <input type="date" value={evStart} onChange={(e) => setEvStart(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">End Date *</label>
              <input type="date" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Reg Deadline *</label>
              <input type="date" value={evDeadline} onChange={(e) => setEvDeadline(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Mode</label>
              <select value={evMode} onChange={(e) => setEvMode(e.target.value as HackathonMode)} className="input-field text-xs">
                <option>Offline</option>
                <option>Online</option>
                <option>Hybrid</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-5 gap-3">
            <div>
              <label className="block font-semibold mb-1">1st Prize (₹)</label>
              <input type="number" min="0" value={evFirst} onChange={(e) => setEvFirst(e.target.value)} className="input-field text-xs font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">2nd Prize (₹)</label>
              <input type="number" min="0" value={evSecond} onChange={(e) => setEvSecond(e.target.value)} className="input-field text-xs font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">3rd Prize (₹)</label>
              <input type="number" min="0" value={evThird} onChange={(e) => setEvThird(e.target.value)} className="input-field text-xs font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Reg Fee (₹, 0=Free)</label>
              <input type="number" min="0" value={evFee} onChange={(e) => setEvFee(e.target.value)} className="input-field text-xs font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Level</label>
              <select value={evDifficulty} onChange={(e) => setEvDifficulty(e.target.value as HackathonDifficulty)} className="input-field text-xs">
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <div className="font-semibold mb-1.5">Technology Domains *</div>
            <div className="flex flex-wrap gap-1.5">
              {HACKNEAR_DOMAINS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setEvDomains((prev) =>
                      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                    )
                  }
                  className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                    evDomains.includes(d)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Registration Link (https://)</label>
              <input value={evRegUrl} onChange={(e) => setEvRegUrl(e.target.value)} className="input-field text-xs" placeholder="https://..." />
            </div>
            <div>
              <label className="block font-semibold mb-1">Upload Poster (optional, max 2MB)</label>
              <input type="file" accept="image/*" onChange={handlePosterFile} className="input-field text-xs py-1.5" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Eligibility</label>
              <input value={evEligibility} onChange={(e) => setEvEligibility(e.target.value)} className="input-field text-xs" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Non-cash Internships / Perks</label>
              <input value={evInternships} onChange={(e) => setEvInternships(e.target.value)} className="input-field text-xs" placeholder="Optional" />
            </div>
          </div>

          <button type="submit" className="btn-primary text-xs">
            {editingId ? 'Save Changes' : 'Submit for Approval'}
          </button>
        </form>
      )}

      {/* Submissions Table */}
      <div className="surface-card rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display font-bold text-sm">
          My Submissions ({myEvents.length})
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {myEvents.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              You have not submitted any hackathons yet.
            </p>
          ) : (
            myEvents.map((ev) => (
              <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">{ev.name}</div>
                  <div className="text-slate-500 mt-0.5">
                    {ev.city} · {ev.startDate} · Pool: {formatINR(ev.prizes.totalCash)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded font-semibold text-[11px] ${
                      ev.approvalStatus === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : ev.approvalStatus === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {ev.approvalStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="btn-secondary text-[11px] py-1 px-2.5"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- ADMIN CONSOLE ---------------- */

interface AdminConsoleProps {
  totalUsers: number;
  hackathons: HackathonEvent[];
  organizers: HackNearOrganizer[];
  reports: HackNearReport[];
  categories: string[];
  onApproveEvent: (ev: HackathonEvent, status: 'Approved' | 'Rejected') => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onVerifyOrganizer: (org: HackNearOrganizer, verified: boolean) => Promise<void>;
  onResolveReport: (rep: HackNearReport, status: 'Resolved' | 'Dismissed') => Promise<void>;
  onSaveCategories: (cats: string[]) => Promise<void>;
}

export function AdminConsoleView({
  totalUsers,
  hackathons,
  organizers,
  reports,
  categories,
  onApproveEvent,
  onDeleteEvent,
  onVerifyOrganizer,
  onResolveReport,
  onSaveCategories,
}: AdminConsoleProps) {
  const [newCat, setNewCat] = useState('');
  const pendingEvents = hackathons.filter((h) => h.approvalStatus === 'Pending');
  const expiredEvents = hackathons.filter((h) => getHackathonStatus(h) === 'Completed');
  const openReports = reports.filter((r) => r.status === 'Open');
  const duplicatePairs = detectDuplicateHackathons(hackathons);

  const handleAddCat = async () => {
    const clean = newCat.trim();
    if (!clean || categories.includes(clean)) return;
    await onSaveCategories([...categories, clean]);
    setNewCat('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Campus Users', value: totalUsers },
          { label: 'Total Hackathons', value: hackathons.length },
          { label: 'Pending Approvals', value: pendingEvents.length },
          { label: 'Open Reports', value: openReports.length },
        ].map((k) => (
          <div key={k.label} className="surface-card rounded-xl p-4">
            <div className="font-display text-2xl font-bold tabular-nums">{k.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{k.label}</div>
          </div>
        ))}
      </div>

      {/* Pending Event Approvals */}
      <div className="surface-card rounded-xl p-5 space-y-3">
        <h3 className="font-display font-bold text-sm flex items-center gap-2">
          <Shield className="h-4 w-4 text-blue-600" /> Event Approvals ({pendingEvents.length})
        </h3>
        {pendingEvents.length === 0 ? (
          <p className="text-xs text-slate-500">All organizer submissions are reviewed.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {pendingEvents.map((ev) => (
              <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">{ev.name}</div>
                  <div className="text-slate-500">
                    {ev.organizerName} · {ev.city} · {ev.startDate} · {formatINR(ev.prizes.totalCash)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onApproveEvent(ev, 'Approved')}
                    className="btn-primary text-[11px] py-1 px-3"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveEvent(ev, 'Rejected')}
                    className="btn-danger text-[11px] py-1 px-3"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Organizers Verification */}
      <div className="surface-card rounded-xl p-5 space-y-3">
        <h3 className="font-display font-bold text-sm flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" /> Organizer Verification
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {organizers.map((org) => (
            <div key={org.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold">{org.organizationName}</span>
                <span className="text-slate-500"> · {org.city} · {org.contactEmail}</span>
              </div>
              <button
                type="button"
                onClick={() => onVerifyOrganizer(org, !org.verified)}
                className={org.verified ? 'btn-secondary text-[11px] py-1 px-3' : 'btn-primary text-[11px] py-1 px-3'}
              >
                {org.verified ? 'Revoke Verify' : 'Verify Organizer'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Reports & Duplicates & Expired */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="surface-card rounded-xl p-5 space-y-3">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Reported Events ({reports.length})
          </h3>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">No reports submitted.</p>
          ) : (
            <div className="space-y-2.5">
              {reports.map((rep) => (
                <div key={rep.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <strong>{rep.hackathonName}</strong>
                    <span className="font-mono text-[10px] uppercase">{rep.status}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {rep.reason}: {rep.details}
                  </div>
                  {rep.status === 'Open' && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => onResolveReport(rep, 'Resolved')} className="btn-primary text-[11px] py-1 px-2.5">
                        Mark Resolved
                      </button>
                      <button type="button" onClick={() => onResolveReport(rep, 'Dismissed')} className="btn-secondary text-[11px] py-1 px-2.5">
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="surface-card rounded-xl p-5 space-y-2">
            <h3 className="font-display font-bold text-sm">Duplicate Check & Expired Monitor</h3>
            <p className="text-xs text-slate-500">
              Detected duplicate pairs: <strong>{duplicatePairs.length}</strong> · Expired/Completed events: <strong>{expiredEvents.length}</strong>
            </p>
            {duplicatePairs.map(([a, b]) => (
              <div key={`${a.id}_${b.id}`} className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 text-xs flex items-center justify-between gap-2">
                <span className="truncate">{a.name} ≈ {b.name}</span>
                <button type="button" onClick={() => onDeleteEvent(b.id)} className="text-rose-600 font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0">
                  <Trash2 className="h-3 w-3" /> Remove duplicate
                </button>
              </div>
            ))}
            {expiredEvents.map((ev) => (
              <div key={ev.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/50 text-xs flex items-center justify-between gap-2">
                <span className="truncate">{ev.name} ({ev.endDate})</span>
                <button type="button" onClick={() => onDeleteEvent(ev.id)} className="text-rose-600 font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0">
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            ))}
          </div>

          <div className="surface-card rounded-xl p-5 space-y-3">
            <h3 className="font-display font-bold text-sm">Manage Categories</h3>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs">
                  {cat}
                  <button
                    type="button"
                    onClick={() => onSaveCategories(categories.filter((c) => c !== cat))}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    aria-label={`Remove ${cat}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder="Add new category..."
                className="input-field text-xs py-1.5 flex-1"
              />
              <button type="button" onClick={handleAddCat} className="btn-secondary text-xs py-1.5">
                Add
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
