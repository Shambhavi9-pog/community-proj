import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  Building2,
  Calendar,
  CheckCheck,
  Compass,
  Crosshair,
  Home,
  LayoutGrid,
  Loader2,
  Map as MapIcon,
  MapPin,
  Radar,
  Search,
  Shield,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CITY_PRESETS, HACKNEAR_DOMAINS, INITIAL_HACKNEAR_SEED } from '../../data/hacknearSeed';
import {
  deleteHackNearRecord,
  loadHackNearState,
  replaceHackNearCategories,
  saveHackNearRecord,
} from '../../services/hacknearService';
import {
  daysUntil,
  formatINR,
  getHackathonStatus,
  haversineKm,
  isRegistrationOpen,
} from '../../services/hacknearUtils';
import type {
  HackathonDifficulty,
  HackathonDomain,
  HackathonEvent,
  HackathonMode,
  HackathonStatus,
  HackNearDatabase,
  HackNearOrganizer,
  HackNearReport,
  HackNearTeam,
  HackNearTeamRequest,
  UserLocation,
} from '../../types/hacknear';
import EventDetailModal from '../hacknear/EventDetailModal';
import HackNearMap from '../hacknear/HackNearMap';
import { AdminConsoleView, OrganizerPortalView } from '../hacknear/HackNearOrganizerAdmin';
import { RecommendationsView, TeamFinderView } from '../hacknear/HackNearTeamsRecs';
import PrizeCompareView from '../hacknear/PrizeCompareView';

type HackNearTab =
  | 'home'
  | 'explore'
  | 'map'
  | 'prizes'
  | 'matches'
  | 'teams'
  | 'hub'
  | 'organizer'
  | 'admin';

const LOCATION_KEY = 'hacknear_user_location_v1';
const RADIUS_OPTIONS = [50, 100, 200, 500];

const INFO_PAGES: Record<'about' | 'contact' | 'privacy' | 'terms', { title: string; body: string }> = {
  about: {
    title: 'About HackNear',
    body: 'HackNear is integrated into Campus Crew to help students discover nearby hackathons, verify prize pools, compare cash vs non-cash rewards, and form balanced project teams.',
  },
  contact: {
    title: 'Contact HackNear Team',
    body: 'For event verification requests, corrections, or campus club partnerships, contact your Campus Crew administrator or submit a report directly from any event listing.',
  },
  privacy: {
    title: 'Privacy Policy',
    body: 'Your browser geolocation is requested only when you click "Detect My Location". Precise coordinates are stored locally in your browser session to calculate Haversine distances and are never exposed publicly to other users.',
  },
  terms: {
    title: 'Terms & Listing Policy',
    body: 'Sample events preloaded for discovery testing are clearly labeled DEMO. Organizer-submitted listings require administrator approval before appearing as verified public events. Spam and abusive reports are filtered and moderated.',
  },
};

export default function HackNearModule() {
  const { user, db: campusDb, addToast } = useApp();
  const currentUser = user!;

  const [hnDb, setHnDb] = useState<HackNearDatabase>(INITIAL_HACKNEAR_SEED);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<HackNearTab>('home');

  // Location & radius state (default 100 km)
  const [userLocation, setUserLocation] = useState<UserLocation | null>(() => {
    try {
      const saved = localStorage.getItem(LOCATION_KEY);
      return saved ? (JSON.parse(saved) as UserLocation) : null;
    } catch {
      return null;
    }
  });
  const [radiusKm, setRadiusKm] = useState<number>(100);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState('');

  // Explore filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'All' | HackathonMode>('All');
  const [filterFee, setFilterFee] = useState<'All' | 'Free' | 'Paid'>('All');
  const [filterDomain, setFilterDomain] = useState<'All' | HackathonDomain>('All');
  const [filterStatus, setFilterStatus] = useState<'All' | HackathonStatus>('All');
  const [filterDifficulty, setFilterDifficulty] = useState<'All' | HackathonDifficulty>('All');
  const [minPrize, setMinPrize] = useState<number>(0);
  const [respectRadius, setRespectRadius] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<'nearest' | 'prize' | 'deadline' | 'recent'>('nearest');
  const [exploreViewMode, setExploreViewMode] = useState<'list' | 'map'>('list');

  // Selection modals
  const [selectedEvent, setSelectedEvent] = useState<HackathonEvent | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(['hk_demo_dvg_ai', 'hk_demo_blr_grand']);
  const [infoModal, setInfoModal] = useState<'about' | 'contact' | 'privacy' | 'terms' | null>(null);

  useEffect(() => {
    let active = true;
    loadHackNearState().then((data) => {
      if (!active) return;
      setHnDb(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistLocation = (loc: UserLocation | null) => {
    setUserLocation(loc);
    if (loc) {
      localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
    } else {
      localStorage.removeItem(LOCATION_KEY);
    }
  };

  const handleDetectLocation = () => {
    setLocError('');
    if (!navigator.geolocation) {
      setLocError('Geolocation is not supported in this browser. Select a city manually.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = 'Detected Location';
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { headers: { Accept: 'application/json' } }
          );
          if (resp.ok) {
            const json = await resp.json();
            const addr = json.address || {};
            const city = addr.city || addr.town || addr.village || addr.state_district || addr.county;
            const state = addr.state;
            if (city) {
              label = state ? `${city}, ${state}` : city;
            }
          }
        } catch {
          // Reverse geocoding optional; keep generic label without exposing raw GPS
        }
        persistLocation({
          lat,
          lng,
          label,
          source: 'gps',
          updatedAt: new Date().toISOString(),
        });
        setLocLoading(false);
        addToast(`Location set: ${label} (distances calculated via Haversine formula)`);
      },
      (err) => {
        setLocLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocError('Location permission denied. Choose a city manually to filter by distance.');
        } else {
          setLocError('Unable to detect GPS location right now. Choose a city manually.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const handleManualCity = (cityName: string) => {
    setLocError('');
    if (!cityName) {
      persistLocation(null);
      return;
    }
    const preset = CITY_PRESETS.find((c) => c.name === cityName);
    if (!preset) return;
    persistLocation({
      lat: preset.lat,
      lng: preset.lng,
      label: `${preset.name}, ${preset.state}`,
      source: 'manual',
      updatedAt: new Date().toISOString(),
    });
    addToast(`Search center set to ${preset.name}`);
  };

  // Derived approved events with optional Haversine distance
  const approvedEvents = useMemo(() => {
    return hnDb.hackathons
      .filter((h) => h.approvalStatus === 'Approved')
      .map((h) => ({
        ...h,
        distanceKm: userLocation ? haversineKm(userLocation.lat, userLocation.lng, h.lat, h.lng) : null,
      }));
  }, [hnDb.hackathons, userLocation]);

  const nearbyEvents = useMemo(() => {
    if (!userLocation) return [];
    return approvedEvents
      .filter((h) => h.distanceKm !== null && h.distanceKm <= radiusKm && getHackathonStatus(h) !== 'Completed')
      .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  }, [approvedEvents, userLocation, radiusKm]);

  const upcomingEvents = useMemo(() => {
    return approvedEvents
      .filter((h) => getHackathonStatus(h) !== 'Completed')
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [approvedEvents]);

  const highestPrizeEvents = useMemo(() => {
    return [...approvedEvents]
      .filter((h) => getHackathonStatus(h) !== 'Completed')
      .sort((a, b) => b.prizes.totalCash - a.prizes.totalCash)
      .slice(0, 4);
  }, [approvedEvents]);

  const featuredEvents = useMemo(() => {
    return approvedEvents.filter((h) => h.featured && getHackathonStatus(h) !== 'Completed');
  }, [approvedEvents]);

  const filteredExploreEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = approvedEvents.filter((h) => {
      if (q) {
        const hay = `${h.name} ${h.city} ${h.state} ${h.venue} ${h.organizerName} ${h.domains.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (userLocation && respectRadius && h.distanceKm !== null && h.distanceKm > radiusKm) {
        return false;
      }
      if (filterMode !== 'All' && h.mode !== filterMode) return false;
      if (filterFee === 'Free' && h.registrationFee > 0) return false;
      if (filterFee === 'Paid' && h.registrationFee === 0) return false;
      if (filterDomain !== 'All' && !h.domains.includes(filterDomain)) return false;
      if (filterStatus !== 'All' && getHackathonStatus(h) !== filterStatus) return false;
      if (filterDifficulty !== 'All' && h.difficulty !== filterDifficulty) return false;
      if (minPrize > 0 && h.prizes.totalCash < minPrize) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'nearest' && userLocation) {
        return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
      }
      if (sortBy === 'prize') {
        return b.prizes.totalCash - a.prizes.totalCash;
      }
      if (sortBy === 'deadline') {
        return a.registrationDeadline.localeCompare(b.registrationDeadline);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    approvedEvents,
    searchQuery,
    userLocation,
    respectRadius,
    radiusKm,
    filterMode,
    filterFee,
    filterDomain,
    filterStatus,
    filterDifficulty,
    minPrize,
    sortBy,
  ]);

  const mapEvents = useMemo(() => {
    if (!userLocation) return approvedEvents.filter((h) => getHackathonStatus(h) !== 'Completed');
    return approvedEvents.filter((h) => h.distanceKm !== null && h.distanceKm <= radiusKm);
  }, [approvedEvents, userLocation, radiusKm]);

  // User-specific sets
  const myBookmarkIds = useMemo(
    () => new Set(hnDb.bookmarks.filter((b) => b.userId === currentUser.id).map((b) => b.hackathonId)),
    [hnDb.bookmarks, currentUser.id]
  );
  const myRegistrationIds = useMemo(
    () => new Set(hnDb.registrations.filter((r) => r.userId === currentUser.id).map((r) => r.hackathonId)),
    [hnDb.registrations, currentUser.id]
  );
  const myNotifications = useMemo(
    () => hnDb.notifications.filter((n) => n.userId === 'all' || n.userId === currentUser.id),
    [hnDb.notifications, currentUser.id]
  );
  const unreadNotifs = myNotifications.filter((n) => !(n.readBy || []).includes(currentUser.id)).length;

  // Actions
  const updateLocalList = <K extends keyof HackNearDatabase>(
    col: K,
    saved: any
  ) => {
    setHnDb((prev) => {
      const list = (prev[col] as unknown as Array<{ id: string }>) || [];
      const exists = list.some((x) => x.id === saved.id);
      return {
        ...prev,
        [col]: exists ? list.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...list],
      };
    });
  };

  const handleToggleBookmark = async (hackathonId: string) => {
    const existing = hnDb.bookmarks.find(
      (b) => b.userId === currentUser.id && b.hackathonId === hackathonId
    );
    if (existing) {
      await deleteHackNearRecord('bookmarks', existing.id);
      setHnDb((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((b) => b.id !== existing.id),
      }));
      addToast('Removed from saved hackathons', 'info');
    } else {
      const saved = await saveHackNearRecord('bookmarks', {
        userId: currentUser.id,
        hackathonId,
        createdAt: new Date().toISOString(),
      });
      updateLocalList('bookmarks', saved);
      addToast('Hackathon saved to My Hub');
    }
  };

  const handleRegisterEvent = async (ev: HackathonEvent) => {
    if (myRegistrationIds.has(ev.id)) return;
    const saved = await saveHackNearRecord('registrations', {
      userId: currentUser.id,
      userName: currentUser.name,
      hackathonId: ev.id,
      hackathonName: ev.name,
      registeredAt: new Date().toISOString(),
    });
    updateLocalList('registrations', saved);
    const notif = await saveHackNearRecord('notifications', {
      userId: currentUser.id,
      type: 'deadline',
      title: `Registration tracked: ${ev.name}`,
      message: `Deadline is ${ev.registrationDeadline}. Complete your submission on the official portal if required.`,
      hackathonId: ev.id,
      readBy: [],
      createdAt: new Date().toISOString(),
    });
    updateLocalList('notifications', notif);
    addToast(`Tracked registration for ${ev.name}`);
  };

  const handleShareEvent = async (ev: HackathonEvent) => {
    const text = `${ev.name} — ${ev.city} (${ev.mode}) | Prize Pool: ${formatINR(
      ev.prizes.totalCash
    )} | Deadline: ${ev.registrationDeadline}`;
    try {
      await navigator.clipboard.writeText(text);
      addToast('Event summary copied to clipboard');
    } catch {
      addToast('Unable to access clipboard', 'info');
    }
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        addToast('You can compare up to 4 hackathons at once.', 'info');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmitReview = async (hackathonId: string, rating: number, comment: string) => {
    const saved = await saveHackNearRecord('reviews', {
      hackathonId,
      userId: currentUser.id,
      userName: currentUser.name,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    });
    updateLocalList('reviews', saved);
    addToast('Review published');
  };

  const handleSubmitDiscussion = async (hackathonId: string, message: string) => {
    const saved = await saveHackNearRecord('discussions', {
      hackathonId,
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      message,
      createdAt: new Date().toISOString(),
    });
    updateLocalList('discussions', saved);
    addToast('Comment posted');
  };

  const handleSubmitReport = async (ev: HackathonEvent, reason: string, details: string) => {
    const saved = await saveHackNearRecord('reports', {
      hackathonId: ev.id,
      hackathonName: ev.name,
      reportedByUserId: currentUser.id,
      reportedByName: currentUser.name,
      reason,
      details,
      status: 'Open',
      createdAt: new Date().toISOString(),
    });
    updateLocalList('reports', saved);
    addToast('Report submitted for admin review');
  };

  const handleCreateTeam = async (team: Omit<HackNearTeam, 'id' | 'createdAt'>) => {
    const saved = await saveHackNearRecord('teams', {
      ...team,
      createdAt: new Date().toISOString(),
    });
    updateLocalList('teams', saved);
    addToast(`Team "${team.name}" created`);
  };

  const handleSendJoinRequest = async (team: HackNearTeam, skills: string[], message: string) => {
    const saved = await saveHackNearRecord('teamRequests', {
      teamId: team.id,
      teamName: team.name,
      hackathonName: team.hackathonName,
      applicantId: currentUser.id,
      applicantName: currentUser.name,
      applicantDepartment: currentUser.department,
      applicantSkills: skills,
      message,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    });
    updateLocalList('teamRequests', saved);
    const notif = await saveHackNearRecord('notifications', {
      userId: team.leaderId,
      type: 'team',
      title: `New join request for ${team.name}`,
      message: `${currentUser.name} requested to join your team.`,
      readBy: [],
      createdAt: new Date().toISOString(),
    });
    updateLocalList('notifications', notif);
    addToast(`Request sent to ${team.name}`);
  };

  const handleRespondRequest = async (
    req: HackNearTeamRequest,
    decision: 'Accepted' | 'Rejected'
  ) => {
    const updatedReq = await saveHackNearRecord('teamRequests', {
      ...req,
      status: decision,
    });
    updateLocalList('teamRequests', updatedReq);

    if (decision === 'Accepted') {
      const team = hnDb.teams.find((t) => t.id === req.teamId);
      if (team && !team.members.some((m) => m.userId === req.applicantId)) {
        const updatedTeam = await saveHackNearRecord('teams', {
          ...team,
          members: [
            ...team.members,
            {
              userId: req.applicantId,
              name: req.applicantName,
              role: 'Member',
              skills: req.applicantSkills,
              department: req.applicantDepartment,
            },
          ],
        });
        updateLocalList('teams', updatedTeam);
      }
    }
    const notif = await saveHackNearRecord('notifications', {
      userId: req.applicantId,
      type: 'team',
      title: `Team request ${decision.toLowerCase()}`,
      message: `Your request to join ${req.teamName} was ${decision.toLowerCase()}.`,
      readBy: [],
      createdAt: new Date().toISOString(),
    });
    updateLocalList('notifications', notif);
    addToast(`Request ${decision.toLowerCase()}`);
  };

  const handleRegisterOrganizer = async (
    org: Omit<HackNearOrganizer, 'id' | 'createdAt' | 'verified'>
  ) => {
    const saved = await saveHackNearRecord('organizers', {
      ...org,
      verified: false,
      createdAt: new Date().toISOString(),
    });
    updateLocalList('organizers', saved);
    addToast('Organizer profile created');
  };

  const handleSaveHackathon = async (
    event: Omit<HackathonEvent, 'id' | 'createdAt'> & { id?: string }
  ) => {
    const existing = event.id ? hnDb.hackathons.find((h) => h.id === event.id) : null;
    const saved = await saveHackNearRecord('hackathons', {
      ...event,
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    updateLocalList('hackathons', saved);
    addToast(
      saved.approvalStatus === 'Approved'
        ? 'Hackathon published & verified'
        : 'Hackathon submitted — pending admin approval'
    );
  };

  const handleApproveEvent = async (ev: HackathonEvent, status: 'Approved' | 'Rejected') => {
    const saved = await saveHackNearRecord('hackathons', {
      ...ev,
      approvalStatus: status,
      verified: status === 'Approved',
      lastVerifiedAt: new Date().toISOString().slice(0, 10),
    });
    updateLocalList('hackathons', saved);
    if (status === 'Approved') {
      const notif = await saveHackNearRecord('notifications', {
        userId: 'all',
        type: 'organizer',
        title: `New verified hackathon in ${ev.city}`,
        message: `${ev.name} (${formatINR(ev.prizes.totalCash)}) is now live on HackNear.`,
        hackathonId: ev.id,
        readBy: [],
        createdAt: new Date().toISOString(),
      });
      updateLocalList('notifications', notif);
    }
    addToast(`Event ${status.toLowerCase()}`);
  };

  const handleDeleteEvent = async (id: string) => {
    await deleteHackNearRecord('hackathons', id);
    setHnDb((prev) => ({ ...prev, hackathons: prev.hackathons.filter((h) => h.id !== id) }));
    addToast('Event removed', 'info');
  };

  const handleVerifyOrganizer = async (org: HackNearOrganizer, verified: boolean) => {
    const saved = await saveHackNearRecord('organizers', { ...org, verified });
    updateLocalList('organizers', saved);
    addToast(verified ? 'Organizer verified' : 'Organizer verification revoked', 'info');
  };

  const handleResolveReport = async (rep: HackNearReport, status: 'Resolved' | 'Dismissed') => {
    const saved = await saveHackNearRecord('reports', { ...rep, status });
    updateLocalList('reports', saved);
    addToast(`Report marked ${status.toLowerCase()}`);
  };

  const handleSaveCategories = async (cats: string[]) => {
    await replaceHackNearCategories(cats);
    setHnDb((prev) => ({ ...prev, categories: cats }));
    addToast('Categories updated');
  };

  const handleMarkNotifRead = async (id: string) => {
    const n = hnDb.notifications.find((x) => x.id === id);
    if (!n) return;
    const saved = await saveHackNearRecord('notifications', {
      ...n,
      readBy: Array.from(new Set([...(n.readBy || []), currentUser.id])),
    });
    updateLocalList('notifications', saved);
  };

  const renderCard = (ev: HackathonEvent & { distanceKm?: number | null }) => {
    const status = getHackathonStatus(ev);
    const saved = myBookmarkIds.has(ev.id);
    const deadlineDays = daysUntil(ev.registrationDeadline);

    return (
      <div
        key={ev.id}
        className="surface-card rounded-2xl overflow-hidden flex flex-col hover:border-blue-500 transition-all hover:shadow-md group"
      >
        {/* Poster / Header Band */}
        <div
          onClick={() => setSelectedEvent(ev)}
          className="relative h-32 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4 flex flex-col justify-between cursor-pointer"
        >
          {ev.posterUrl && (
            <img
              src={ev.posterUrl}
              alt={ev.name}
              className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-300"
            />
          )}
          <div className="relative flex items-center justify-between gap-2 text-[10px] font-bold">
            <div className="flex items-center gap-1.5">
              {ev.isDemo && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950">DEMO</span>
              )}
              <span className="px-2 py-0.5 rounded bg-blue-600/90 text-white">{ev.mode}</span>
              <span
                className={`px-2 py-0.5 rounded ${
                  status === 'Ongoing'
                    ? 'bg-emerald-500 text-white'
                    : status === 'Completed'
                    ? 'bg-slate-600 text-slate-200'
                    : 'bg-white/20 text-white backdrop-blur'
                }`}
              >
                {status}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleBookmark(ev.id);
              }}
              aria-label="Save hackathon"
              className="p-1.5 rounded-lg bg-slate-950/50 hover:bg-slate-950/80 text-white cursor-pointer"
            >
              <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>
          </div>
          <div className="relative">
            <div className="text-[11px] text-blue-200 font-medium truncate">
              {ev.organizerName}
            </div>
            <h3 className="font-display font-bold text-white text-base leading-snug line-clamp-2">
              {ev.name}
            </h3>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 flex-1 flex flex-col gap-3 text-xs">
          <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              {ev.city}, {ev.state}
            </span>
            {ev.distanceKm !== null && ev.distanceKm !== undefined ? (
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0 tabular-nums">
                {ev.distanceKm} km
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <div>
              <div className="text-[10px] text-slate-500">Total Cash Pool</div>
              <div className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                {formatINR(ev.prizes.totalCash)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Entry Fee</div>
              <div
                className={`font-mono font-bold text-sm ${
                  ev.registrationFee === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {ev.registrationFee === 0 ? 'FREE' : formatINR(ev.registrationFee)}
              </div>
            </div>
          </div>

          <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" /> {ev.startDate}
              </span>
              <span
                className={
                  deadlineDays < 0
                    ? 'text-slate-400'
                    : deadlineDays <= 7
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-300'
                }
              >
                {deadlineDays < 0
                  ? 'Deadline passed'
                  : deadlineDays === 0
                  ? 'Closes today'
                  : `Closes in ${deadlineDays}d`}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px]">
              <ShieldCheck className="h-3 w-3 text-emerald-500" />
              <span>{ev.verified ? 'Verified' : 'Pending'} · {ev.difficulty}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {ev.domains.slice(0, 3).map((d) => (
              <span
                key={d}
                className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
              >
                {d}
              </span>
            ))}
          </div>

          <div className="mt-auto pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedEvent(ev)}
              className="btn-primary text-xs py-1.5 flex-1"
            >
              View Details
            </button>
            <button
              type="button"
              onClick={() => handleToggleCompare(ev.id)}
              className={`btn-secondary text-xs py-1.5 px-2.5 ${
                compareIds.includes(ev.id) ? 'border-blue-500 text-blue-600' : ''
              }`}
              title="Add to prize comparison"
            >
              <Trophy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const navTabs: Array<{ id: HackNearTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: LayoutGrid },
    { id: 'map', label: 'Map', icon: MapIcon },
    { id: 'prizes', label: 'Prizes', icon: Trophy },
    { id: 'matches', label: 'Matches', icon: Compass },
    { id: 'teams', label: 'Teams', icon: Users },
    { id: 'hub', label: unreadNotifs > 0 ? `My Hub (${unreadNotifs})` : 'My Hub', icon: Bookmark },
    { id: 'organizer', label: 'Organizer', icon: Building2 },
    ...(currentUser.role === 'admin'
      ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }]
      : []),
  ];

  if (loading) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center space-y-2">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-blue-600" />
        <p className="text-xs text-slate-500">Loading HackNear discovery hub...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Brand Header & Sub-Navigation */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 dark:bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white leading-tight">
                Hack<span className="text-blue-600 dark:text-blue-400">Near</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Smart Hackathon Discovery & Community Platform
              </div>
            </div>
          </div>

          {/* Location Control Bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locLoading}
              className="btn-primary text-xs py-1.5 px-3"
            >
              {locLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" />
              )}
              {locLoading ? 'Detecting...' : 'Detect My Location'}
            </button>

            <select
              value={
                userLocation?.source === 'manual'
                  ? userLocation.label.split(',')[0]
                  : ''
              }
              onChange={(e) => handleManualCity(e.target.value)}
              className="input-field py-1.5 px-2.5 text-xs w-auto"
              aria-label="Select city manually"
            >
              <option value="">
                {userLocation ? userLocation.label : 'Select City...'}
              </option>
              {CITY_PRESETS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="input-field py-1.5 px-2.5 text-xs w-auto font-mono"
              aria-label="Search radius"
            >
              {RADIUS_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r} km
                </option>
              ))}
            </select>
          </div>
        </div>

        {locError && (
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            {locError}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-t border-slate-200 dark:border-slate-800 pt-3">
          {navTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <tab.icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ---------------- HOME ---------------- */}
      {subTab === 'home' && (
        <div className="space-y-8">
          {/* Hero */}
          <div className="rounded-2xl bg-slate-900 text-white p-6 sm:p-10 relative overflow-hidden">
            <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-blue-600/10 pointer-events-none" />
            <div className="relative max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-sky-300">
                <MapPin className="h-3.5 w-3.5" />
                {userLocation
                  ? `Active center: ${userLocation.label} · ${radiusKm} km radius`
                  : 'Click Detect My Location or pick a city to compute real Haversine distances'}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Find Your Next Hackathon Near You.
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Discover student hackathons sorted by real distance, compare cash vs non-cash prize pools, explore venues on an interactive map, and build winning teams inside Campus Crew.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && setSubTab('explore')}
                    placeholder="Search city, college, or hackathon..."
                    className="w-full rounded-lg bg-white text-slate-900 pl-9 pr-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('explore')}
                  className="btn-primary py-2.5 px-5"
                >
                  Explore Events
                </button>
              </div>
            </div>
          </div>

          {/* Nearby Hackathons */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg">
                Nearby Hackathons {userLocation ? `(Within ${radiusKm} km)` : ''}
              </h2>
              <button
                type="button"
                onClick={() => setSubTab('map')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open Interactive Map
              </button>
            </div>
            {!userLocation ? (
              <div className="surface-card rounded-xl p-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Location is not set yet. HackNear never fabricates nearby distances — detect your location or choose a city above.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={handleDetectLocation} className="btn-primary text-xs">
                    <Crosshair className="h-3.5 w-3.5" /> Detect My Location
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualCity('Davangere')}
                    className="btn-secondary text-xs"
                  >
                    Use Davangere
                  </button>
                </div>
              </div>
            ) : nearbyEvents.length === 0 ? (
              <div className="surface-card rounded-xl p-6 text-center space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p>No active hackathons found within <strong>{radiusKm} km</strong> of {userLocation.label}.</p>
                <button
                  type="button"
                  onClick={() => setRadiusKm(radiusKm < 200 ? 200 : 500)}
                  className="btn-secondary text-xs"
                >
                  Expand radius to {radiusKm < 200 ? '200 km' : '500 km'}
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {nearbyEvents.slice(0, 6).map(renderCard)}
              </div>
            )}
          </section>

          {/* Featured & Highest Prize */}
          <div className="grid lg:grid-cols-2 gap-6">
            <section className="space-y-3">
              <h2 className="font-display font-bold text-lg">Featured Hackathons</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {featuredEvents.slice(0, 2).map(renderCard)}
              </div>
            </section>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg">Highest Prize Pools</h2>
                <button
                  type="button"
                  onClick={() => setSubTab('prizes')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Compare All
                </button>
              </div>
              <div className="surface-card rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
                {highestPrizeEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{ev.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {ev.city} · {ev.mode} · {ev.registrationFee === 0 ? 'Free' : formatINR(ev.registrationFee)}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-sm text-blue-600 dark:text-blue-400 shrink-0 tabular-nums">
                      {formatINR(ev.prizes.totalCash)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Upcoming & Domains */}
          <section className="space-y-3">
            <h2 className="font-display font-bold text-lg">Upcoming Hackathons</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {upcomingEvents.slice(0, 3).map(renderCard)}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-lg">Popular Technology Domains</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {HACKNEAR_DOMAINS.map((domain) => {
                const count = upcomingEvents.filter((h) => h.domains.includes(domain)).length;
                return (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => {
                      setFilterDomain(domain);
                      setRespectRadius(false);
                      setSubTab('explore');
                    }}
                    className="surface-card rounded-xl p-4 text-left hover:border-blue-500 transition-colors cursor-pointer"
                  >
                    <div className="font-display font-bold text-sm">{domain}</div>
                    <div className="text-[11px] text-slate-500 mt-1">{count} active listing{count === 1 ? '' : 's'}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* How It Works */}
          <section className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-bold text-lg">How HackNear Works</h2>
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              {[
                {
                  step: '01',
                  title: 'Set Your Location',
                  desc: 'Use browser GPS (with permission) or select your city to calculate exact Haversine distances within 50–500 km.',
                },
                {
                  step: '02',
                  title: 'Filter & Compare Prizes',
                  desc: 'Compare cash payouts separately from internships and goodies, verify eligibility, and preview venues on OpenStreetMap.',
                },
                {
                  step: '03',
                  title: 'Match & Form Teams',
                  desc: 'Use the rule-based recommender to find best-fit events, post your skills, and send or accept team invitations.',
                },
              ].map((item) => (
                <div key={item.step} className="space-y-1.5">
                  <div className="font-mono font-bold text-blue-600 dark:text-blue-400">{item.step}</div>
                  <div className="font-display font-bold text-sm">{item.title}</div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Footer */}
          <footer className="border-t border-slate-200 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div>HackNear · Integrated in Campus Crew · Sample listings are marked DEMO.</div>
            <div className="flex items-center gap-4">
              {(['about', 'contact', 'privacy', 'terms'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setInfoModal(k)}
                  className="capitalize hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                >
                  {k}
                </button>
              ))}
            </div>
          </footer>
        </div>
      )}

      {/* ---------------- EXPLORE ---------------- */}
      {subTab === 'explore' && (
        <div className="space-y-5">
          <div className="surface-card rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search hackathon name, city, venue, domain..."
                  className="input-field pl-9 py-2 text-xs"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="input-field py-2 text-xs w-auto"
              >
                <option value="nearest">Nearest First</option>
                <option value="prize">Highest Prize Pool</option>
                <option value="deadline">Closing Soon</option>
                <option value="recent">Recently Added</option>
              </select>
              <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExploreViewMode('list')}
                  className={`px-3 py-2 text-xs font-semibold cursor-pointer ${
                    exploreViewMode === 'list' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setExploreViewMode('map')}
                  className={`px-3 py-2 text-xs font-semibold cursor-pointer ${
                    exploreViewMode === 'map' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  Map
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <select value={filterDomain} onChange={(e) => setFilterDomain(e.target.value as any)} className="input-field py-1.5 text-xs">
                <option value="All">All Domains</option>
                {hnDb.categories.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select value={filterMode} onChange={(e) => setFilterMode(e.target.value as any)} className="input-field py-1.5 text-xs">
                <option value="All">All Modes</option>
                <option value="Offline">Offline</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </select>
              <select value={filterFee} onChange={(e) => setFilterFee(e.target.value as any)} className="input-field py-1.5 text-xs">
                <option value="All">Free & Paid</option>
                <option value="Free">Free Only</option>
                <option value="Paid">Paid Only</option>
              </select>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as any)} className="input-field py-1.5 text-xs">
                <option value="All">All Statuses</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
              </select>
              <select value={filterDifficulty} onChange={(e) => setFilterDifficulty(e.target.value as any)} className="input-field py-1.5 text-xs">
                <option value="All">All Levels</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <select value={minPrize} onChange={(e) => setMinPrize(Number(e.target.value))} className="input-field py-1.5 text-xs">
                <option value={0}>Any Prize</option>
                <option value={50000}>₹50,000+</option>
                <option value={100000}>₹1,00,000+</option>
                <option value={200000}>₹2,00,000+</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Showing <strong>{filteredExploreEvents.length}</strong> hackathon{filteredExploreEvents.length === 1 ? '' : 's'}</span>
              <div className="flex items-center gap-4">
                {userLocation && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={respectRadius}
                      onChange={(e) => setRespectRadius(e.target.checked)}
                    />
                    Only within {radiusKm} km
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterDomain('All');
                    setFilterMode('All');
                    setFilterFee('All');
                    setFilterStatus('All');
                    setFilterDifficulty('All');
                    setMinPrize(0);
                    setRespectRadius(false);
                  }}
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            </div>
          </div>

          {exploreViewMode === 'map' ? (
            <HackNearMap
              hackathons={filteredExploreEvents}
              userLocation={userLocation}
              radiusKm={radiusKm}
              selectedId={selectedEvent?.id}
              onSelectEvent={setSelectedEvent}
            />
          ) : filteredExploreEvents.length === 0 ? (
            <div className="surface-card rounded-xl p-10 text-center space-y-2 text-xs text-slate-500">
              <p>No hackathons match your current filters.</p>
              {userLocation && respectRadius && (
                <button
                  type="button"
                  onClick={() => setRespectRadius(false)}
                  className="btn-secondary text-xs"
                >
                  Show events beyond {radiusKm} km
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExploreEvents.map(renderCard)}
            </div>
          )}
        </div>
      )}

      {/* ---------------- MAP ---------------- */}
      {subTab === 'map' && (
        <div className="space-y-4">
          <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h2 className="font-display font-bold text-base">Interactive OpenStreetMap View</h2>
              <p className="text-slate-500 mt-0.5">
                {userLocation
                  ? `Showing ${mapEvents.length} verified event${mapEvents.length === 1 ? '' : 's'} within ${radiusKm} km of ${userLocation.label}.`
                  : `Showing all ${mapEvents.length} active events. Detect location or choose a city to show your ${radiusKm} km search circle.`}
              </p>
            </div>
            {!userLocation && (
              <button type="button" onClick={handleDetectLocation} className="btn-primary text-xs py-1.5">
                <Crosshair className="h-3.5 w-3.5" /> Detect Location
              </button>
            )}
          </div>

          <HackNearMap
            hackathons={mapEvents}
            userLocation={userLocation}
            radiusKm={radiusKm}
            selectedId={selectedEvent?.id}
            onSelectEvent={setSelectedEvent}
            heightClass="h-[520px]"
          />
        </div>
      )}

      {/* ---------------- PRIZES ---------------- */}
      {subTab === 'prizes' && (
        <PrizeCompareView
          hackathons={hnDb.hackathons}
          compareIds={compareIds}
          onToggleCompare={handleToggleCompare}
          userLocation={userLocation}
          onSelectEvent={setSelectedEvent}
        />
      )}

      {/* ---------------- MATCHES ---------------- */}
      {subTab === 'matches' && (
        <RecommendationsView
          hackathons={hnDb.hackathons}
          userLocation={userLocation}
          onSelectEvent={setSelectedEvent}
        />
      )}

      {/* ---------------- TEAMS ---------------- */}
      {subTab === 'teams' && (
        <TeamFinderView
          currentUser={currentUser}
          hackathons={hnDb.hackathons}
          teams={hnDb.teams}
          requests={hnDb.teamRequests}
          onCreateTeam={handleCreateTeam}
          onSendJoinRequest={handleSendJoinRequest}
          onRespondRequest={handleRespondRequest}
        />
      )}

      {/* ---------------- MY HUB ---------------- */}
      {subTab === 'hub' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Saved Hackathons', value: myBookmarkIds.size },
              { label: 'Tracked Registrations', value: myRegistrationIds.size },
              {
                label: 'Team Requests',
                value: hnDb.teamRequests.filter(
                  (r) =>
                    r.applicantId === currentUser.id ||
                    hnDb.teams.some((t) => t.id === r.teamId && t.leaderId === currentUser.id)
                ).length,
              },
              { label: 'Unread Alerts', value: unreadNotifs },
            ].map((k) => (
              <div key={k.label} className="surface-card rounded-xl p-4">
                <div className="font-display text-2xl font-bold tabular-nums">{k.value}</div>
                <div className="text-xs text-slate-500 mt-0.5">{k.label}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-blue-600" /> Saved Hackathons
              </h3>
              {myBookmarkIds.size === 0 ? (
                <p className="text-xs text-slate-500">Bookmark any hackathon to save it here.</p>
              ) : (
                <div className="space-y-2">
                  {approvedEvents
                    .filter((h) => myBookmarkIds.has(h.id))
                    .map((ev) => (
                      <div key={ev.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <button type="button" onClick={() => setSelectedEvent(ev)} className="font-semibold hover:text-blue-600 cursor-pointer text-left">
                            {ev.name}
                          </button>
                          <div className="text-[11px] text-slate-500">Deadline: {ev.registrationDeadline}</div>
                        </div>
                        <button type="button" onClick={() => handleToggleBookmark(ev.id)} className="text-rose-600 font-semibold cursor-pointer">
                          Remove
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="surface-card rounded-xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Bell className="h-4 w-4 text-amber-500" /> Notification Center
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {myNotifications.map((n) => {
                  const isRead = (n.readBy || []).includes(currentUser.id);
                  return (
                    <div
                      key={n.id}
                      className={`p-3 rounded-lg border text-xs ${
                        isRead
                          ? 'border-slate-200 dark:border-slate-800 opacity-75'
                          : 'border-blue-500/40 bg-blue-50/60 dark:bg-blue-950/30'
                      }`}
                    >
                      <div className="font-semibold">{n.title}</div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{n.message}</p>
                      {!isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotifRead(n.id)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 cursor-pointer"
                        >
                          <CheckCheck className="h-3 w-3" /> Mark read
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="surface-card rounded-xl p-5 space-y-3">
            <h3 className="font-display font-bold text-sm">Upcoming Deadlines & Tracked History</h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {approvedEvents
                .filter((ev) => myRegistrationIds.has(ev.id) || (isRegistrationOpen(ev) && daysUntil(ev.registrationDeadline) <= 21))
                .slice(0, 6)
                .map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <button type="button" onClick={() => setSelectedEvent(ev)} className="font-semibold hover:text-blue-600 cursor-pointer text-left">
                        {ev.name}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        {ev.city} · {getHackathonStatus(ev)}
                        {myRegistrationIds.has(ev.id) ? ' · Tracked' : ''}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                      {daysUntil(ev.registrationDeadline) >= 0
                        ? `${daysUntil(ev.registrationDeadline)}d left`
                        : 'Closed'}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- ORGANIZER ---------------- */}
      {subTab === 'organizer' && (
        <OrganizerPortalView
          currentUser={currentUser}
          organizers={hnDb.organizers}
          hackathons={hnDb.hackathons}
          onRegisterOrganizer={handleRegisterOrganizer}
          onSaveHackathon={handleSaveHackathon}
        />
      )}

      {/* ---------------- ADMIN ---------------- */}
      {subTab === 'admin' && currentUser.role === 'admin' && (
        <AdminConsoleView
          totalUsers={campusDb.users.length}
          hackathons={hnDb.hackathons}
          organizers={hnDb.organizers}
          reports={hnDb.reports}
          categories={hnDb.categories}
          onApproveEvent={handleApproveEvent}
          onDeleteEvent={handleDeleteEvent}
          onVerifyOrganizer={handleVerifyOrganizer}
          onResolveReport={handleResolveReport}
          onSaveCategories={handleSaveCategories}
        />
      )}

      {/* Event Details Modal */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          userLocation={userLocation}
          currentUser={{ id: currentUser.id, name: currentUser.name, role: currentUser.role }}
          isBookmarked={myBookmarkIds.has(selectedEvent.id)}
          isRegistered={myRegistrationIds.has(selectedEvent.id)}
          reviews={hnDb.reviews.filter((r) => r.hackathonId === selectedEvent.id)}
          discussions={hnDb.discussions.filter((d) => d.hackathonId === selectedEvent.id)}
          onClose={() => setSelectedEvent(null)}
          onToggleBookmark={handleToggleBookmark}
          onRegister={handleRegisterEvent}
          onShare={handleShareEvent}
          onSubmitReview={handleSubmitReview}
          onSubmitDiscussion={handleSubmitDiscussion}
          onSubmitReport={handleSubmitReport}
        />
      )}

      {/* Footer Info Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="surface-card rounded-2xl max-w-md w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">{INFO_PAGES[infoModal].title}</h3>
              <button type="button" onClick={() => setInfoModal(null)} className="cursor-pointer p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {INFO_PAGES[infoModal].body}
            </p>
            <button type="button" onClick={() => setInfoModal(null)} className="btn-primary text-xs py-1.5">
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
