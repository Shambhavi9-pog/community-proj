import { Award, Check, Gift, Plus, Trophy, X } from 'lucide-react';
import type { HackathonEvent, UserLocation } from '../../types/hacknear';
import { formatINR, haversineKm } from '../../services/hacknearUtils';

interface PrizeCompareViewProps {
  hackathons: HackathonEvent[];
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  userLocation: UserLocation | null;
  onSelectEvent: (event: HackathonEvent) => void;
}

export default function PrizeCompareView({
  hackathons,
  compareIds,
  onToggleCompare,
  userLocation,
  onSelectEvent,
}: PrizeCompareViewProps) {
  const approved = hackathons
    .filter((h) => h.approvalStatus === 'Approved')
    .sort((a, b) => b.prizes.totalCash - a.prizes.totalCash);

  const selected = compareIds
    .map((id) => approved.find((h) => h.id === id))
    .filter((x): x is HackathonEvent => Boolean(x));

  const maxPool = Math.max(...approved.map((h) => h.prizes.totalCash), 1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="surface-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" /> Prize Pool Tracker & Comparison
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Select up to 4 hackathons below to compare cash payouts separately from non-cash rewards and entry fees.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Selected: <strong className="text-blue-600 dark:text-blue-400">{selected.length}/4</strong>
        </div>
      </div>

      {/* Comparison Matrix */}
      {selected.length > 0 && (
        <div className="surface-card rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between">
            <span className="font-display font-bold text-sm">Side-by-Side Comparison</span>
            <div className="flex flex-wrap gap-2">
              {selected.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onToggleCompare(ev.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold cursor-pointer hover:bg-blue-100"
                >
                  {ev.name.replace('[DEMO] ', '').slice(0, 22)}
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left">
                  <th className="p-3.5 font-semibold text-slate-500 w-44">Metric</th>
                  {selected.map((ev) => (
                    <th key={ev.id} className="p-3.5 font-display font-bold text-slate-900 dark:text-white min-w-[180px]">
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="text-left hover:text-blue-600 cursor-pointer"
                      >
                        {ev.name}
                      </button>
                      <div className="font-sans font-normal text-[11px] text-slate-500 mt-0.5">
                        {ev.city} · {ev.mode}
                        {userLocation
                          ? ` · ${haversineKm(userLocation.lat, userLocation.lng, ev.lat, ev.lng)} km`
                          : ''}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                <tr>
                  <td className="p-3.5 font-semibold text-slate-600 dark:text-slate-300">Total Cash Pool</td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 font-mono font-bold text-blue-600 dark:text-blue-400 text-sm tabular-nums">
                      {formatINR(ev.prizes.totalCash)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-slate-600 dark:text-slate-300">1st / 2nd / 3rd Cash</td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 font-mono tabular-nums space-y-0.5">
                      <div>1st: <strong>{formatINR(ev.prizes.firstCash)}</strong></div>
                      <div>2nd: {formatINR(ev.prizes.secondCash)}</div>
                      <div>3rd: {formatINR(ev.prizes.thirdCash)}</div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-slate-600 dark:text-slate-300">Special Category Awards</td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 text-slate-600 dark:text-slate-300">
                      {(ev.prizes.specialAwards || []).length > 0
                        ? ev.prizes.specialAwards.join(' · ')
                        : '—'}
                    </td>
                  ))}
                </tr>
                <tr className="bg-emerald-50/40 dark:bg-emerald-950/10">
                  <td className="p-3.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Gift className="h-3.5 w-3.5" /> Non-Cash: Internships
                    </span>
                  </td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 text-slate-700 dark:text-slate-300">
                      {ev.prizes.internships || 'None listed'}
                    </td>
                  ))}
                </tr>
                <tr className="bg-emerald-50/40 dark:bg-emerald-950/10">
                  <td className="p-3.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    Non-Cash: Goodies & Certs
                  </td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 text-slate-700 dark:text-slate-300">
                      <div>{ev.prizes.goodies || '—'}</div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                        Certificates: {ev.prizes.certificates ? 'Included' : 'Not listed'}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-slate-600 dark:text-slate-300">Registration Fee</td>
                  {selected.map((ev) => (
                    <td key={ev.id} className="p-3.5 font-mono font-semibold">
                      {ev.registrationFee === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">FREE</span>
                      ) : (
                        formatINR(ev.registrationFee)
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ranked Leaderboard */}
      <div className="grid md:grid-cols-2 gap-4">
        {approved.map((ev) => {
          const isPicked = compareIds.includes(ev.id);
          const pct = Math.max(8, Math.round((ev.prizes.totalCash / maxPool) * 100));
          return (
            <div key={ev.id} className="surface-card rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {ev.isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold">
                        DEMO
                      </span>
                    )}
                    <span className="text-slate-500">{ev.city} · {ev.mode}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="font-display font-bold text-sm text-left hover:text-blue-600 cursor-pointer mt-0.5 block"
                  >
                    {ev.name}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleCompare(ev.id)}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    isPicked
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-blue-500'
                  }`}
                >
                  {isPicked ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {isPicked ? 'Comparing' : 'Compare'}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Cash Prize Pool</span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {formatINR(ev.prizes.totalCash)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5 tabular-nums font-mono">
                <div><span className="text-slate-500 font-sans">1st:</span> {formatINR(ev.prizes.firstCash)}</div>
                <div><span className="text-slate-500 font-sans">2nd:</span> {formatINR(ev.prizes.secondCash)}</div>
                <div><span className="text-slate-500 font-sans">3rd:</span> {formatINR(ev.prizes.thirdCash)}</div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Award className="h-3.5 w-3.5 text-emerald-500" />
                  {ev.prizes.certificates ? 'Certificates' : 'No certs'}
                  {ev.prizes.internships && ev.prizes.internships !== 'None' ? ' · Internships' : ''}
                </span>
                <span className={ev.registrationFee === 0 ? 'text-emerald-600 font-semibold' : 'font-mono'}>
                  Fee: {ev.registrationFee === 0 ? 'Free' : formatINR(ev.registrationFee)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
