import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import type { HackathonEvent, UserLocation } from '../../types/hacknear';
import {
  buildGoogleMapsDirectionsUrl,
  formatINR,
  getHackathonStatus,
  haversineKm,
} from '../../services/hacknearUtils';

interface HackNearMapProps {
  hackathons: HackathonEvent[];
  userLocation: UserLocation | null;
  radiusKm: number;
  selectedId?: string | null;
  onSelectEvent?: (event: HackathonEvent) => void;
  heightClass?: string;
}

export default function HackNearMap({
  hackathons,
  userLocation,
  radiusKm,
  selectedId,
  onSelectEvent,
  heightClass = 'h-[440px]',
}: HackNearMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : [14.4644, 75.9218]; // Central Karnataka overview when no user location is set

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: userLocation ? (radiusKm <= 50 ? 10 : radiusKm <= 100 ? 9 : radiusKm <= 200 ? 8 : 7) : 7,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    if (userLocation) {
      // Privacy-aware approximate zone circle + user pin
      L.circle([userLocation.lat, userLocation.lng], {
        radius: radiusKm * 1000,
        color: '#2563eb',
        weight: 2,
        opacity: 0.7,
        fillColor: '#3b82f6',
        fillOpacity: 0.08,
      }).addTo(group);

      const userIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0f172a;border:3px solid #38bdf8;box-shadow:0 2px 8px rgba(15,23,42,0.45);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
        .addTo(group)
        .bindPopup(
          `<div style="font-family:system-ui,sans-serif;font-size:12px;">
            <strong style="color:#0f172a;">Your Area (${userLocation.source === 'gps' ? 'Detected' : 'Selected'})</strong><br/>
            <span style="color:#475569;">${userLocation.label}</span><br/>
            <span style="color:#2563eb;font-weight:600;">Search radius: ${radiusKm} km</span>
          </div>`
        );
      boundsPoints.push([userLocation.lat, userLocation.lng]);
    }

    hackathons.forEach((ev) => {
      if (!Number.isFinite(ev.lat) || !Number.isFinite(ev.lng)) return;
      const dist = userLocation
        ? haversineKm(userLocation.lat, userLocation.lng, ev.lat, ev.lng)
        : null;
      const status = getHackathonStatus(ev);
      const isSelected = selectedId === ev.id;

      const color = isSelected
        ? '#f59e0b'
        : status === 'Ongoing'
        ? '#10b981'
        : status === 'Completed'
        ? '#64748b'
        : '#2563eb';

      const markerIcon = L.divIcon({
        className: '',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${
          isSelected ? 34 : 28
        }px;height:${
          isSelected ? 34 : 28
        }px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);color:#fff;font-weight:700;font-size:11px;">${
          ev.mode === 'Online' ? 'O' : 'H'
        }</div>`,
        iconSize: [isSelected ? 34 : 28, isSelected ? 34 : 28],
        iconAnchor: [isSelected ? 17 : 14, isSelected ? 17 : 14],
      });

      const marker = L.marker([ev.lat, ev.lng], { icon: markerIcon }).addTo(group);

      const safeDirUrl = buildGoogleMapsDirectionsUrl(ev.lat, ev.lng, `${ev.venue}, ${ev.city}`);
      const safeName = ev.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeVenue = ev.venue.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeCity = ev.city.replace(/</g, '&lt;').replace(/>/g, '&gt;');

      marker.bindPopup(
        `<div style="min-width:210px;font-family:system-ui,sans-serif;font-size:12px;line-height:1.45;">
          <div style="font-weight:700;color:#0f172a;margin-bottom:2px;">${safeName}</div>
          <div style="color:#475569;">${safeVenue}, ${safeCity}</div>
          <div style="margin-top:4px;color:#0f172a;">
            <strong>${formatINR(ev.prizes.totalCash)}</strong> · ${ev.mode} · ${status}
          </div>
          ${
            dist !== null
              ? `<div style="color:#2563eb;font-weight:600;margin-top:2px;">${dist} km from your location</div>`
              : ''
          }
          <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
            <a href="${safeDirUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:4px 8px;border-radius:6px;background:#2563eb;color:#fff;text-decoration:none;font-weight:600;font-size:11px;">Get Directions</a>
          </div>
        </div>`
      );

      marker.on('click', () => {
        onSelectEvent?.(ev);
      });

      boundsPoints.push([ev.lat, ev.lng]);
    });

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 12 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 9);
    }

    setTimeout(() => map.invalidateSize(), 120);
  }, [hackathons, userLocation, radiusKm, selectedId]);

  const activeEvent = selectedId ? hackathons.find((h) => h.id === selectedId) : null;

  return (
    <div className="space-y-3">
      <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 z-0`}>
        <div ref={containerRef} className="w-full h-full" />
        <div className="absolute top-3 right-3 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium flex items-center gap-3 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Upcoming
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Ongoing
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400 border border-slate-900" /> You
          </span>
        </div>
      </div>

      {activeEvent && (
        <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              {activeEvent.city}, {activeEvent.state}
              {userLocation && (
                <span className="font-mono">
                  · {haversineKm(userLocation.lat, userLocation.lng, activeEvent.lat, activeEvent.lng)} km away
                </span>
              )}
            </div>
            <div className="font-display font-bold text-sm mt-0.5 truncate">{activeEvent.name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{activeEvent.venue}</div>
          </div>
          <a
            href={buildGoogleMapsDirectionsUrl(
              activeEvent.lat,
              activeEvent.lng,
              `${activeEvent.venue}, ${activeEvent.city}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary text-xs"
          >
            <Navigation className="h-3.5 w-3.5" /> Get Directions
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
    </div>
  );
}
