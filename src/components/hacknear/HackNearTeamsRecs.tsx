import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type { CampusUser } from '../../types/campus';
import type {
  HackathonDifficulty,
  HackathonDomain,
  HackathonEvent,
  HackathonMode,
  HackNearTeam,
  HackNearTeamRequest,
  RecommendationPreferences,
  UserLocation,
} from '../../types/hacknear';
import { HACKNEAR_DOMAINS, HACKNEAR_SKILLS } from '../../data/hacknearSeed';
import { computeRecommendations, formatINR, getHackathonStatus } from '../../services/hacknearUtils';
import { requestAiRecommendationNotes } from '../../services/hacknearService';

/* ---------------- TEAM FINDER ---------------- */

interface TeamFinderViewProps {
  currentUser: CampusUser;
  hackathons: HackathonEvent[];
  teams: HackNearTeam[];
  requests: HackNearTeamRequest[];
  onCreateTeam: (team: Omit<HackNearTeam, 'id' | 'createdAt'>) => Promise<void>;
  onSendJoinRequest: (team: HackNearTeam, skills: string[], message: string) => Promise<void>;
  onRespondRequest: (req: HackNearTeamRequest, decision: 'Accepted' | 'Rejected') => Promise<void>;
}

export function TeamFinderView({
  currentUser,
  hackathons,
  teams,
  requests,
  onCreateTeam,
  onSendJoinRequest,
  onRespondRequest,
}: TeamFinderViewProps) {
  const [skillFilter, setSkillFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [joinTarget, setJoinTarget] = useState<HackNearTeam | null>(null);
  const [joinSkills, setJoinSkills] = useState<string[]>(['JavaScript', 'React']);
  const [joinMsg, setJoinMsg] = useState('');

  // Create team state
  const upcoming = hackathons.filter(
    (h) => h.approvalStatus === 'Approved' && getHackathonStatus(h) !== 'Completed'
  );
  const [teamName, setTeamName] = useState('');
  const [hackathonId, setHackathonId] = useState(upcoming[0]?.id || '');
  const [description, setDescription] = useState('');
  const [maxSize, setMaxSize] = useState(4);
  const [mySkills, setMySkills] = useState<string[]>(['React', 'Python']);
  const [requiredSkills, setRequiredSkills] = useState<string[]>(['IoT', 'Java']);
  const [error, setError] = useState('');

  const toggleSkill = (list: string[], skill: string, setter: (v: string[]) => void) => {
    setter(list.includes(skill) ? list.filter((s) => s !== skill) : [...list, skill]);
  };

  const filteredTeams = useMemo(() => {
    if (!skillFilter) return teams;
    const lower = skillFilter.toLowerCase();
    return teams.filter(
      (t) =>
        t.requiredSkills.some((s) => s.toLowerCase().includes(lower)) ||
        t.members.some((m) => m.skills.some((s) => s.toLowerCase().includes(lower))) ||
        t.name.toLowerCase().includes(lower) ||
        t.hackathonName.toLowerCase().includes(lower)
    );
  }, [teams, skillFilter]);

  const myLeaderTeamIds = new Set(teams.filter((t) => t.leaderId === currentUser.id).map((t) => t.id));
  const incomingRequests = requests.filter((r) => myLeaderTeamIds.has(r.teamId));
  const sentRequests = requests.filter((r) => r.applicantId === currentUser.id);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (teamName.trim().length < 3) {
      setError('Team name must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 12) {
      setError('Please describe what your team is building (min 12 chars).');
      return;
    }
    const ev = hackathons.find((h) => h.id === hackathonId) || upcoming[0];
    await onCreateTeam({
      hackathonId: ev?.id || 'open',
      hackathonName: ev?.name || 'Open Team',
      name: teamName.trim(),
      description: description.trim(),
      leaderId: currentUser.id,
      leaderName: currentUser.name,
      maxSize,
      members: [
        {
          userId: currentUser.id,
          name: currentUser.name,
          role: 'Team Lead',
          skills: mySkills,
          department: currentUser.department,
        },
      ],
      requiredSkills,
    });
    setTeamName('');
    setDescription('');
    setShowCreate(false);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTarget) return;
    if (joinMsg.trim().length < 6) {
      setError('Add a short intro message (at least 6 characters).');
      return;
    }
    setError('');
    await onSendJoinRequest(joinTarget, joinSkills, joinMsg.trim());
    setJoinMsg('');
    setJoinTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" /> Team Finder
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Form balanced teams with complementary skills across Java, Python, C, React, AI/ML, IoT, and more.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            placeholder="Filter skill, team or event..."
            className="input-field py-1.5 text-xs w-52"
          />
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowCreate((v) => !v);
            }}
            className="btn-primary text-xs py-1.5"
          >
            <Plus className="h-3.5 w-3.5" /> {showCreate ? 'Close Form' : 'Create Team'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="surface-card rounded-xl p-5 space-y-4">
          <h3 className="font-display font-bold text-sm">Create a New Team</h3>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Team Name *</label>
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. NeuralCrafters"
                className="input-field text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Target Hackathon</label>
              <select
                value={hackathonId}
                onChange={(e) => setHackathonId(e.target.value)}
                className="input-field text-xs"
              >
                {upcoming.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Max Team Size</label>
              <select
                value={maxSize}
                onChange={(e) => setMaxSize(Number(e.target.value))}
                className="input-field text-xs"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} Members
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="text-xs">
            <label className="block font-semibold mb-1">Short Team Description *</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain your problem statement idea and what kind of teammates you need..."
              className="input-field text-xs"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold mb-1.5">Your Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {HACKNEAR_SKILLS.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(mySkills, skill, setMySkills)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      mySkills.includes(skill)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-300 dark:border-slate-700 hover:border-blue-500'
                    }`}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold mb-1.5">Required Teammate Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {HACKNEAR_SKILLS.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(requiredSkills, skill, setRequiredSkills)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      requiredSkills.includes(skill)
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'border-slate-300 dark:border-slate-700 hover:border-blue-500'
                    }`}
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button type="submit" className="btn-primary text-xs">
            Publish Team Listing
          </button>
        </form>
      )}

      {/* Join Request Modal Inline */}
      {joinTarget && (
        <form
          onSubmit={handleJoinSubmit}
          className="surface-card rounded-xl p-5 border-blue-500 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">
              Request to join <span className="text-blue-600">{joinTarget.name}</span>
            </h3>
            <button
              type="button"
              onClick={() => setJoinTarget(null)}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="text-xs">
            <div className="font-semibold mb-1.5">Your Matching Skills</div>
            <div className="flex flex-wrap gap-1.5">
              {HACKNEAR_SKILLS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSkill(joinSkills, s, setJoinSkills)}
                  className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                    joinSkills.includes(s)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <input
            value={joinMsg}
            onChange={(e) => setJoinMsg(e.target.value)}
            placeholder="Brief intro: what role you'd like to take on..."
            className="input-field text-xs"
          />
          <button type="submit" className="btn-primary text-xs py-1.5">
            <Send className="h-3.5 w-3.5" /> Send Join Request
          </button>
        </form>
      )}

      {/* Teams Grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {filteredTeams.map((team) => {
          const isMember = team.members.some((m) => m.userId === currentUser.id);
          const isFull = team.members.length >= team.maxSize;
          const pendingReq = requests.some(
            (r) =>
              r.teamId === team.id &&
              r.applicantId === currentUser.id &&
              r.status === 'Pending'
          );

          return (
            <div key={team.id} className="surface-card rounded-xl p-5 space-y-3 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                    {team.hackathonName}
                  </div>
                  <h3 className="font-display font-bold text-base mt-0.5">{team.name}</h3>
                </div>
                <span className="font-mono text-xs font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 tabular-nums shrink-0">
                  {team.members.length}/{team.maxSize}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {team.description}
              </p>

              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Looking for:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {team.requiredSkills.map((sk) => (
                    <span
                      key={sk}
                      className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 flex-1">
                <div className="text-[11px] font-semibold text-slate-500">Current Members</div>
                {team.members.map((m) => (
                  <div key={m.userId} className="text-xs flex items-start justify-between gap-2">
                    <div>
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-slate-500"> · {m.role}</span>
                      {m.department && (
                        <span className="text-[10px] text-slate-400"> ({m.department})</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 text-right">
                      {m.skills.slice(0, 3).join(', ')}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                {isMember ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> You are on this team
                  </span>
                ) : pendingReq ? (
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Join request pending review
                  </span>
                ) : isFull ? (
                  <span className="text-xs text-slate-500">Team is full</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setJoinTarget(team)}
                    className="btn-secondary text-xs py-1.5 w-full"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Request to Join
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Requests Panels */}
      {(incomingRequests.length > 0 || sentRequests.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {incomingRequests.length > 0 && (
            <div className="surface-card rounded-xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm">Incoming Join Requests</h3>
              <div className="space-y-2.5">
                {incomingRequests.map((req) => (
                  <div key={req.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <strong>
                        {req.applicantName} ({req.applicantDepartment})
                      </strong>
                      <span className="font-mono text-[10px] uppercase text-slate-500">
                        {req.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{req.message}</p>
                    <div className="text-[11px] text-blue-600 dark:text-blue-400">
                      Skills: {req.applicantSkills.join(', ')}
                    </div>
                    {req.status === 'Pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onRespondRequest(req, 'Accepted')}
                          className="btn-primary text-[11px] py-1 px-3"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondRequest(req, 'Rejected')}
                          className="btn-secondary text-[11px] py-1 px-3"
                        >
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sentRequests.length > 0 && (
            <div className="surface-card rounded-xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm">Your Sent Requests</h3>
              <div className="space-y-2">
                {sentRequests.map((req) => (
                  <div key={req.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{req.teamName}</div>
                      <div className="text-[11px] text-slate-500">{req.hackathonName}</div>
                    </div>
                    <span
                      className={`font-semibold text-[11px] ${
                        req.status === 'Accepted'
                          ? 'text-emerald-600'
                          : req.status === 'Rejected'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- RECOMMENDATIONS ---------------- */

interface RecommendationsViewProps {
  hackathons: HackathonEvent[];
  userLocation: UserLocation | null;
  onSelectEvent: (event: HackathonEvent) => void;
}

export function RecommendationsView({
  hackathons,
  userLocation,
  onSelectEvent,
}: RecommendationsViewProps) {
  const [prefs, setPrefs] = useState<RecommendationPreferences>({
    interests: ['AI/ML', 'Web Development'],
    skills: ['React', 'Python', 'JavaScript'],
    experienceLevel: 'Intermediate',
    preferredMode: 'Any',
    preferredCity: userLocation?.label?.split(',')[0] || 'Davangere',
    availableFrom: '',
    availableTo: '',
    preferFreeOnly: false,
  });
  const [aiNotes, setAiNotes] = useState<Record<string, string>>({});
  const [aiSource, setAiSource] = useState<'rule-based' | 'gemini-api'>('rule-based');
  const [aiLoading, setAiLoading] = useState(false);

  const results = useMemo(
    () => computeRecommendations(hackathons, prefs, userLocation),
    [hackathons, prefs, userLocation]
  );

  const toggleDomain = (d: HackathonDomain) => {
    setPrefs((prev) => ({
      ...prev,
      interests: prev.interests.includes(d)
        ? prev.interests.filter((x) => x !== d)
        : [...prev.interests, d],
    }));
  };

  const toggleSkill = (s: string) => {
    setPrefs((prev) => ({
      ...prev,
      skills: prev.skills.includes(s) ? prev.skills.filter((x) => x !== s) : [...prev.skills, s],
    }));
  };

  const handleRefineWithAi = async () => {
    setAiLoading(true);
    try {
      const top = results.slice(0, 5).map((r) => ({
        id: r.hackathon.id,
        name: r.hackathon.name,
        city: r.hackathon.city,
        domains: r.hackathon.domains,
        score: r.score,
      }));
      const res = await requestAiRecommendationNotes({
        preferences: prefs as unknown as Record<string, unknown>,
        candidates: top,
      });
      setAiSource(res.source);
      setAiNotes(res.notes);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Compass className="h-5 w-5 text-blue-600 dark:text-blue-400" /> Personalized Hackathon Matchmaker
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Uses a transparent weighted <strong>rule-based scoring engine</strong> (domains, skills, experience, mode, distance, and dates).
              {aiSource === 'gemini-api' && ' Enhanced with AI explanations.'}
            </p>
          </div>
          <button
            type="button"
            disabled={aiLoading || results.length === 0}
            onClick={handleRefineWithAi}
            className="btn-secondary text-xs py-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-600" />
            {aiLoading ? 'Generating Notes...' : 'Enhance Match Notes (AI)'}
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="font-semibold mb-1.5">Technical Interests</div>
            <div className="flex flex-wrap gap-1.5">
              {HACKNEAR_DOMAINS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDomain(d)}
                  className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                    prefs.interests.includes(d)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-300 dark:border-slate-700 hover:border-blue-500'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-semibold mb-1.5">Programming Skills</div>
            <div className="flex flex-wrap gap-1.5">
              {HACKNEAR_SKILLS.slice(0, 12).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSkill(s)}
                  className={`px-2 py-1 rounded-md border font-medium cursor-pointer ${
                    prefs.skills.includes(s)
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : 'border-slate-300 dark:border-slate-700 hover:border-blue-500'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Experience Level</label>
            <select
              value={prefs.experienceLevel}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, experienceLevel: e.target.value as HackathonDifficulty }))
              }
              className="input-field text-xs"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Preferred Mode</label>
            <select
              value={prefs.preferredMode}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, preferredMode: e.target.value as 'Any' | HackathonMode }))
              }
              className="input-field text-xs"
            >
              <option>Any</option>
              <option>Offline</option>
              <option>Online</option>
              <option>Hybrid</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Preferred City</label>
            <input
              value={prefs.preferredCity}
              onChange={(e) => setPrefs((p) => ({ ...p, preferredCity: e.target.value }))}
              className="input-field text-xs"
              placeholder="e.g. Davangere"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Available From</label>
            <input
              type="date"
              value={prefs.availableFrom}
              onChange={(e) => setPrefs((p) => ({ ...p, availableFrom: e.target.value }))}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Available Until</label>
            <input
              type="date"
              value={prefs.availableTo}
              onChange={(e) => setPrefs((p) => ({ ...p, availableTo: e.target.value }))}
              className="input-field text-xs"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={prefs.preferFreeOnly}
            onChange={(e) => setPrefs((p) => ({ ...p, preferFreeOnly: e.target.checked }))}
            className="rounded border-slate-300"
          />
          Prioritize free-to-register hackathons
        </label>
      </div>

      {/* Results */}
      <div className="space-y-3">
        {results.map((res, idx) => (
          <div
            key={res.hackathon.id}
            className="surface-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-blue-500 transition-colors"
          >
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                  #{idx + 1} Match
                </span>
                {res.hackathon.isDemo && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold">
                    DEMO
                  </span>
                )}
                <span className="text-slate-500">
                  {res.hackathon.city} · {res.hackathon.mode} · {res.hackathon.startDate}
                  {res.distanceKm !== null ? ` · ${res.distanceKm} km` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectEvent(res.hackathon)}
                className="font-display font-bold text-base text-left hover:text-blue-600 cursor-pointer"
              >
                {res.hackathon.name}
              </button>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <strong>Why it matches:</strong>{' '}
                {aiNotes[res.hackathon.id] || res.reasons.join(' · ')}
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
              <div className="text-right">
                <div className="font-mono font-bold text-2xl text-blue-600 dark:text-blue-400 tabular-nums">
                  {res.score}%
                </div>
                <div className="text-[10px] text-slate-500">
                  Prize: {formatINR(res.hackathon.prizes.totalCash)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectEvent(res.hackathon)}
                className="btn-primary text-xs py-1.5 px-3"
              >
                View Event
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
