import type {
  HackathonEvent,
  HackathonStatus,
  RecommendationPreferences,
  RecommendationResult,
  UserLocation,
} from '../types/hacknear';

/**
 * Great-circle distance between two coordinates using the Haversine formula (km).
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getHackathonStatus(event: Pick<HackathonEvent, 'startDate' | 'endDate'>): HackathonStatus {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(`${event.startDate}T00:00:00`);
  const end = new Date(`${event.endDate}T23:59:59`);
  if (today > end) return 'Completed';
  if (today >= start && today <= end) return 'Ongoing';
  return 'Upcoming';
}

export function isRegistrationOpen(event: Pick<HackathonEvent, 'registrationDeadline' | 'endDate'>): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadline = new Date(`${event.registrationDeadline}T23:59:59`);
  return today <= deadline;
}

export function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatINR(amount: number): string {
  if (!amount || amount <= 0) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number, label?: string): string {
  const dest = `${lat},${lng}`;
  const q = label ? `&query=${encodeURIComponent(label)}` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}${q}`;
}

const SPAM_PATTERNS = [
  /https?:\/\/\S+.*https?:\/\/\S+.*https?:\/\//i,
  /(free money|crypto giveaway|telegram\.me\/|whatsapp\.com\/chat)/i,
  /(.)\1{9,}/,
];

export function isLikelySpam(text: string): boolean {
  return SPAM_PATTERNS.some((re) => re.test(text));
}

export function detectDuplicateHackathons(hackathons: HackathonEvent[]): Array<[HackathonEvent, HackathonEvent]> {
  const pairs: Array<[HackathonEvent, HackathonEvent]> = [];
  const norm = (s: string) => s.toLowerCase().replace(/\[demo\]/g, '').replace(/[^a-z0-9]/g, '');
  for (let i = 0; i < hackathons.length; i++) {
    for (let j = i + 1; j < hackathons.length; j++) {
      const a = hackathons[i];
      const b = hackathons[j];
      const sameTitle = norm(a.name) === norm(b.name);
      const closeDateAndCity =
        a.city.toLowerCase() === b.city.toLowerCase() &&
        a.startDate === b.startDate &&
        norm(a.name).slice(0, 10) === norm(b.name).slice(0, 10);
      if (sameTitle || closeDateAndCity) {
        pairs.push([a, b]);
      }
    }
  }
  return pairs;
}

const DOMAIN_SKILL_MAP: Record<string, string[]> = {
  'AI/ML': ['python', 'ai/ml', 'sql'],
  'Web Development': ['react', 'html', 'css', 'javascript', 'typescript', 'node.js', 'java'],
  'App Development': ['flutter', 'javascript', 'react', 'java', 'ui/ux'],
  IoT: ['iot', 'c', 'python'],
  Cybersecurity: ['cybersecurity', 'python', 'c', 'node.js'],
  Blockchain: ['blockchain', 'javascript', 'typescript', 'node.js'],
  Robotics: ['robotics', 'c', 'python', 'iot'],
  Other: ['ui/ux', 'html', 'css'],
};

/**
 * Functional rule-based hackathon recommendation engine with transparent scoring explanations.
 */
export function computeRecommendations(
  hackathons: HackathonEvent[],
  prefs: RecommendationPreferences,
  userLocation: UserLocation | null
): RecommendationResult[] {
  const lowerSkills = prefs.skills.map((s) => s.toLowerCase());

  return hackathons
    .filter((h) => h.approvalStatus === 'Approved' && getHackathonStatus(h) !== 'Completed')
    .map((h) => {
      let score = 0;
      const reasons: string[] = [];

      // 1. Domain interests (up to 35 pts)
      const matchingDomains = h.domains.filter((d) => prefs.interests.includes(d));
      if (matchingDomains.length > 0) {
        const pts = Math.min(35, matchingDomains.length * 18);
        score += pts;
        reasons.push(`Matches your interest in ${matchingDomains.join(', ')}`);
      }

      // 2. Skill overlap (up to 25 pts)
      const eventKeywords = new Set<string>();
      h.domains.forEach((d) => (DOMAIN_SKILL_MAP[d] || []).forEach((s) => eventKeywords.add(s)));
      const matchedSkills = lowerSkills.filter((sk) => eventKeywords.has(sk));
      if (matchedSkills.length > 0) {
        const pts = Math.min(25, matchedSkills.length * 7);
        score += pts;
        const displaySkills = prefs.skills.filter((s) => matchedSkills.includes(s.toLowerCase()));
        reasons.push(`Strong fit for your ${displaySkills.slice(0, 3).join(', ')} skills`);
      }

      // 3. Experience level (15 pts exact, 8 pts adjacent)
      const levels = ['Beginner', 'Intermediate', 'Advanced'];
      const diffGap = Math.abs(levels.indexOf(h.difficulty) - levels.indexOf(prefs.experienceLevel));
      if (diffGap === 0) {
        score += 15;
        reasons.push(`Tailored for ${h.difficulty.toLowerCase()} level participants`);
      } else if (diffGap === 1) {
        score += 8;
        reasons.push(`Accessible stretch (${h.difficulty}) from your level`);
      }

      // 4. Mode preference (10 pts)
      if (prefs.preferredMode === 'Any' || h.mode === prefs.preferredMode || h.mode === 'Hybrid') {
        score += 10;
        if (prefs.preferredMode !== 'Any') {
          reasons.push(`Available in ${h.mode} format`);
        }
      }

      // 5. Location / distance (up to 15 pts)
      let distanceKm: number | null = null;
      if (userLocation) {
        distanceKm = haversineKm(userLocation.lat, userLocation.lng, h.lat, h.lng);
        if (distanceKm <= 100) {
          score += 15;
          reasons.push(`Only ${distanceKm} km away from your location`);
        } else if (distanceKm <= 250) {
          score += 9;
          reasons.push(`Within regional reach (${distanceKm} km away)`);
        } else if (h.mode === 'Online' || h.mode === 'Hybrid') {
          score += 6;
          reasons.push(`Remote-friendly (${h.mode}) despite ${distanceKm} km distance`);
        }
      } else if (
        prefs.preferredCity &&
        h.city.toLowerCase().includes(prefs.preferredCity.trim().toLowerCase())
      ) {
        score += 15;
        reasons.push(`Located in your preferred city (${h.city})`);
      }

      // 6. Availability dates
      if (prefs.availableFrom && h.endDate < prefs.availableFrom) {
        score -= 20;
      } else if (prefs.availableTo && h.startDate > prefs.availableTo) {
        score -= 20;
      } else if (prefs.availableFrom || prefs.availableTo) {
        score += 5;
        reasons.push(`Fits within your available dates (${h.startDate})`);
      }

      // 7. Free registration preference
      if (prefs.preferFreeOnly) {
        if (h.registrationFee === 0) {
          score += 8;
          reasons.push('Free registration matches your budget preference');
        } else {
          score -= 15;
        }
      }

      if (reasons.length === 0) {
        reasons.push(`Upcoming ${h.mode.toLowerCase()} event in ${h.city}`);
      }

      return {
        hackathon: h,
        score: Math.max(0, Math.min(100, Math.round(score))),
        distanceKm,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score);
}
