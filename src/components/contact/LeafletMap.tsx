"use client";

import * as React from "react";
import "leaflet/dist/leaflet.css";
import { useTheme } from "next-themes";

interface LeafletMapProps {
  center?: [number, number];
  zoom?: number;
  className?: string;
}

// URJC Móstoles Campus perimeter from OpenStreetMap (relation 2962284)
const URJC_CAMPUS_PERIMETER: [number, number][] = [
  [40.333984, -3.88358], [40.333731, -3.883379], [40.33334, -3.882659],
  [40.333284, -3.8825], [40.33343, -3.882032], [40.333657, -3.881324],
  [40.333777, -3.881136], [40.333959, -3.881029], [40.334017, -3.88104],
  [40.334023, -3.881031], [40.334045, -3.880991], [40.334125, -3.88085],
  [40.334043, -3.880643], [40.333969, -3.880544], [40.333931, -3.880493],
  [40.333777, -3.88045], [40.333654, -3.880351], [40.333532, -3.880147],
  [40.333472, -3.879851], [40.333454, -3.879654], [40.333431, -3.879449],
  [40.333748, -3.877708], [40.333962, -3.876625], [40.333975, -3.87656],
  [40.334006, -3.876396], [40.334342, -3.876515], [40.334616, -3.875951],
  [40.334784, -3.87536], [40.335149, -3.874284], [40.334818, -3.874108],
  [40.334904, -3.873766], [40.334919, -3.873707], [40.334931, -3.87366],
  [40.334981, -3.87346], [40.335428, -3.87365], [40.336164, -3.873904],
  [40.336133, -3.87243], [40.335894, -3.872485], [40.335239, -3.872735],
  [40.335562, -3.872239], [40.336525, -3.871883], [40.336703, -3.872259],
  [40.3369, -3.872142], [40.337181, -3.872319], [40.337367, -3.871919],
  [40.338047, -3.872417], [40.338418, -3.87271], [40.338231, -3.873203],
  [40.338693, -3.873444], [40.338833, -3.873515], [40.338966, -3.873589],
  [40.338242, -3.875303], [40.337446, -3.877198], [40.336103, -3.880389],
  [40.335518, -3.881665], [40.334785, -3.882968], [40.334294, -3.883527],
  [40.333984, -3.88358],
];

function getCampusPolygonStyle(isDark: boolean) {
  return {
    color: isDark ? "#38bdf8" : "#0086BA",
    weight: 1.75,
    opacity: isDark ? 0.5 : 0.55,
    dashArray: "5 5",
    fillColor: isDark ? "#38bdf8" : "#0086BA",
    fillOpacity: isDark ? 0.1 : 0.08,
    interactive: false,
  };
}

export default function LeafletMap({
  center = [40.336001, -3.877938],
  zoom = 15,
  className = "w-full h-80 sm:h-96",
}: LeafletMapProps) {
  const mapRef = React.useRef<HTMLDivElement>(null);
  const mapInstance = React.useRef<any>(null);
  const tileLayerRef = React.useRef<any>(null);
  const campusLayerRef = React.useRef<any>(null);
  const { resolvedTheme } = useTheme();
  const [lat, lng] = center;

  const isDark = resolvedTheme === "dark";
  const tileUrl = isDark
    ? "https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png?key=cb1_3pp6_1_069788c37b5eb0e33c446fe2"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=cb1_3pp6_1_069788c37b5eb0e33c446fe2";
  const tileUrlRef = React.useRef(tileUrl);
  const isDarkRef = React.useRef(isDark);

  // Handle dynamic theme switching without recreating markers or resetting map state
  React.useEffect(() => {
    tileUrlRef.current = tileUrl;
    isDarkRef.current = isDark;
    if (mapInstance.current && tileLayerRef.current) {
      tileLayerRef.current.setUrl(tileUrl);
    }
    if (campusLayerRef.current) {
      campusLayerRef.current.setStyle(getCampusPolygonStyle(isDark));
    }
  }, [tileUrl, isDark]);

  React.useEffect(() => {
    let isMounted = true;
    let resizeTimer: NodeJS.Timeout | null = null;

    async function initMap() {
      if (!mapRef.current || mapInstance.current) return;

      const L = (await import("leaflet")).default;

      if (!isMounted || !mapRef.current) return;
      if (mapInstance.current) return;
      if ((mapRef.current as any)._leaflet_id) {
        delete (mapRef.current as any)._leaflet_id;
      }

      // Initialize map instance
      const map = L.map(mapRef.current, {
        center: [lat, lng],
        zoom,
        scrollWheelZoom: false,
      });
      mapInstance.current = map;

      // CartoDB tile layer (Voyager in light mode, Dark Matter in dark mode)
      const tileLayer = L.tileLayer(tileUrlRef.current, {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: "abcd",
        maxZoom: 19,
      }).addTo(map);
      tileLayerRef.current = tileLayer;

      // Subtle URJC Móstoles Campus perimeter highlight
      const campusPolygon = L.polygon(
        URJC_CAMPUS_PERIMETER,
        getCampusPolygonStyle(isDarkRef.current)
      ).addTo(map);
      campusLayerRef.current = campusPolygon;

      // DSLAB Marker (Custom icon)
      const dslabIcon = L.icon({
        iconUrl: "/assets/images/logos/DSLab_icon.png",
        iconSize: [44, 44],
        iconAnchor: [22, 44],
        popupAnchor: [0, -44],
        className: "dslab-map-pin drop-shadow-md",
      });

      const dslabMarker = L.marker([lat, lng], { icon: dslabIcon }).addTo(map);
      dslabMarker.bindPopup(
        `<div style="font-family: inherit; padding: 2px;">
          <strong style="font-size: 13px; color: #0086BA;">Data Science Lab (DSLAB)</strong>
          <div style="font-size: 11px; color: #475569; margin-top: 2px;">
            Department Building II<br />
            Móstoles Campus, URJC
          </div>
        </div>`
      );

      // Metro Marker (Raw Metro Madrid SVG logo)
      const metroIcon = L.icon({
        iconUrl: "/assets/images/contact/metro_madrid.svg",
        iconSize: [38, 23],
        iconAnchor: [19, 11.5],
        popupAnchor: [0, -12],
        className: "metro-madrid-logo drop-shadow-md",
      });

      const metroMarker = L.marker([40.3348569, -3.8721732], { icon: metroIcon }).addTo(map);
      metroMarker.bindPopup(
        `<div style="font-family: inherit; padding: 2px;">
          <strong style="font-size: 13px; color: #0038A8;">Metro: Universidad Rey Juan Carlos</strong>
          <div style="font-size: 11px; color: #475569; margin-top: 2px;">
            Metro de Madrid &bull; <strong>Line 12 (MetroSur)</strong>
          </div>
        </div>`
      );

      // Cercanías Marker (Raw Cercanías SVG logo)
      const cercaniasIcon = L.icon({
        iconUrl: "/assets/images/contact/cercanias.svg",
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -15],
        className: "cercanias-logo drop-shadow-md",
      });

      const cercaniasMarker = L.marker([40.330905, -3.882267], { icon: cercaniasIcon }).addTo(map);
      cercaniasMarker.bindPopup(
        `<div style="font-family: inherit; padding: 2px;">
          <strong style="font-size: 13px; color: #EF2C30;">Cercanías: Móstoles-El Soto</strong>
          <div style="font-size: 11px; color: #475569; margin-top: 2px;">
            Renfe Cercanías &bull; <strong>Line C5</strong>
          </div>
        </div>`
      );

      // Fit map view to comfortably include the campus perimeter, DSLAB, Metro, and Cercanías
      const group = L.featureGroup([campusPolygon, dslabMarker, metroMarker, cercaniasMarker]);
      map.fitBounds(group.getBounds().pad(0.14));

      // Invalidate container size after mount to prevent partial tile loading in responsive containers
      resizeTimer = setTimeout(() => {
        if (isMounted && mapInstance.current) {
          mapInstance.current.invalidateSize();
        }
      }, 150);
    }

    initMap();

    return () => {
      isMounted = false;
      if (resizeTimer) clearTimeout(resizeTimer);
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
      campusLayerRef.current = null;
    };
  }, [lat, lng, zoom]);

  return (
    <div
      ref={mapRef}
      className={`relative z-0 ${className}`}
      style={{ isolation: "isolate" }}
    />
  );
}
