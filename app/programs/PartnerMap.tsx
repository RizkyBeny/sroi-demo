"use client";

import * as React from "react";
import "leaflet/dist/leaflet.css";
import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatIDRCompact } from "@/lib/formatters";
import type { RegionMapCluster } from "@/lib/regionCoordinates";

export type { RegionMapCluster };

export function PartnerMap({ clusters }: { clusters: RegionMapCluster[] }) {
  const mapContainerRef = React.useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = React.useRef<{ remove: () => void } | null>(null);

  React.useEffect(() => {
    let active = true;
    if (!mapContainerRef.current) return;

    (async () => {
      const L = (await import("leaflet")).default;
      if (!active || !mapContainerRef.current) return;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const centerLat =
        clusters.length > 0
          ? clusters.reduce((s, c) => s + c.lat, 0) / clusters.length
          : -6.9175;
      const centerLng =
        clusters.length > 0
          ? clusters.reduce((s, c) => s + c.lng, 0) / clusters.length
          : 107.6191;

      const map = L.map(mapContainerRef.current, {
        scrollWheelZoom: false,
      }).setView([centerLat, centerLng], clusters.length > 0 ? 9 : 6);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      const bounds: Array<[number, number]> = [];

      for (const c of clusters) {
        bounds.push([c.lat, c.lng]);
        const radius = Math.min(26, 10 + c.partnerCount * 3);
        const hasRisk = c.alertCount > 0 || c.atRiskCount > 0;
        const hasAttention = !hasRisk && c.attentionCount > 0;

        const strokeColor = hasRisk
          ? "#b91c1c"
          : hasAttention
            ? "#b45309"
            : "#047857";
        const fillColor = hasRisk
          ? "#ef4444"
          : hasAttention
            ? "#f59e0b"
            : "#10b981";
        const titleColor = hasRisk
          ? "#991b1b"
          : hasAttention
            ? "#92400e"
            : "#065f46";

        const circle = L.circleMarker([c.lat, c.lng], {
          radius,
          color: strokeColor,
          weight: 2,
          fillColor,
          fillOpacity: 0.65,
        }).addTo(map);

        const alertLine = hasRisk
          ? `<div style="margin-top: 4px; color: #b91c1c; font-weight: 600;">⚠ ${
              c.alertCount > 0 ? `${c.alertCount} alert aktif` : ""
            }${c.alertCount > 0 && c.atRiskCount > 0 ? " • " : ""}${
              c.atRiskCount > 0 ? `${c.atRiskCount} mitra berisiko` : ""
            }</div>`
          : hasAttention
            ? `<div style="margin-top: 4px; color: #b45309; font-weight: 600;">• ${c.attentionCount} mitra perlu perhatian</div>`
            : `<div style="margin-top: 4px; color: #047857;">✓ Kondisi aman</div>`;

        const popupHtml = `
          <div style="min-width: 200px; font-family: system-ui, sans-serif; font-size: 12px; line-height: 1.45;">
            <div style="font-weight: 700; color: ${titleColor}; margin-bottom: 4px;">${c.label}</div>
            <div><strong>${c.partnerCount}</strong> mitra (${c.farmerCount} Petani, ${c.merchantCount} Pedagang)</div>
            <div>Total Bantuan: <strong>${formatIDRCompact(c.totalAidValue)}</strong></div>
            ${alertLine}
            ${
              c.programNames.length > 0
                ? `<div style="margin-top: 4px; color: #52525b;">Program: ${c.programNames.join(", ")}</div>`
                : ""
            }
          </div>
        `;
        circle.bindPopup(popupHtml);
      }

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 11);
      }

      mapInstanceRef.current = map;
    })();

    return () => {
      active = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [clusters]);

  return (
    <Card className="surface-card rounded-2xl overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <MapPin className="size-4 text-primary" />
              Peta Sebaran Mitra &amp; Penerima Manfaat per Daerah
            </CardTitle>
            <CardDescription>
              Klik titik wilayah pada peta untuk melihat jumlah petani,
              pedagang, dan program aktif di daerah tersebut.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground mr-1">
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-emerald-500 inline-block" />
                Aman
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-amber-500 inline-block" />
                Perhatian
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-red-500 inline-block" />
                Alert / Berisiko
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {clusters.map((c) => {
                const hasRisk = c.alertCount > 0 || c.atRiskCount > 0;
                const hasAttention = !hasRisk && c.attentionCount > 0;
                return (
                  <Badge
                    key={c.regionKey}
                    variant={hasRisk ? "destructive" : "secondary"}
                    className={`text-xs ${
                      hasAttention
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
                        : ""
                    }`}
                  >
                    {c.label}: {c.partnerCount} mitra
                    {hasRisk ? " (!)" : ""}
                  </Badge>
                );
              })}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div
          ref={mapContainerRef}
          className="h-72 sm:h-80 w-full z-0 bg-muted/40"
        />
      </CardContent>
    </Card>
  );
}
