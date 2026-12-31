export type HackathonMode = 'Online' | 'Offline' | 'Hybrid';
export type HackathonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type HackathonStatus = 'Upcoming' | 'Ongoing' | 'Completed';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export type HackathonDomain =
  | 'AI/ML'
  | 'Web Development'
  | 'App Development'
  | 'IoT'
  | 'Cybersecurity'
  | 'Blockchain'
  | 'Robotics'
  | 'Other';

export interface UserLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'manual';
  updatedAt: string;
}

export interface CityPreset {
  name: string;
  state: string;
  lat: number;
  lng: number;
}

export interface HackathonPrizeBreakdown {
  totalCash: number;
  firstCash: number;
  secondCash: number;
  thirdCash: number;
  specialAwards: string[];
  internships: string;
  goodies: string;
  certificates: boolean;
}

export interface HackathonAnnouncement {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  author: string;
}

export interface HackathonEvent {
  id: string;
  name: string;
  organizerId: string;
  organizerName: string;
  description: string;
  posterUrl: string;
  city: string;
  state: string;
  venue: string;
  lat: number;
  lng: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  registrationDeadline: string; // YYYY-MM-DD
  mode: HackathonMode;
  prizes: HackathonPrizeBreakdown;
  registrationFee: number; // 0 = Free
  domains: HackathonDomain[];
  difficulty: HackathonDifficulty;
  eligibility: string;
  registrationUrl: string;
  sourceType: 'admin' | 'organizer' | 'community' | 'api';
  sourceUrl: string;
  lastVerifiedAt: string;
  verified: boolean;
  approvalStatus: ApprovalStatus;
  featured: boolean;
  isDemo: boolean;
  createdByUserId: string;
  createdAt: string;
  announcements?: HackathonAnnouncement[];
}

export interface HackNearOrganizer {
  id: string;
  userId: string;
  organizationName: string;
  contactEmail: string;
  website?: string;
  city: string;
  verified: boolean;
  createdAt: string;
}

export interface HackNearTeamMember {
  userId: string;
  name: string;
  role: string;
  skills: string[];
  department?: string;
}

export interface HackNearTeam {
  id: string;
  hackathonId: string;
  hackathonName: string;
  name: string;
  description: string;
  leaderId: string;
  leaderName: string;
  maxSize: number;
  members: HackNearTeamMember[];
  requiredSkills: string[];
  createdAt: string;
}

export interface HackNearTeamRequest {
  id: string;
  teamId: string;
  teamName: string;
  hackathonName: string;
  applicantId: string;
  applicantName: string;
  applicantDepartment: string;
  applicantSkills: string[];
  message: string;
  status: 'Pending' | 'Accepted' | 'Rejected';
  createdAt: string;
}

export interface HackNearBookmark {
  id: string;
  userId: string;
  hackathonId: string;
  createdAt: string;
}

export interface HackNearRegistration {
  id: string;
  userId: string;
  userName: string;
  hackathonId: string;
  hackathonName: string;
  registeredAt: string;
}

export interface HackNearReview {
  id: string;
  hackathonId: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  comment: string;
  createdAt: string;
}

export interface HackNearDiscussion {
  id: string;
  hackathonId: string;
  userId: string;
  userName: string;
  userRole: string;
  message: string;
  createdAt: string;
}

export interface HackNearNotification {
  id: string;
  userId: string | 'all';
  type: 'nearby' | 'deadline' | 'match' | 'team' | 'organizer' | 'system';
  title: string;
  message: string;
  hackathonId?: string;
  readBy: string[];
  createdAt: string;
}

export interface HackNearReport {
  id: string;
  hackathonId: string;
  hackathonName: string;
  reportedByUserId: string;
  reportedByName: string;
  reason: string;
  details: string;
  status: 'Open' | 'Resolved' | 'Dismissed';
  createdAt: string;
}

export interface HackNearDatabase {
  hackathons: HackathonEvent[];
  organizers: HackNearOrganizer[];
  teams: HackNearTeam[];
  teamRequests: HackNearTeamRequest[];
  bookmarks: HackNearBookmark[];
  registrations: HackNearRegistration[];
  reviews: HackNearReview[];
  discussions: HackNearDiscussion[];
  notifications: HackNearNotification[];
  reports: HackNearReport[];
  categories: string[];
}

export interface RecommendationPreferences {
  interests: HackathonDomain[];
  skills: string[];
  experienceLevel: HackathonDifficulty;
  preferredMode: 'Any' | HackathonMode;
  preferredCity: string;
  availableFrom: string;
  availableTo: string;
  preferFreeOnly: boolean;
}

export interface RecommendationResult {
  hackathon: HackathonEvent;
  score: number;
  distanceKm: number | null;
  reasons: string[];
  aiSummary?: string;
}
