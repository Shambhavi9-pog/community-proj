import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Flag,
  MapPin,
  Megaphone,
  MessageSquare,
  Navigation,
  Share2,
  ShieldCheck,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type {
  HackathonEvent,
  HackNearDiscussion,
  HackNearReview,
  UserLocation,
} from '../../types/hacknear';
import {
  buildGoogleMapsDirectionsUrl,
  formatINR,
  getHackathonStatus,
  haversineKm,
  isLikelySpam,
  isRegistrationOpen,
  sanitizeExternalUrl,
} from '../../services/hacknearUtils';

interface EventDetailModalProps {
  event: HackathonEvent;
  userLocation: UserLocation | null;
  currentUser: { id: string; name: string; role: string };
  isBookmarked: boolean;
  isRegistered: boolean;
  reviews: HackNearReview[];
  discussions: HackNearDiscussion[];
  onClose: () => void;
  onToggleBookmark: (eventId: string) => void;
  onRegister: (event: HackathonEvent) => void;
  onShare: (event: HackathonEvent) => void;
  onSubmitReview: (eventId: string, rating: number, comment: string) => Promise<void>;
  onSubmitDiscussion: (eventId: string, message: string) => Promise<void>;
  onSubmitReport: (event: HackathonEvent, reason: string, details: string) => Promise<void>;
}

export default function EventDetailModal({
  event,
  userLocation,
  currentUser,
  isBookmarked,
  isRegistered,
  reviews,
  discussions,
  onClose,
  onToggleBookmark,
  onRegister,
  onShare,
  onSubmitReview,
  onSubmitDiscussion,
  onSubmitReport,
}: EventDetailModalProps) {
  const [tab, setTab] = useState<'overview' | 'reviews' | 'discussion' | 'report'>('overview');
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [discussionMsg, setDiscussionMsg] = useState('');
  const [reportReason, setReportReason] = useState('Outdated date or deadline');
  const [reportDetails, setReportDetails] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const status = getHackathonStatus(event);
  const open = isRegistrationOpen(event) && status !== 'Completed';
  const distanceKm = userLocation
    ? haversineKm(userLocation.lat, userLocation.lng, event.lat, event.lng)
    : null;
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const safeRegUrl = sanitizeExternalUrl(event.registrationUrl);
  const safeSrcUrl = sanitizeExternalUrl(event.sourceUrl);
  const directionsUrl = buildGoogleMapsDirectionsUrl(event.lat, event.lng, `${event.venue}, ${event.city}`);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (reviewComment.trim().length < 8) {
      setFormError('Please write at least 8 characters in your review.');
      return;
    }
    if (isLikelySpam(reviewComment)) {
      setFormError('Submission flagged by spam filter. Please remove repeated links or text.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReview(event.id, rating, reviewComment.trim());
      setReviewComment('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscussionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (discussionMsg.trim().length < 4) {
      setFormError('Comment is too short.');
      return;
    }
    if (isLikelySpam(discussionMsg)) {
      setFormError('Message blocked by spam protection.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitDiscussion(event.id, discussionMsg.trim());
      setDiscussionMsg('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (reportDetails.trim().length < 10) {
      setFormError('Please include at least 10 characters describing the issue.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReport(event, reportReason, reportDetails.trim());
      setReportDetails('');
      setTab('overview');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="surface-card rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="relative bg-slate-900 text-white p-5 sm:p-6 shrink-0">
          {event.posterUrl && (
            <img
              src={event.posterUrl}
              alt={event.name}
              className="absolute inset-0 w-full h-full object-cover opacity-25"
            />
          )}
          <div className="relative flex items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                {event.isDemo && (
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-bold">
                    DEMO
                  </span>
                )}
                {event.verified ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                    <ShieldCheck className="h-3 w-3" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 text-slate-200">
                    Pending Verification
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-blue-600/80 text-white">{event.mode}</span>
                <span className="px-2 py-0.5 rounded bg-white/15 text-white">{status}</span>
                {avgRating && (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Star className="h-3 w-3 fill-amber-300" /> {avgRating} ({reviews.length})
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight">
                {event.name}
              </h2>
              <p className="text-xs text-slate-300">
                Organized by <strong className="text-white">{event.organizerName}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event details"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0 bg-slate-50 dark:bg-slate-900/60">
          {[
            { id: 'overview', label: 'Details & Prizes', icon: Trophy },
            { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
            { id: 'discussion', label: `Discussion (${discussions.length})`, icon: MessageSquare },
            { id: 'report', label: 'Report Issue', icon: Flag },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFormError('');
                setTab(t.id as typeof tab);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {formError}
            </div>
          )}

          {tab === 'overview' && (
            <>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {event.description}
              </p>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-blue-600" /> Venue & Location
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">{event.venue}</div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {event.city}, {event.state}
                    {distanceKm !== null && (
                      <span className="ml-1.5 font-mono text-blue-600 dark:text-blue-400 font-semibold">
                        ({distanceKm} km away)
                      </span>
                    )}
                  </div>
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline pt-1"
                  >
                    <Navigation className="h-3 w-3" /> Get Directions (Google Maps)
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-medium">
                    <Calendar className="h-3.5 w-3.5 text-blue-600" /> Key Dates & Fee
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {event.startDate} to {event.endDate}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Registration deadline:{' '}
                    <strong className={open ? 'text-slate-900 dark:text-white' : 'text-rose-600'}>
                      {event.registrationDeadline}
                    </strong>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Entry fee:{' '}
                    <strong className={event.registrationFee === 0 ? 'text-emerald-600' : ''}>
                      {event.registrationFee === 0 ? 'Free' : formatINR(event.registrationFee)}
                    </strong>{' '}
                    · {event.difficulty}
                  </div>
                </div>
              </div>

              {/* Prize Breakdown */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" /> Cash Prizes vs Non-Cash Rewards
                  </h3>
                  <span className="font-mono font-bold text-base text-blue-600 dark:text-blue-400 tabular-nums">
                    {formatINR(event.prizes.totalCash)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
                    <div className="text-amber-700 dark:text-amber-300 font-semibold">1st Prize</div>
                    <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                      {formatINR(event.prizes.firstCash)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-slate-600 dark:text-slate-300 font-semibold">2nd Prize</div>
                    <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                      {formatINR(event.prizes.secondCash)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/50">
                    <div className="text-orange-700 dark:text-orange-300 font-semibold">3rd Prize</div>
                    <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                      {formatINR(event.prizes.thirdCash)}
                    </div>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Special Awards (Cash / Recognition)
                    </div>
                    <ul className="list-disc list-inside text-slate-600 dark:text-slate-400 mt-1 space-y-0.5">
                      {(event.prizes.specialAwards || []).length > 0 ? (
                        event.prizes.specialAwards.map((a) => <li key={a}>{a}</li>)
                      ) : (
                        <li>None listed</li>
                      )}
                    </ul>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Non-Cash Rewards
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      <strong>Internships:</strong> {event.prizes.internships || 'Not specified'}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      <strong>Goodies:</strong> {event.prizes.goodies || 'Not specified'}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      <strong>Certificates:</strong> {event.prizes.certificates ? 'Yes' : 'No'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-2">
                <div>
                  <strong>Eligibility:</strong>{' '}
                  <span className="text-slate-600 dark:text-slate-400">{event.eligibility}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {event.domains.map((d) => (
                    <span
                      key={d}
                      className="px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold"
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Source: <strong>{event.sourceType}</strong> · Last verified:{' '}
                    <strong>{event.lastVerifiedAt}</strong>
                  </span>
                  {safeSrcUrl && (
                    <a
                      href={safeSrcUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      Source Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {event.announcements && event.announcements.length > 0 && (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 p-4 space-y-2">
                  <div className="font-semibold text-xs text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <Megaphone className="h-3.5 w-3.5" /> Organizer Announcements
                  </div>
                  {event.announcements.map((a) => (
                    <div key={a.id} className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">{a.title}</div>
                      <p className="text-slate-600 dark:text-slate-400">{a.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'reviews' && (
            <div className="space-y-4">
              <form onSubmit={handleReviewSubmit} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Add Participant Review</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="cursor-pointer p-0.5"
                        aria-label={`Rate ${n} stars`}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            n <= rating ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share honest feedback about organization, mentoring, judging, or facilities..."
                  className="input-field text-xs"
                  maxLength={500}
                />
                <button type="submit" disabled={submitting} className="btn-primary text-xs py-1.5">
                  Post Review
                </button>
              </form>

              <div className="space-y-2.5">
                {reviews.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No reviews yet. Be the first participant to rate this hackathon.
                  </p>
                ) : (
                  reviews.map((r) => (
                    <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{r.userName}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono">
                          <Star className="h-3.5 w-3.5 fill-amber-500" /> {r.rating}/5
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{r.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'discussion' && (
            <div className="space-y-4">
              <form onSubmit={handleDiscussionSubmit} className="flex gap-2">
                <input
                  value={discussionMsg}
                  onChange={(e) => setDiscussionMsg(e.target.value)}
                  placeholder={`Ask a question or post an update as ${currentUser.name}...`}
                  className="input-field text-xs flex-1"
                  maxLength={350}
                />
                <button type="submit" disabled={submitting} className="btn-primary text-xs">
                  Send
                </button>
              </form>
              <div className="space-y-2.5">
                {discussions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No messages yet. Start the discussion!
                  </p>
                ) : (
                  discussions.map((d) => (
                    <div key={d.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          {d.userName}{' '}
                          <span className="text-[10px] font-mono uppercase text-blue-600 dark:text-blue-400">
                            {d.userRole}
                          </span>
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(d.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{d.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'report' && (
            <form onSubmit={handleReportSubmit} className="space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Help keep HackNear accurate. Reports are reviewed by Campus Crew administrators.
              </p>
              <div>
                <label className="block font-semibold mb-1">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="input-field text-xs"
                >
                  <option>Outdated date or deadline</option>
                  <option>Incorrect prize pool or fee</option>
                  <option>Broken or suspicious registration link</option>
                  <option>Duplicate listing</option>
                  <option>Incorrect venue or coordinates</option>
                  <option>Spam or misleading event</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Details</label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe what needs correction..."
                  className="input-field text-xs"
                  maxLength={500}
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-danger text-xs">
                <Flag className="h-3.5 w-3.5" /> Submit Report
              </button>
            </form>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleBookmark(event.id)}
              className={`btn-secondary text-xs py-1.5 ${
                isBookmarked ? 'border-blue-500 text-blue-600 dark:text-blue-400' : ''
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              {isBookmarked ? 'Saved' : 'Save'}
            </button>
            <button type="button" onClick={() => onShare(event)} className="btn-secondary text-xs py-1.5">
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
          </div>
          <div className="flex items-center gap-2">
            {safeRegUrl && (
              <a
                href={safeRegUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary text-xs py-1.5"
              >
                Official Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              disabled={isRegistered || !open}
              onClick={() => onRegister(event)}
              className="btn-primary text-xs py-1.5"
            >
              {isRegistered ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Registered
                </>
              ) : open ? (
                'Track Registration'
              ) : (
                'Registration Closed'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
