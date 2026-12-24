import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  ButtonGroup,
  Flex,
  HStack,
  Icon,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Select,
  Spinner,
  Skeleton,
  Text,
  Tooltip,
  VStack,
} from "@chakra-ui/react";
import { MdClear, MdContentCopy, MdCropSquare, MdGpsFixed, MdLocationOn, MdMap, MdRadar, MdSearch } from "react-icons/md";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CITY_LOOKUP, TAMIL_NADU_CITIES, calculatePolygonCentroid, generateCircularGeoJSON } from "./DistrictMap.js";
import { detectParentDistrict, findTnDistrict, getDistrictCities, TAMIL_NADU_DISTRICTS, formatCleanCityName } from "../../data/tamilNaduLocations";
import { getCachedDistrictOverlay, loadDistrictOverlay } from "./districtOverlayStore";
import { computePlusCode, isPointInGeometry, isPointInPolygon, getSubzonesByDistrict, TAMIL_NADU_SUBZONES } from "../../data/tamilNaduDistrictsData";
import polygonClipping from "polygon-clipping";
import {
  ZONE_COLOR_PALETTE,
  assignDistinctZoneColors,
  bboxOfPolygon,
  estimatePolygonAreaSqKm,
  geometriesIntersect,
  getZoneId,
  hashZoneKey,
  multiPolygonToGeoJSON,
  pickLargestPolygonPart,
  pickNextDistinctZoneColor,
} from "../../views/utils/zoneGeometry";
import {
  clipPolygonToDistrict,
  evaluateZoneOverlap,
  fitRadiusInDistrict,
  microInsetPolygonInsideDistrict,
} from "../../views/utils/zoneGeometryOperations";
import { inspectDistrictBoundaryAccuracy } from "../../views/utils/geozonePolicy";
import {
  isGeometryWorkerSupported,
  runGeometryTask,
} from "../../views/utils/zoneGeometryWorkerClient";

if (L?.Canvas?.prototype && !L.Canvas.prototype._safeRedrawPatched) {
  const originalRedraw = L.Canvas.prototype._redraw;
  L.Canvas.prototype._redraw = function safeCanvasRedraw() {
    if (!this._ctx || !this._map || !this._container) {
      this._redrawRequest = null;
      return;
    }
    return originalRedraw.call(this);
  };
  L.Canvas.prototype._safeRedrawPatched = true;
}

export { ZONE_COLOR_PALETTE };

export const TN_BOUNDS = [
  [8.06, 76.18],
  [13.52, 80.34],
];

const isPolygonGeometry = (geometry) =>
  Boolean(
    geometry &&
      (geometry.type === "Polygon" || geometry.type === "MultiPolygon") &&
      Array.isArray(geometry.coordinates) &&
      geometry.coordinates.length > 0
  );

/**
 * Backend zone validation uses the Operational District polygon persisted in
 * MongoDB. Prefer that authoritative geometry over the bundled map overlay so
 * drawing, snapping, clipping and hit-testing cannot produce a zone that the
 * server will reject as outside the parent district.
 */
const getDistrictRecordPolygon = (record) => {
  if (!record || typeof record !== "object") return null;
  const backendRecord = record.backendRecord || {};
  const candidates = [
    record.polygon,
    record.officialBoundary,
    record.geoJson,
    record.boundary,
    record.geometry,
    backendRecord.polygon,
    backendRecord.officialBoundary,
    backendRecord.geoJson,
    backendRecord.boundary,
    backendRecord.geometry,
  ];
  return candidates.find(isPolygonGeometry) || null;
};

const normalizeDistrictKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/\s+operational\s+range$/i, "")
    .trim();

const findMatchingDistrictRecord = (districts, { id = null, name = "", code = "" } = {}) => {
  const list = (Array.isArray(districts) ? districts : []).filter(Boolean);
  if (!list.length) return null;
  if (id) {
    const byId = list.find((d) => {
      const rec = d.backendRecord || d;
      return String(rec._id || rec.id || d._id || d.id || "") === String(id);
    });
    if (byId) return byId;
  }
  const targetName = normalizeDistrictKey(name);
  const targetCode = String(code || "").toLowerCase().trim();
  if (!targetName && !targetCode) return null;
  return (
    list.find((d) => {
      const rec = d.backendRecord || d;
      const names = [rec.name, rec.city, d.name, d.city]
        .map(normalizeDistrictKey)
        .filter(Boolean);
      const codes = [rec.code, d.code]
        .map((c) => String(c || "").toLowerCase().trim())
        .filter(Boolean);
      return (
        (targetName && names.includes(targetName)) ||
        (targetCode && codes.includes(targetCode))
      );
    }) || null
  );
};

export const TN_MAX_BOUNDS = [
  [7.2, 75.0],
  [14.2, 81.5],
];

/**
 * ZoneMap — production-level geofence editor/viewer (Leaflet core only, no extra deps).
 *
 * Props (superset of DistrictMap so it can replace it):
 *  polygonCoordinates: string | object (GeoJSON Polygon) — the editable boundary
 *  onPolygonChange(geoJsonString) — emitted on draw / edit / radius / clear
 *  onValidationChange({valid, reason, pointCount, areaKm2}) — optional
 *  mode: "radius" | "polygon" | "view" — radius: click sets center+circle; polygon: vertex drawing; view: read-only
 *  interactive, readOnly, height, cityName, districtName
 *  districts, allDistricts, zones, allZones, technicians, customers
 *  selectedDistrictId, selectedZoneId, onSelectZone / onZoneSelect
 *  showToolbar, allowRadiusSelect, showSearch, showDrawTools, radiusKm, onRadiusChange
 */
export function parsePolygonProp(input) {
  if (!input) return null;
  try {
    const parsed = typeof input === "object" ? input : JSON.parse(String(input));
    if (parsed && parsed.type === "Polygon" && Array.isArray(parsed.coordinates) && Array.isArray(parsed.coordinates[0])) {
      return parsed;
    }
    if (Array.isArray(parsed)) {
      const coords = Array.isArray(parsed[0]?.[0]) ? parsed : [parsed];
      return { type: "Polygon", coordinates: coords };
    }
    return null;
  } catch {
    return null;
  }
}

export function validatePolygonGeoJSON(poly) {
  if (!poly) return { valid: false, reason: "No boundary", pointCount: 0, areaKm2: 0 };
  const ring = poly.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 4) {
    return { valid: false, reason: `Need ≥3 vertices (${Math.max(0, ring?.length || 0)}/4 points)`, pointCount: ring?.length || 0, areaKm2: 0 };
  }
  for (const [lng, lat] of ring) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return { valid: false, reason: "Non-numeric position", pointCount: ring.length, areaKm2: 0 };
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return { valid: false, reason: `Out of range [${lng}, ${lat}]`, pointCount: ring.length, areaKm2: 0 };
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return { valid: false, reason: "Ring not closed (first ≠ last)", pointCount: ring.length, areaKm2: 0 };
  }
  // Shoelace approx in km² (equirectangular around centroid)
  const lats = ring.map((p) => p[1]);
  const meanLat = lats.reduce((a, b) => a + b, 0) / lats.length;
  const kx = 111.32 * Math.cos((meanLat * Math.PI) / 180);
  const ky = 110.574;
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * kx * ring[i + 1][1] * ky - ring[i + 1][0] * kx * ring[i][1] * ky;
  }
  const areaKm2 = Math.abs(area / 2);
  if (areaKm2 < 0.01) return { valid: false, reason: "Area too small (<0.01 km²)", pointCount: ring.length, areaKm2 };
  if (areaKm2 > 50000) return { valid: false, reason: "Area unrealistically large", pointCount: ring.length, areaKm2 };
  return { valid: true, reason: `${ring.length - 1} vertices • ${areaKm2.toFixed(2)} km²`, pointCount: ring.length, areaKm2 };
}

const vertexIcon = (active) =>
  L.divIcon({
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${active ? "#008080" : "#fff"};border:2.5px solid #008080;box-shadow:0 1px 4px rgba(0,0,0,.35);"></div>`,
    className: "",
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

const techIcon = (online, label) =>
  L.divIcon({
    html: `<div style="background:${online ? "#10B981" : "#6B7280"};color:#fff;padding:3px 8px;border-radius:10px;font-size:10px;font-weight:700;border:1px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25);white-space:nowrap;">🔧 ${label}</div>`,
    className: "",
    iconSize: [60, 22],
    iconAnchor: [30, 11],
  });

const customerIcon = () =>
  L.divIcon({
    html: `<div style="width:12px;height:12px;border-radius:50%;background:#F59E0B;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);"></div>`,
    className: "",
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });

const centerIcon = (title) =>
  L.divIcon({
    html: `<div title="${title}" style="width:30px;height:30px;border-radius:50%;background:#0F766E;border:3px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(15,118,110,.5);"><div style="width:12px;height:12px;border-radius:50%;background:#fff;border:2.5px solid #E11D48;"></div></div>`,
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

/**
 * Finds the closest point on a polygon perimeter ring to an exterior point pt [lng, lat]
 */
export function getClosestPointOnRing(pt, ring) {
  if (!ring || ring.length < 2) return pt;
  let minDistSq = Infinity;
  let closest = [pt[0], pt[1]];
  const px = pt[0], py = pt[1];

  for (let i = 0; i < ring.length - 1; i++) {
    const ax = ring[i][0], ay = ring[i][1];
    const bx = ring[i + 1][0], by = ring[i + 1][1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    if (lenSq === 0) continue;

    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));

    const qx = ax + t * dx;
    const qy = ay + t * dy;
    const distSq = (px - qx) * (px - qx) + (py - qy) * (py - qy);

    if (distSq < minDistSq) {
      minDistSq = distSq;
      closest = [qx, qy];
    }
  }
  return closest;
}

function clampPointToDistrictGeometry(pt, geometry, fallbackRing) {
  if (geometry?.coordinates) {
    if (isPointInGeometry(pt, geometry)) {
      return { snapped: false, lngLat: pt };
    }
    const outerRings =
      geometry.type === "Polygon"
        ? [geometry.coordinates[0]]
        : geometry.type === "MultiPolygon"
        ? geometry.coordinates.map((poly) => poly?.[0])
        : [];
    let best = pt;
    let bestDistSq = Infinity;
    for (const ring of outerRings) {
      if (!Array.isArray(ring) || ring.length < 3) continue;
      const candidate = getClosestPointOnRing(pt, ring);
      const dx = candidate[0] - pt[0];
      const dy = candidate[1] - pt[1];
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = candidate;
      }
    }
    return bestDistSq < Infinity ? { snapped: true, lngLat: best } : { snapped: false, lngLat: pt };
  }
  if (fallbackRing && fallbackRing.length >= 3 && !isPointInPolygon(pt, fallbackRing)) {
    return { snapped: true, lngLat: getClosestPointOnRing(pt, fallbackRing) };
  }
  return { snapped: false, lngLat: pt };
}

const NO_DISTRICT_CONFLICTS = [];

export default function ZoneMap({
  cityName = "",
  cityOptions = null,
  districtName = "",
  selectedDistrictName = "",
  polygonCoordinates = "",
  onPolygonChange,
  onValidationChange,
  onOverlapChange,
  onCitySelect,
  height = "380px",
  interactive = true,
  readOnly = false,
  mode: modeProp,
  districts = [],
  allDistricts = [],
  zones = [],
  allZones = [],
  selectedDistrictId = null,
  selectedZoneId = null,
  conflictDistrictNames = NO_DISTRICT_CONFLICTS,
  onSelectDistrict,
  onSelectSubzone,
  onSelectZone,
  onZoneSelect,
  technicians = [],
  customers = [],
  layerToggles,
  allowRadiusSelect = true,
  showToolbar = true,
  showSearch = true,
  showDrawTools = true,
  showNavControls = false,
  selectedCityName = "",
  radiusKm = 10,
  onRadiusChange,
  onlyTamilNadu = true,
  parentDistrictActive = true,
  basemap = "osm", // "osm" | "vector"
  viewMode = "auto", // "auto" | "state" (full TN map) | "district" (per-district map)
}) {
  const mode = modeProp || (readOnly || interactive === false ? "view" : "radius");
  const editable = interactive && !readOnly && mode !== "view" && parentDistrictActive !== false;

  const mapRef = useRef(null);
  const leafletMap = useRef(null);
  const mapAliveRef = useRef(false);
  const userInteractedRef = useRef(false);
  const didInitialFitRef = useRef(false);
  const groups = useRef({});
  const vertexMarkers = useRef([]);

  const effectiveDistricts = useMemo(
    () => (Array.isArray(districts) && districts.length ? districts : Array.isArray(allDistricts) ? allDistricts : []),
    [districts, allDistricts]
  );
  const districtOptions = useMemo(() => {
    if (viewMode === "state" || onlyTamilNadu) {
      return TAMIL_NADU_DISTRICTS;
    }
    if (Array.isArray(allDistricts) && allDistricts.length >= 38) {
      return allDistricts;
    }
    if (Array.isArray(districts) && districts.length > 0) {
      return districts.map((d) => ({
        name: d.name || d.city,
        code: d.code || "TN",
      }));
    }
    return TAMIL_NADU_DISTRICTS;
  }, [districts, allDistricts, viewMode, onlyTamilNadu]);
  const effectiveZones = useMemo(
    () => (Array.isArray(zones) && zones.length ? zones : Array.isArray(allZones) ? allZones : []),
    [zones, allZones]
  );
  const presetCities = useMemo(
    () =>
      Array.isArray(cityOptions) && cityOptions.length
        ? cityOptions
        : TAMIL_NADU_CITIES,
    [cityOptions]
  );
  const cappedZones = useMemo(() => effectiveZones.slice(0, 300), [effectiveZones]);
  const zoneColorAssignments = useMemo(
    () => assignDistinctZoneColors(cappedZones),
    [cappedZones]
  );
  const draftZoneColor = useMemo(
    () => pickNextDistinctZoneColor(zoneColorAssignments),
    [zoneColorAssignments]
  );
  const selectZone = onSelectZone || onZoneSelect;

  const tileLayerRef = useRef(null);
  const [center, setCenter] = useState(null);
  const [radius, setRadius] = useState(radiusKm || 10);
  const [drawMode, setDrawMode] = useState(mode === "polygon");
  const [draftPoints, setDraftPoints] = useState([]); // [lat,lng][]
  const [status, setStatus] = useState("");
  const [mapGeocode, setMapGeocode] = useState(null);
  const [tileFallback, setTileFallback] = useState(false);
  const [selectedTnDistrict, setSelectedTnDistrict] = useState(() => {
    if (viewMode === "state") return "";
    const init = (selectedDistrictName || districtName || "").trim();
    if (init.toLowerCase() === "tamil nadu") return "";
    return init;
  });
  const [tnFeatures, setTnFeatures] = useState(() => getCachedDistrictOverlay() || []);
  const [overlayLoading, setOverlayLoading] = useState(() => !getCachedDistrictOverlay()?.length);
  const [overlayError, setOverlayError] = useState("");

  // Preserve all 38 canonical official Tamil Nadu district boundaries for the map
  // grid so an outdated or partial DB polygon (e.g. a small legacy box) never
  // carves a blank white hole into the state map.
  const effectiveTnFeatures = useMemo(() => {
    if (!Array.isArray(tnFeatures) || !tnFeatures.length) return [];
    return tnFeatures;
  }, [tnFeatures]);

  // Canonical active district name & official boundary feature
  const canonicalActiveDistrict = useMemo(() => {
    const raw = (selectedTnDistrict || selectedDistrictName || districtName || "").trim();
    if (!raw || raw.toLowerCase() === "tamil nadu") return "";
    const found = findTnDistrict(raw);
    return found?.name || raw;
  }, [selectedTnDistrict, selectedDistrictName, districtName]);

  const activeDistrictFeature = useMemo(() => {
    if (!canonicalActiveDistrict || !Array.isArray(effectiveTnFeatures)) return null;
    const lower = canonicalActiveDistrict.toLowerCase();
    return (
      effectiveTnFeatures.find((f) => {
        const dName = (f.properties?.district || f.properties?.name || "").toLowerCase();
        const dCode = (f.properties?.code || f.properties?.dtcode || "").toLowerCase();
        return dName === lower || dCode === lower || lower.includes(dName) || dName.includes(lower);
      }) || null
    );
  }, [canonicalActiveDistrict, effectiveTnFeatures]);

  const selectedDistrictRecord = useMemo(
    () =>
      findMatchingDistrictRecord(effectiveDistricts, {
        id: selectedDistrictId,
        name: canonicalActiveDistrict || selectedDistrictName || districtName,
      }),
    [effectiveDistricts, selectedDistrictId, canonicalActiveDistrict, selectedDistrictName, districtName]
  );

  const authoritativeDistrictGeometry = useMemo(
    () => getDistrictRecordPolygon(selectedDistrictRecord) || activeDistrictFeature?.geometry || null,
    [selectedDistrictRecord, activeDistrictFeature]
  );

  const activeDistrictRing = useMemo(() => {
    if (!authoritativeDistrictGeometry?.coordinates) return null;
    const geom = authoritativeDistrictGeometry;
    if (geom.type === "Polygon") {
      return geom.coordinates[0];
    }
    if (geom.type === "MultiPolygon") {
      let largest = null;
      let maxLen = 0;
      for (const poly of geom.coordinates) {
        if (poly[0] && poly[0].length > maxLen) {
          maxLen = poly[0].length;
          largest = poly[0];
        }
      }
      return largest;
    }
    return null;
  }, [authoritativeDistrictGeometry]);

  // Inject sleek dark vector canvas and district pill label styling globally
  useEffect(() => {
    const styleId = "zonemap-custom-vector-styles";
    if (!document.getElementById(styleId)) {
      const styleEl = document.createElement("style");
      styleEl.id = styleId;
      styleEl.innerHTML = `
        .leaflet-container {
          background-color: #080d19 !important;
        }
        .city-pill-wrapper, .district-badge-container {
          background: transparent !important;
          border: none !important;
        }
        .city-pill {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          transform: translate(-50%, -50%) !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 6px !important;
          white-space: nowrap !important;
          padding: 4px 12px !important;
          border-radius: 9999px !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
          font-size: 11.5px !important;
          font-weight: 700 !important;
          cursor: pointer !important;
          pointer-events: auto !important;
          user-select: none !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45) !important;
          transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease !important;
        }
        .city-pill.is-active {
          background: rgba(16, 185, 129, 0.95) !important;
          color: #ffffff !important;
          border: 1.5px solid #34d399 !important;
          box-shadow: 0 4px 14px rgba(16, 185, 129, 0.45) !important;
        }
        .city-pill.is-available {
          background: rgba(15, 23, 42, 0.94) !important;
          color: #38bdf8 !important;
          border: 1.5px solid #0ea5e9 !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55) !important;
        }
        .city-pill:hover {
          transform: translate(-50%, -50%) scale(1.08) !important;
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.75) !important;
          z-index: 1000 !important;
        }
        .city-pill.is-available:hover {
          background: rgba(14, 165, 233, 0.95) !important;
          color: #ffffff !important;
          border-color: #38bdf8 !important;
        }
        .city-pill-icon {
          font-size: 11px !important;
          line-height: 1 !important;
          display: inline-flex !important;
          align-items: center !important;
        }
        .city-pill-text {
          line-height: 1.2 !important;
          letter-spacing: 0.02em !important;
        }
        .district-name-badge {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          transform: translate(-50%, -50%) !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
          font-size: 10px !important;
          font-weight: 600 !important;
          pointer-events: none !important;
          white-space: nowrap !important;
          text-align: center !important;
          border-radius: 6px !important;
          padding: 2px 7px !important;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6) !important;
        }
        .district-name-badge.default {
          color: #94a3b8 !important;
          background: rgba(15, 23, 42, 0.75) !important;
          border: 1px solid rgba(148, 163, 184, 0.25) !important;
        }
        .district-name-badge.operational {
          color: #6ee7b7 !important;
          font-weight: 700 !important;
          background: rgba(6, 78, 59, 0.88) !important;
          border: 1px solid rgba(52, 211, 153, 0.7) !important;
          box-shadow: 0 0 10px rgba(16, 185, 129, 0.5) !important;
        }
        .district-name-badge.active-selected {
          color: #ffffff !important;
          font-weight: 700 !important;
          background: rgba(5, 150, 105, 0.95) !important;
          border: 1.5px solid #34d399 !important;
          box-shadow: 0 0 14px rgba(16, 185, 129, 0.65) !important;
        }
        .custom-zone-tooltip {
          background: rgba(15, 23, 42, 0.96) !important;
          border: 1px solid #334155 !important;
          border-radius: 8px !important;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6) !important;
          color: #f8fafc !important;
          padding: 6px 10px !important;
        }
        .custom-zone-tooltip::before {
          border-top-color: rgba(15, 23, 42, 0.96) !important;
        }
      `;
      document.head.appendChild(styleEl);
    }
  }, []);

  useEffect(() => {
    if (viewMode === "state") {
      const raw = selectedDistrictName && selectedDistrictName.toLowerCase() !== "tamil nadu" ? selectedDistrictName : "";
      setSelectedTnDistrict(raw);
      return;
    }
    const raw = selectedDistrictName || (districtName && districtName.toLowerCase() !== "tamil nadu" ? districtName : "");
    if (raw) {
      setSelectedTnDistrict(raw);
    }
  }, [selectedDistrictName, districtName, viewMode]);

  const requestOverlay = useCallback((force = false) => {
    let cancelled = false;
    setOverlayLoading(true);
    setOverlayError("");
    loadDistrictOverlay(force)
      .then((features) => {
        if (cancelled) return;
        setTnFeatures(features);
        setOverlayLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setOverlayError(error.message || "Could not load district boundaries");
        setOverlayLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cached = getCachedDistrictOverlay();
    if (cached?.length) {
      setTnFeatures(cached);
      setOverlayLoading(false);
      return undefined;
    }
    return requestOverlay(false);
  }, [requestOverlay]);

  const [layers, setLayers] = useState({
    districts: true,
    zones: true,
    technicians: true,
    customers: true,
    boundary: true,
    ...(layerToggles || {}),
  });

  const parsedPolygon = useMemo(() => parsePolygonProp(polygonCoordinates), [polygonCoordinates]);
  const validation = useMemo(() => validatePolygonGeoJSON(parsedPolygon), [parsedPolygon]);

  const liveOverlap = useMemo(() => {
    if (!editable || !parsedPolygon || viewMode === "state") {
      return {
        hasOverlap: false,
        overlappingZones: [],
        conflictZoneKeys: [],
        conflictNames: "",
        overlapHighlightGeoJSON: null,
        totalOverlapRatio: 0,
        maxOverlapRatio: 0,
      };
    }
    return evaluateZoneOverlap({
      candidatePolygon: parsedPolygon,
      siblingZones: effectiveZones,
      excludeZoneId: selectedZoneId,
    });
  }, [editable, parsedPolygon, viewMode, effectiveZones, selectedZoneId]);

  const conflictZoneKeys = liveOverlap.conflictZoneKeys;

  useEffect(() => {
    if (onValidationChange) onValidationChange(validation);
  }, [validation, onValidationChange]);

  useEffect(() => {
    if (onOverlapChange) onOverlapChange(liveOverlap);
  }, [liveOverlap, onOverlapChange]);

  const updateGeocode = useCallback(
    (lat, lng) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const nearest = (TAMIL_NADU_SUBZONES || []).reduce((best, sz) => {
        const szLat = Number(sz.lat);
        const szLng = Number(sz.lng);
        if (!Number.isFinite(szLat) || !Number.isFinite(szLng)) return best;
        const distance = Math.hypot(lat - szLat, lng - szLng);
        if (distance > 0.15) return best;
        if (!best || distance < best.distance) return { subzone: sz, distance };
        return best;
      }, null);
      const subzone = nearest?.subzone || null;
      const parentDistrict = detectParentDistrict(lat, lng);
      setMapGeocode({
        lat,
        lng,
        label:
          subzone?.name ||
          (parentDistrict?.name ? `${parentDistrict.name} District` : "Tamil Nadu"),
        district: subzone?.district || parentDistrict?.name || canonicalActiveDistrict || "",
        plusCode: subzone?.plus_code || computePlusCode(lat, lng),
        pincode: subzone?.pincode || "",
        adminCode: subzone?.admin_code || "",
      });
    },
    [canonicalActiveDistrict]
  );

  const copyGeocode = useCallback(() => {
    if (!mapGeocode) return;
    const text =
      `Geo Code: ${mapGeocode.lat.toFixed(5)}° N, ${mapGeocode.lng.toFixed(5)}° E | ` +
      `Plus Code: ${mapGeocode.plusCode} | Admin Code: ${mapGeocode.adminCode || "--"} | ` +
      `Zone: ${mapGeocode.label} (${mapGeocode.district}) | Pincode: ${mapGeocode.pincode || "--"}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => setStatus("Geo code copied to clipboard."))
        .catch(() => setStatus(text));
    } else {
      setStatus(text);
    }
  }, [mapGeocode]);

  useEffect(() => {
    if (radiusKm && radiusKm !== radius) setRadius(radiusKm);
  }, [radiusKm]);


  // Center on loaded polygon centroid (only when polygon identity changes, not on every keystroke)
  const polyKey = useMemo(() => {
    if (!parsedPolygon) return "";
    const ring = parsedPolygon.coordinates?.[0] || [];
    return `${ring.length}:${ring[0]?.join(",")}:${ring[Math.floor(ring.length / 2)]?.join(",")}`;
  }, [parsedPolygon]);
  useEffect(() => {
    if (!parsedPolygon) return;
    const ring = parsedPolygon.coordinates[0];
    const c = calculatePolygonCentroid(ring.slice(0, -1));
    if (c && Number.isFinite(c[0])) {
      setCenter(c);
      updateGeocode(c[0], c[1]);
    }
  }, [polyKey, updateGeocode]);

  const onPolygonChangeRef = useRef(onPolygonChange);
  useEffect(() => {
    onPolygonChangeRef.current = onPolygonChange;
  });
  const emitPolygon = useCallback((poly) => {
    if (onPolygonChangeRef.current) {
      onPolygonChangeRef.current(poly ? JSON.stringify(poly, null, 2) : "");
    }
  }, []);

  // ---- map init (once) ----
  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;
    userInteractedRef.current = false;
    didInitialFitRef.current = false;
    const map = L.map(mapRef.current, {
      center: center && Number.isFinite(center[0]) ? center : [10.82, 78.4],
      zoom: 7.4,
      zoomSnap: 0.5,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 45,
      wheelDebounceTime: 30,
      minZoom: 6,
      maxZoom: 18,
      maxBounds: onlyTamilNadu ? TN_MAX_BOUNDS : undefined,
      maxBoundsViscosity: onlyTamilNadu ? 0.4 : undefined,
      zoomControl: true,
      attributionControl: false,
      preferCanvas: true,
    });
    L.control.scale({ position: "bottomleft" }).addTo(map);
    L.control.attribution({ position: "bottomright", prefix: false }).addAttribution('© <a href="https://openstreetmap.org">OSM</a>').addTo(map);
    groups.current = {
      districts: L.layerGroup().addTo(map),
      districtLabels: L.layerGroup().addTo(map),
      zones: L.layerGroup().addTo(map),
      techs: L.layerGroup().addTo(map),
      customers: L.layerGroup().addTo(map),
      boundary: L.layerGroup().addTo(map),
      draft: L.layerGroup().addTo(map),
      center: L.layerGroup().addTo(map),
    };
    leafletMap.current = map;
    mapAliveRef.current = true;

    const markUserInteraction = (event) => {
      if (event?.originalEvent) userInteractedRef.current = true;
    };
    map.on("zoomstart movestart", markUserInteraction);

    // Responsive state fitting function ensuring full Tamil Nadu view fits viewport.
    // Only run the initial fit; never override a user's manual zoom afterwards.
    const fitState = () => {
      if (!mapAliveRef.current || userInteractedRef.current || didInitialFitRef.current) return;
      try {
        map.invalidateSize();
        const sz = map.getSize();
        if (!sz || sz.x <= 10 || sz.y <= 10) return;
        if (onlyTamilNadu) {
          map.fitBounds(TN_BOUNDS, { padding: [15, 15] });
          didInitialFitRef.current = true;
        }
      } catch {
        /* ignore */
      }
    };

    fitState();

    let ro = null;
    if (typeof ResizeObserver !== "undefined" && mapRef.current) {
      ro = new ResizeObserver(() => {
        if (!mapAliveRef.current) return;
        try {
          map.invalidateSize();
        } catch {
          /* ignore */
        }
      });
      ro.observe(mapRef.current);
    }

    const t1 = setTimeout(fitState, 60);
    const t2 = setTimeout(fitState, 180);
    const t3 = setTimeout(fitState, 450);

    return () => {
      mapAliveRef.current = false;
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (ro) ro.disconnect();
      try {
        map.off();
      } catch {
        /* ignore */
      }
      try {
        Object.values(groups.current).forEach((layerGroup) => {
          if (layerGroup) layerGroup.clearLayers();
        });
      } catch {
        /* ignore */
      }
      groups.current = {};
      vertexMarkers.current = [];
      try {
        map._animatingZoom = false;
        if (typeof map.stop === "function") map.stop();
      } catch {
        /* ignore */
      }
      try {
        map.remove();
      } catch {
        /* ignore */
      }
      if (leafletMap.current === map) leafletMap.current = null;
      tileLayerRef.current = null;
    };
  }, [onlyTamilNadu]);

  // Dynamic basemap layer handling (OpenStreetMap by default, vector-only optional)
  useEffect(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;

    if (tileLayerRef.current) {
      try {
        map.removeLayer(tileLayerRef.current);
      } catch {
        /* ignore */
      }
      tileLayerRef.current = null;
    }

    if (basemap === "osm") {
      const layer = tileFallback
        ? L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            maxZoom: 19,
            subdomains: "abcd",
          })
        : L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
          });
      layer.on("tileerror", () => setTileFallback(true));
      layer.addTo(map);
      tileLayerRef.current = layer;
    }
  }, [basemap, tileFallback, onlyTamilNadu]);

  // ---- interactions ----
  const radiusRequestRef = useRef(0);

  const districtCities = useMemo(() => {
    const act = (canonicalActiveDistrict || selectedTnDistrict || selectedDistrictName || districtName || "").trim();
    return act ? getDistrictCities(act) : [];
  }, [canonicalActiveDistrict, selectedTnDistrict, selectedDistrictName, districtName]);

  const districtSubzones = useMemo(() => {
    const act = (canonicalActiveDistrict || selectedTnDistrict || selectedDistrictName || districtName || "").trim();
    return act ? getSubzonesByDistrict(act) : [];
  }, [canonicalActiveDistrict, selectedTnDistrict, selectedDistrictName, districtName]);

  const suggestPlaceAtCoordinate = useCallback(
    (lat, lng) => {
      const districtLabel = canonicalActiveDistrict || districtName || detectParentDistrict(lat, lng)?.name || "";
      let bestSub = null;
      let bestSubDist = Infinity;
      for (const sz of districtSubzones) {
        if (!Number.isFinite(Number(sz.lat)) || !Number.isFinite(Number(sz.lng))) continue;
        const d = Math.hypot(lat - Number(sz.lat), lng - Number(sz.lng));
        if (d < bestSubDist) {
          bestSubDist = d;
          bestSub = sz;
        }
      }
      let bestCity = null;
      let bestCityDist = Infinity;
      for (const c of districtCities) {
        if (!Number.isFinite(Number(c.lat)) || !Number.isFinite(Number(c.lng))) continue;
        const d = Math.hypot(lat - Number(c.lat), lng - Number(c.lng));
        if (d < bestCityDist) {
          bestCityDist = d;
          bestCity = c;
        }
      }

      const useCity = bestCity && bestCityDist < Math.min(bestSubDist, 0.08);
      const useSubzone = !useCity && bestSub && bestSubDist < 0.16;
      const distKm = Math.round((useCity ? bestCityDist : bestSubDist) * 111 * 10) / 10;

      const suggestedCity =
        (useCity && bestCity?.name) ||
        (useSubzone && bestSub?.district) ||
        districtLabel ||
        cityName ||
        "";
      const cleanSubName = useSubzone ? formatCleanCityName(bestSub.name, districtLabel) : "";
      const baseTitle = useCity
        ? bestCity.name
        : cleanSubName || (districtLabel ? `${districtLabel} Sector` : "Service Zone");
      const suggestedCode = useCity
        ? bestCity.code
        : useSubzone
        ? bestSub.id || bestSub.admin_code
        : "";

      return {
        suggestedName: baseTitle,
        suggestedCity,
        suggestedCode: suggestedCode || "",
        pincode: (useSubzone && bestSub?.pincode) || "",
        nearestDistanceKm: Number.isFinite(distKm) ? distKm : null,
      };
    },
    [canonicalActiveDistrict, districtName, cityName, districtSubzones, districtCities]
  );

  const handleRadiusAt = useCallback(
    async (lat, lng, km, hintPlace = null) => {
      const requestedKm = Number(km) || 5;
      const requestId = ++radiusRequestRef.current;
      setStatus(`Calculating ${requestedKm} KM zone…`);

      const payload = {
        lat,
        lng,
        radiusKm: requestedKm,
        districtGeometry: authoritativeDistrictGeometry,
        districtRing: activeDistrictRing,
        requireInsideDistrict: true,
        fallbackToCircle: false,
      };

      let result = null;
      if (isGeometryWorkerSupported()) {
        try {
          result = await runGeometryTask("fitRadius", payload);
        } catch {
          result = null;
        }
      }
      if (!result) result = fitRadiusInDistrict(payload);
      if (requestId !== radiusRequestRef.current) return;

      if (result.outsideDistrict) {
        setStatus(`⚠️ Click inside ${canonicalActiveDistrict || "the district"} boundary to create zone`);
        return;
      }

      setCenter([lat, lng]);

      if (result.polygon) {
        const areaSqKm = result.areaSqKm || estimatePolygonAreaSqKm(result.polygon);
        emitPolygon(result.polygon);

        const localSuggestion = suggestPlaceAtCoordinate(lat, lng);
        const suggestedName = hintPlace?.name || localSuggestion.suggestedName;
        const suggestedCity = hintPlace?.city || localSuggestion.suggestedCity;
        const suggestedCode = hintPlace?.code || localSuggestion.suggestedCode;

        if (mapCallbacksRef.current?.onCitySelect) {
          mapCallbacksRef.current.onCitySelect({
            name: suggestedName,
            fullName: suggestedName,
            city: suggestedCity,
            code: suggestedCode,
            zoneCode: suggestedCode,
            pincode: hintPlace?.pincode || localSuggestion.pincode,
            lat,
            lng,
            radiusKm: requestedKm,
            areaSqKm,
            cutToDistrict: result.cutToDistrict,
            isAutoClick: true,
          });
        }

        setStatus(
          `${suggestedName} • ${requestedKm} km (${areaSqKm} km²${
            result.cutToDistrict ? ", bordered to district" : ""
          })`
        );

        // Optional precision reverse lookup when user clicked far from listed presets
        if (
          !hintPlace?.skipReverseGeocode &&
          (localSuggestion.nearestDistanceKm === null || localSuggestion.nearestDistanceKm > 2.5) &&
          typeof fetch === "function"
        ) {
          fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
              lat
            )}&lon=${encodeURIComponent(lng)}&zoom=14&addressdetails=1`
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((rev) => {
              if (!rev || requestId !== radiusRequestRef.current) return;
              const addr = rev.address || {};
              const resolvedPlace =
                addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city_district || rev.name;
              if (!resolvedPlace) return;
              if (mapCallbacksRef.current?.onCitySelect) {
                mapCallbacksRef.current.onCitySelect({
                  name: resolvedPlace,
                  fullName: rev.display_name || resolvedPlace,
                  city: addr.town || addr.city || suggestedCity,
                  code: suggestedCode,
                  zoneCode: suggestedCode,
                  pincode: addr.postcode || "",
                  lat,
                  lng,
                  radiusKm: requestedKm,
                  areaSqKm,
                  cutToDistrict: result.cutToDistrict,
                  isAutoClick: true,
                });
              }
            })
            .catch(() => {});
        }
        return;
      }

      emitPolygon(null);
      setStatus(
        `⚠️ Could not place a zone here. Click inside ${canonicalActiveDistrict || "the district"} and retry.`
      );
    },
    [authoritativeDistrictGeometry, activeDistrictRing, emitPolygon, canonicalActiveDistrict, suggestPlaceAtCoordinate]
  );

  const mapCallbacksRef = useRef({});
  useEffect(() => {
    mapCallbacksRef.current = {
      onSelectDistrict,
      onCitySelect,
      onSelectSubzone,
      selectZone,
      emitPolygon,
      handleRadiusAt,
    };
  });

  const districtClickStateRef = useRef({});
  useEffect(() => {
    districtClickStateRef.current = {
      editable,
      drawMode,
      mode,
      allowRadiusSelect,
      radius,
      radiusKm,
      authoritativeDistrictGeometry,
      activeDistrictRing,
      canonicalActiveDistrict,
    };
  });

  // Jump to a newly selected city preset. Do not recenter when only the
  // radius, polygon, or zone data changes — that would fight manual zooming.
  const cityViewKeyRef = useRef("");
  useEffect(() => {
    const activeCity = (selectedCityName || cityName || "").trim();
    if (!activeCity) {
      cityViewKeyRef.current = "";
      return;
    }
    const key = activeCity.split("(")[0].trim().toLowerCase();
    const matchedCity = presetCities.find((city) => {
      const name = String(city.name || "").toLowerCase().trim();
      return name && (key === name || key.includes(name) || name.includes(key));
    });
    const hit = matchedCity
      ? [Number(matchedCity.lat), Number(matchedCity.lng)]
      : CITY_LOOKUP[key];

    if (hit && Number.isFinite(hit[0]) && Number.isFinite(hit[1])) {
      const cityChanged = cityViewKeyRef.current !== key;
      cityViewKeyRef.current = key;
      if (!cityChanged) return;
      // Avoid recentering away from a click/drawn polygon when autofill updates form city
      if (parsedPolygon) return;

      setCenter(hit);
      if (leafletMap.current && mapAliveRef.current) {
        leafletMap.current.setView(hit, 12, { animate: true });
      }
      if (editable && mode === "radius") {
        const rad = radius || radiusKm || 5;
        handleRadiusAt(hit[0], hit[1], rad);
      }
    }
  }, [cityName, selectedCityName, presetCities, editable, mode, parsedPolygon, radius, radiusKm, handleRadiusAt]);

  const [locationQuery, setLocationQuery] = useState("");
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [remoteSearchResults, setRemoteSearchResults] = useState([]);
  const [remoteSearchLoading, setRemoteSearchLoading] = useState(false);
  const searchAbortRef = useRef(null);

  const localSearchOptions = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const entries = [];
    const seen = new Set();

    for (const sz of districtSubzones) {
      const cleanName = formatCleanCityName(sz.name, canonicalActiveDistrict);
      const key = `sz:${sz.name}`;
      if (seen.has(key)) continue;
      const searchable = `${sz.name} ${cleanName} ${sz.pincode || ""} ${sz.type || ""}`.toLowerCase();
      if (!q || searchable.includes(q)) {
        seen.add(key);
        entries.push({
          key,
          kind: "subzone",
          label: cleanName || sz.name,
          fullName: sz.name,
          subtitle: [sz.pincode, sz.type].filter(Boolean).join(" • ") || `${sz.radius_km || 5} km hub`,
          city: sz.district || canonicalActiveDistrict,
          code: sz.id || sz.admin_code || "",
          pincode: sz.pincode || "",
          radiusKm: sz.radius_km || 5,
          lat: Number(sz.lat),
          lng: Number(sz.lng),
        });
      }
    }

    for (const c of districtCities) {
      const key = `city:${c.name}`;
      if (seen.has(key)) continue;
      const searchable = `${c.name} ${c.code || ""} ${c.district || ""}`.toLowerCase();
      if (!q || searchable.includes(q)) {
        seen.add(key);
        entries.push({
          key,
          kind: "city",
          label: c.name,
          fullName: c.name,
          subtitle: `${c.code || "Town"} • ${c.district || canonicalActiveDistrict}`,
          city: c.name,
          code: c.code || "",
          radiusKm: radius || radiusKm || 5,
          lat: Number(c.lat),
          lng: Number(c.lng),
        });
      }
    }

    return entries.slice(0, 24);
  }, [locationQuery, districtSubzones, districtCities, canonicalActiveDistrict, radius, radiusKm]);

  const handleDistrictPlaceSearch = useCallback(async () => {
    const query = locationQuery.trim();
    if (!query || query.length < 2 || !canonicalActiveDistrict) return;
    if (searchAbortRef.current) searchAbortRef.current.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setRemoteSearchLoading(true);
    setLocationMenuOpen(true);
    try {
      const bbox = authoritativeDistrictGeometry ? bboxOfPolygon(authoritativeDistrictGeometry) : null;
      const viewboxParam = bbox ? `&viewbox=${bbox[0]},${bbox[3]},${bbox[2]},${bbox[1]}&bounded=1` : "";
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8${viewboxParam}&q=${encodeURIComponent(
        `${query}, ${canonicalActiveDistrict}, Tamil Nadu, India`
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error("Location lookup unavailable");
      const items = await res.json();
      const insideDistrict = (Array.isArray(items) ? items : [])
        .map((item, idx) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          if (authoritativeDistrictGeometry && !isPointInGeometry([lng, lat], authoritativeDistrictGeometry)) {
            return null;
          }
          const shortTitle =
            item.name ||
            item.address?.suburb ||
            item.address?.town ||
            item.address?.village ||
            item.address?.city ||
            item.display_name?.split(",")[0] ||
            query;
          return {
            key: `osm:${item.place_id || idx}`,
            kind: "osm",
            label: shortTitle,
            fullName: item.display_name || shortTitle,
            subtitle: [item.address?.postcode, item.type || "Location inside district"].filter(Boolean).join(" • "),
            city: item.address?.town || item.address?.city || item.address?.county || canonicalActiveDistrict,
            code: "",
            pincode: item.address?.postcode || "",
            radiusKm: radius || radiusKm || 5,
            lat,
            lng,
          };
        })
        .filter(Boolean);
      setRemoteSearchResults(insideDistrict);
      if (!insideDistrict.length && localSearchOptions.length === 0) {
        setStatus(`No locations found inside ${canonicalActiveDistrict} for "${query}"`);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setRemoteSearchResults([]);
      }
    } finally {
      setRemoteSearchLoading(false);
    }
  }, [locationQuery, canonicalActiveDistrict, authoritativeDistrictGeometry, radius, radiusKm, localSearchOptions.length]);

  const handleSelectSearchEntry = useCallback(
    async (entry) => {
      if (!entry || !Number.isFinite(entry.lat) || !Number.isFinite(entry.lng)) return;
      setLocationMenuOpen(false);
      setLocationQuery(entry.label);
      if (leafletMap.current && mapAliveRef.current) {
        leafletMap.current.setView([entry.lat, entry.lng], 12, { animate: true });
      }
      const targetRadius = entry.radiusKm || radius || radiusKm || 5;
      await handleRadiusAt(entry.lat, entry.lng, targetRadius, {
        name: entry.label,
        city: entry.city || canonicalActiveDistrict,
        code: entry.code || "",
        pincode: entry.pincode || "",
        skipReverseGeocode: true,
      });
    },
    [radius, radiusKm, handleRadiusAt, canonicalActiveDistrict]
  );

  useEffect(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;
    const onClick = (e) => {
      if (!editable) return;
      const { lat, lng } = e.latlng;
      updateGeocode(lat, lng);
      if (drawMode) {
        const clamped = clampPointToDistrictGeometry(
          [lng, lat],
          authoritativeDistrictGeometry,
          activeDistrictRing
        );
        setDraftPoints((prev) => [...prev, [clamped.lngLat[1], clamped.lngLat[0]]]);
        if (clamped.snapped) {
          setStatus(`📍 Snapped to ${canonicalActiveDistrict} border (boundary constrained)`);
        }
      } else {
        handleRadiusAt(lat, lng, radius);
      }
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [editable, drawMode, radius, handleRadiusAt, authoritativeDistrictGeometry, activeDistrictRing, canonicalActiveDistrict, updateGeocode]);

  // ---- render layers ----
  useEffect(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;
    map.invalidateSize();
    const g = groups.current;
    [g.boundary, g.draft, g.center, g.zones, g.techs, g.customers].forEach(
      (lg) => lg && lg.clearLayers()
    );
    vertexMarkers.current = [];
    const bounds = L.latLngBounds([]);

    // boundary (editable polygon)
    if (layers.boundary && parsedPolygon) {
      try {
        const previewAreaSqKm = estimatePolygonAreaSqKm(parsedPolygon);
        const layer = L.geoJSON(parsedPolygon, {
          style: {
            color: validation.valid ? draftZoneColor.border : "#DC2626",
            weight: 3.5,
            fillColor: validation.valid ? draftZoneColor.fill : "#FCA5A5",
            fillOpacity: validation.valid ? 0.42 : 0.45,
            dashArray: null,
          },
        });
        layer.bindTooltip(
          `📍 <b>${districtName || cityName || "New Zone Coverage"}</b>${
            previewAreaSqKm ? ` · ${previewAreaSqKm} km²` : ""
          }<br/>${validation.reason}`,
          { sticky: true }
        );
        layer.addTo(g.boundary);
        if (layer.getBounds().isValid()) bounds.extend(layer.getBounds());
        if (liveOverlap.hasOverlap && liveOverlap.overlapHighlightGeoJSON) {
          try {
            const overlapLayer = L.geoJSON(liveOverlap.overlapHighlightGeoJSON, {
              interactive: false,
              style: {
                color: "#c084fc",
                weight: 2,
                fillColor: "#a855f7",
                fillOpacity: 0.14,
                dashArray: "5,4",
              },
            });
            overlapLayer.addTo(g.boundary);
          } catch {
            /* ignore */
          }
        }
        // draggable vertex markers in draw mode — strictly stay inside district boundary
        if (editable && drawMode) {
          const ring = parsedPolygon.coordinates[0].slice(0, -1); // [lng,lat]
          ring.forEach(([lng, lat], idx) => {
            const m = L.marker([lat, lng], { draggable: true, icon: vertexIcon(false) });
            m.on("dragend", () => {
              const p = m.getLatLng();
              const clamped = clampPointToDistrictGeometry(
                [p.lng, p.lat],
                authoritativeDistrictGeometry,
                activeDistrictRing
              );
              const next = parsedPolygon.coordinates[0].map((pt, i) =>
                i === idx ? clamped.lngLat : pt
              );
              if (idx === 0) next[next.length - 1] = clamped.lngLat;
              const rawUpdated = { type: "Polygon", coordinates: [next, ...parsedPolygon.coordinates.slice(1)] };
              const clippedUpdated = authoritativeDistrictGeometry
                ? clipPolygonToDistrict(rawUpdated, authoritativeDistrictGeometry, clamped.lngLat) || rawUpdated
                : rawUpdated;
              mapCallbacksRef.current.emitPolygon(clippedUpdated);
              if (clamped.snapped) {
                setStatus(`📍 Border clamped strictly inside ${canonicalActiveDistrict || "district"}`);
              }
            });
            m.addTo(g.boundary);
            vertexMarkers.current.push(m);
          });
        }
      } catch { /* ignore */ }
    }

    // draft polyline while drawing
    if (editable && drawMode && draftPoints.length) {
      const line = L.polyline(draftPoints, { color: "#008080", weight: 2, dashArray: "4,4" }).addTo(g.draft);
      draftPoints.forEach(([lat, lng], i) => {
        L.marker([lat, lng], { icon: vertexIcon(i === draftPoints.length - 1) }).addTo(g.draft);
      });
      if (draftPoints.length >= 3) {
        L.polygon([...draftPoints, draftPoints[0]], { color: "#008080", weight: 1, fillOpacity: 0.06, dashArray: "4,4" }).addTo(g.draft);
      }
      bounds.extend(line.getBounds());
    }

    // center pin (only show in editable radius mode when a center point is defined)
    if (center && Number.isFinite(center[0]) && editable && mode === "radius") {
      L.marker(center, { icon: centerIcon(`${center[0].toFixed(4)}, ${center[1].toFixed(4)}`), interactive: false, zIndexOffset: 500 }).addTo(g.center);
    }

    // zones inside the district or all zones
    if (layers.zones) {
      const zonesToRender = cappedZones;

      const conflictKeys = new Set(conflictZoneKeys.map(String));
      const activeDistrictSubzones = canonicalActiveDistrict
        ? getSubzonesByDistrict(canonicalActiveDistrict)
        : [];

      zonesToRender.forEach((z, idx) => {
        if (!z?.polygon?.coordinates) return;
        const zoneKey = String(getZoneId(z) || z.name || "");
        const isShared = conflictKeys.has(zoneKey);
        const sel = selectedZoneId && String(getZoneId(z)) === String(selectedZoneId);
        const isActive = z.active !== false;
        const colorPair =
          zoneColorAssignments.get(zoneKey) ||
          ZONE_COLOR_PALETTE[hashZoneKey(zoneKey || idx) % ZONE_COLOR_PALETTE.length];
        const strokeColor = sel ? "#ffffff" : isActive ? colorPair.border : "#64748b";
        const fillColor = isActive ? colorPair.fill : "#475569";
        try {
          const layer = L.geoJSON(z.polygon, {
            style: {
              color: strokeColor,
              weight: sel ? 3.5 : isShared ? 3.0 : 2.2,
              fillColor: fillColor,
              fillOpacity: sel ? 0.55 : isShared ? 0.36 : isActive ? 0.38 : 0.15,
              dashArray: isShared ? "6,3" : isActive ? null : "3,3",
            },
          });
          layer.bindTooltip(
            `<div style="font-family:inherit;font-size:12px;padding:3px 5px;">` +
            `<div style="font-weight:700;color:${colorPair.fill};">📍 ${z.name || "Zone"} ${z.zoneCode ? `(${z.zoneCode})` : ""}</div>` +
            `<div style="font-size:10px;color:#94a3b8;margin-top:2px;">${
              isShared ? "✓ Shared coverage area (Overlap allowed)" : isActive ? "Active Service Zone 🟢" : "Inactive ⚪"
            }</div>` +
            `</div>`,
            { sticky: true, className: "custom-zone-tooltip" }
          );
          layer.on("click", (e) => {
            const callbacks = mapCallbacksRef.current;
            if (!callbacks.selectZone) return;
            L.DomEvent.stopPropagation(e);
            callbacks.selectZone(z);
          });
          layer.addTo(g.zones);

          // Add centered label pill for existing custom zones inside this district
          if (canonicalActiveDistrict && z.polygon?.coordinates?.[0]) {
            const zCity = (z.city || z.district || "").toLowerCase();
            const actLower = (canonicalActiveDistrict || "").toLowerCase();
            const isMatch = zCity && actLower && (zCity === actLower || actLower.includes(zCity) || zCity.includes(actLower));
            if (isMatch) {
              const subzones = activeDistrictSubzones;
              const cleanZoneName = formatCleanCityName(z.name || "Zone", canonicalActiveDistrict);
              const isCoveredBySubzone = subzones.some((sz) => {
                const szClean = formatCleanCityName(sz.name, canonicalActiveDistrict).toLowerCase();
                const zNameLower = (z.name || "").toLowerCase();
                const szNameLower = (sz.name || "").toLowerCase();
                return zNameLower.includes(szClean) || szClean.includes(zNameLower) || zNameLower.includes(szNameLower) || szNameLower.includes(zNameLower);
              });
              if (!isCoveredBySubzone) {
                const centroid = calculatePolygonCentroid(z.polygon.coordinates[0]);
                if (centroid && Array.isArray(centroid) && Number.isFinite(centroid[0])) {
                  const labelHtml = `
                    <div class="city-pill is-active">
                      <span class="city-pill-icon">✓</span>
                      <span class="city-pill-text">${cleanZoneName}</span>
                    </div>
                  `;
                  const zoneIcon = L.divIcon({
                    className: "city-pill-wrapper",
                    html: labelHtml,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                  });
                  L.marker([centroid[0], centroid[1]], { icon: zoneIcon, interactive: false, zIndexOffset: 450 }).addTo(g.zones);
                }
              }
            }
          }
        } catch { /* ignore */ }
      });

      // Render official sub-zone / city pins for the active district (e.g. Tiruppur)
      if (canonicalActiveDistrict) {
        try {
          const subzones = activeDistrictSubzones;
          subzones.forEach((sz) => {
            if (!Number.isFinite(sz.lat) || !Number.isFinite(sz.lng)) return;
            const cleanCity = formatCleanCityName(sz.name, canonicalActiveDistrict);
            const alreadyCreated = effectiveZones.some((z) => {
              const zName = (z.name || "").toLowerCase();
              const szName = (sz.name || "").toLowerCase();
              const cName = cleanCity.toLowerCase();
              return zName.includes(szName) || szName.includes(zName) || zName.includes(cName);
            });
            const pillHtml = `
              <div class="city-pill ${alreadyCreated ? "is-active" : "is-available"}">
                <span class="city-pill-icon">${alreadyCreated ? "✓" : "📍"}</span>
                <span class="city-pill-text">${cleanCity}</span>
              </div>
            `;
            const icon = L.divIcon({
              className: "city-pill-wrapper",
              html: pillHtml,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            });
            const m = L.marker([sz.lat, sz.lng], { icon, zIndexOffset: 550 });
            m.bindTooltip(
              `<div style="font-family:inherit;font-size:12px;line-height:1.35;padding:3px 5px;">` +
              `<div style="font-weight:700;color:#0ea5e9;">${cleanCity}</div>` +
              (sz.name && sz.name !== cleanCity ? `<div style="font-size:10px;color:#cbd5e1;">${sz.name}</div>` : "") +
              (sz.type ? `<div style="font-size:10px;color:#94a3b8;margin-top:2px;">${sz.type}</div>` : "") +
              `<div style="font-size:10px;font-weight:600;margin-top:3px;color:${alreadyCreated ? "#34d399" : "#38bdf8"};">` +
              `${alreadyCreated ? "✓ Operational Zone Active" : "Click to select & configure radius"}</div>` +
              `</div>`,
              { sticky: true, className: "custom-zone-tooltip" }
            );
            m.on("click", (e) => {
              L.DomEvent.stopPropagation(e);
              const callbacks = mapCallbacksRef.current;
              if (callbacks.onSelectSubzone) {
                if (leafletMap.current && mapAliveRef.current) {
                  leafletMap.current.setView([sz.lat, sz.lng], 12);
                }
                callbacks.onSelectSubzone(sz);
                return;
              }
              callbacks.handleRadiusAt(sz.lat, sz.lng, sz.radius_km || radiusKm || 5);
              if (callbacks.onCitySelect) {
                callbacks.onCitySelect({
                  name: cleanCity,
                  fullName: sz.name,
                  city: sz.district || canonicalActiveDistrict,
                  code: sz.id || sz.admin_code,
                  zoneCode: sz.id || sz.admin_code,
                  lat: sz.lat,
                  lng: sz.lng,
                });
              }
            });
            m.addTo(g.zones);
          });
        } catch { /* ignore */ }
      }
    }

    // technicians
    if (layers.technicians && Array.isArray(technicians)) {
      technicians.slice(0, 300).forEach((t) => {
        const coords = t?.location?.coordinates;
        if (!Array.isArray(coords) || !Number.isFinite(coords[1])) return;
        const [lng, lat] = coords;
        const online = t?.availability?.isOnline === true;
        const label = t?.userId?.fname || t?.fname || "Tech";
        L.marker([lat, lng], { icon: techIcon(online, label) })
          .bindPopup(`<b>${label} ${t?.userId?.lname || t?.lname || ""}</b><br/>${online ? "ONLINE 🟢" : "OFFLINE ⚪"}<br/>${t?.userId?.mobileNumber || t?.mobileNumber || ""}`)
          .addTo(g.techs);
      });
    }

    // customers
    if (layers.customers && Array.isArray(customers)) {
      customers.slice(0, 500).forEach((c) => {
        const lat = c?.lat ?? c?.latitude ?? c?.location?.coordinates?.[1];
        const lng = c?.lng ?? c?.longitude ?? c?.location?.coordinates?.[0];
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        L.marker([lat, lng], { icon: customerIcon() })
          .bindTooltip(`${c?.name || "Customer"}`, { direction: "top", offset: [0, -6] })
          .addTo(g.customers);
      });
    }
  }, [parsedPolygon, validation.valid, validation.reason, liveOverlap, effectiveZones, cappedZones, zoneColorAssignments, draftZoneColor, authoritativeDistrictGeometry, activeDistrictRing, technicians, customers, layers, center, cityName, districtName, selectedZoneId, editable, drawMode, draftPoints, mode, radiusKm, canonicalActiveDistrict, conflictZoneKeys]);

  // ---- district overlay (single FeatureCollection layer) ----
  useEffect(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;
    const g = groups.current;
    if (!g?.districts || !g?.districtLabels) return;

    g.districts.clearLayers();
    g.districtLabels.clearLayers();

    if (!layers.districts || !Array.isArray(effectiveTnFeatures) || !effectiveTnFeatures.length) return;

    const districtConflictSet = new Set();
    (conflictDistrictNames || []).forEach((name) => {
      districtConflictSet.add(String(name).toLowerCase());
      const canonical = findTnDistrict(name);
      if (canonical?.name) districtConflictSet.add(canonical.name.toLowerCase());
    });

    const visualFor = (feature) => {
      const distName = feature.properties?.district || feature.properties?.name || "";
      const distCode = feature.properties?.code || feature.properties?.dtcode || "";
      const lowerName = distName.toLowerCase();

      const isCurrentSelected =
        Boolean(selectedTnDistrict && selectedTnDistrict.toLowerCase() === lowerName) ||
        Boolean(selectedDistrictName && selectedDistrictName.toLowerCase() === lowerName) ||
        Boolean(canonicalActiveDistrict && canonicalActiveDistrict.toLowerCase() === lowerName) ||
        Boolean(
          selectedDistrictId &&
            effectiveDistricts.some(
              (d) =>
                String(d._id || d.id) === String(selectedDistrictId) &&
                (normalizeDistrictKey(d.name) === lowerName || normalizeDistrictKey(d.city) === lowerName)
            )
        );

      const backendMatch = findMatchingDistrictRecord(effectiveDistricts, {
        name: distName,
        code: distCode,
      });
      const boundaryAccuracy = backendMatch ? inspectDistrictBoundaryAccuracy(backendMatch) : null;
      const isPartialCoverage = Boolean(boundaryAccuracy?.checked && boundaryAccuracy.needsSync);
      const isOperational = Boolean(
        backendMatch && backendMatch.active !== false && backendMatch.isActive !== false
      );
      const isConflict =
        districtConflictSet.has(lowerName) ||
        (distCode && districtConflictSet.has(String(distCode).toLowerCase()));

      return {
        distName,
        distCode,
        lowerName,
        backendMatch,
        boundaryAccuracy,
        isPartialCoverage,
        isCurrentSelected,
        isOperational,
        isConflict,
        fillColor: isConflict
          ? "#ef4444"
          : isPartialCoverage
          ? "#0f5132"
          : isCurrentSelected || isOperational
          ? "#064e3b"
          : "#13253b",
        strokeColor: isConflict
          ? "#ef4444"
          : isPartialCoverage
          ? "#f59e0b"
          : isCurrentSelected
          ? "#34d399"
          : isOperational
          ? "#10b981"
          : "rgba(56, 189, 248, 0.45)",
        fillOpacity: isConflict ? 0.38 : isPartialCoverage ? 0.34 : isCurrentSelected ? 0.48 : isOperational ? 0.38 : 0.65,
        weight: isConflict ? 3.5 : isCurrentSelected ? 3.0 : isPartialCoverage ? 2.4 : isOperational ? 2.0 : 1.4,
      };
    };

    const layer = L.geoJSON(
      { type: "FeatureCollection", features: effectiveTnFeatures.filter((f) => f?.geometry?.coordinates) },
      {
        style: (feature) => {
          const visual = visualFor(feature);
          return {
            color: visual.strokeColor,
            weight: visual.weight,
            fillColor: visual.fillColor,
            fillOpacity: visual.fillOpacity,
            dashArray: visual.isConflict ? "7,4" : visual.isPartialCoverage ? "6,4" : null,
            opacity: visual.isConflict || visual.isCurrentSelected ? 1.0 : 0.95,
          };
        },
        onEachFeature: (feature, geoLayer) => {
          const visual = visualFor(feature);
          const {
            distName,
            distCode,
            backendMatch,
            boundaryAccuracy,
            isPartialCoverage,
            isCurrentSelected,
            isOperational,
            isConflict,
          } = visual;
          const centerCoord =
            feature.properties?.center ||
            (feature.properties?.lat && feature.properties?.lng
              ? [feature.properties.lat, feature.properties.lng]
              : null) ||
            (geoLayer.getBounds && geoLayer.getBounds().isValid()
              ? [geoLayer.getBounds().getCenter().lat, geoLayer.getBounds().getCenter().lng]
              : null);

          const tooltipHtml = `
            <div style="font-family: inherit; font-size: 12px; line-height: 1.35; padding: 3px 5px;">
              <div style="font-weight: 700; color: #f8fafc; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <span>📍 ${distName}</span>
                ${distCode ? `<span style="font-size: 10px; background: #1e293b; color: #94a3b8; padding: 1px 6px; border-radius: 4px; font-weight: 600;">${distCode}</span>` : ""}
              </div>
              <div style="font-size: 11px; margin-top: 3px; font-weight: 600; color: ${isConflict ? "#fca5a5" : isPartialCoverage ? "#fbbf24" : isCurrentSelected ? "#22d3ee" : isOperational ? "#34d399" : "#94a3b8"};">
                ${isConflict ? "⚠️ Overlaps the boundary being created" : isPartialCoverage ? `⚠️ Stored coverage is only ${boundaryAccuracy.coveragePercent}% of official district` : isCurrentSelected ? "🎯 Active Selected District" : isOperational ? "✓ Service Enabled" : "✕ Service Disabled"}
              </div>
              <div style="font-size: 10px; color: #38bdf8; margin-top: 3px;">
                ${isPartialCoverage ? "Use Sync Official TN Boundaries to restore full district coverage" : "Click to focus district & inspect sub-zones"}
              </div>
            </div>
          `;

          if (isPartialCoverage && boundaryAccuracy?.storedGeometry) {
            try {
              L.geoJSON(boundaryAccuracy.storedGeometry, {
                interactive: false,
                style: {
                  color: "#fbbf24",
                  weight: 2,
                  fillColor: "#f59e0b",
                  fillOpacity: 0.25,
                  dashArray: "4,3",
                },
              }).addTo(g.districts);
            } catch {
              /* ignore invalid legacy box overlay */
            }
          }

          const isViewingThisDistrictDetail =
            canonicalActiveDistrict && canonicalActiveDistrict.toLowerCase() === visual.lowerName;
          if (
            !isViewingThisDistrictDetail &&
            centerCoord &&
            Array.isArray(centerCoord) &&
            centerCoord.length === 2 &&
            Number.isFinite(centerCoord[0])
          ) {
            const labelHtml = isConflict
              ? `<div class="district-name-badge default"><span>⚠️ ${distName}</span></div>`
              : isPartialCoverage
              ? `<div class="district-name-badge operational"><span>🟠 ${distName} (${boundaryAccuracy.coveragePercent}%)</span></div>`
              : isCurrentSelected
              ? `<div class="district-name-badge active-selected"><span>📍 ${distName}</span></div>`
              : isOperational
              ? `<div class="district-name-badge operational"><span>🟢 ${distName}</span></div>`
              : `<div class="district-name-badge default"><span>${distName}</span></div>`;
            const labelIcon = L.divIcon({
              className: "district-badge-container",
              html: labelHtml,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            });
            L.marker([centerCoord[0], centerCoord[1]], {
              icon: labelIcon,
              interactive: false,
              zIndexOffset: isCurrentSelected ? 1000 : isOperational ? 500 : 100,
            }).addTo(g.districtLabels);
          }

          const parts = typeof geoLayer.getLayers === "function" ? geoLayer.getLayers() : [geoLayer];
          parts.forEach((part) => {
            part.bindTooltip(tooltipHtml, {
              sticky: true,
              direction: "top",
              offset: [0, -6],
              className: "custom-zone-tooltip",
            });

            part.on({
              mouseover: () => {
                if (isConflict) {
                  part.setStyle({
                    weight: 4.5,
                    color: "#ef4444",
                    fillColor: "#dc2626",
                    fillOpacity: 0.55,
                  });
                  if (part.bringToFront) part.bringToFront();
                  return;
                }
                if (!isCurrentSelected) {
                  part.setStyle({
                    weight: 2.6,
                    color: "#34d399",
                    fillColor: isOperational ? "#059669" : "#10b981",
                    fillOpacity: 0.75,
                  });
                  if (part.bringToFront) part.bringToFront();
                }
              },
              mouseout: () => {
                if (!isCurrentSelected || isConflict) {
                  part.setStyle({
                    color: visual.strokeColor,
                    weight: visual.weight,
                    fillColor: visual.fillColor,
                    fillOpacity: visual.fillOpacity,
                    dashArray: visual.isConflict ? "7,4" : visual.isPartialCoverage ? "6,4" : null,
                    opacity: isConflict ? 1.0 : 0.95,
                  });
                }
              },
              click: (e) => {
                L.DomEvent.stopPropagation(e);
                setSelectedTnDistrict(distName);
                setStatus(`Focused on ${distName} • Full Tamil Nadu Operations Grid`);

                if (geoLayer.getBounds && geoLayer.getBounds().isValid()) {
                  map.fitBounds(geoLayer.getBounds(), { padding: [35, 35], maxZoom: 13 });
                }

                const payload = backendMatch || {
                  _id: null,
                  name: distName,
                  city: distName,
                  code: distCode,
                  polygon: feature.geometry,
                  geometry: feature.geometry,
                  active: isOperational,
                  isActive: isOperational,
                };

                const callbacks = mapCallbacksRef.current;
                if (callbacks.onSelectDistrict) callbacks.onSelectDistrict(payload);

                if (centerCoord) {
                  setCenter(centerCoord);
                  if (!callbacks.onSelectDistrict && callbacks.onCitySelect) {
                    callbacks.onCitySelect({
                      name: distName,
                      code: distCode,
                      lat: centerCoord[0],
                      lng: centerCoord[1],
                    });
                  }
                }

                const state = districtClickStateRef.current;
                if (!state.editable) return;

                if (state.drawMode) {
                  const { lat, lng } = e.latlng;
                  const clamped = clampPointToDistrictGeometry(
                    [lng, lat],
                    state.authoritativeDistrictGeometry,
                    state.activeDistrictRing
                  );
                  setDraftPoints((prev) => [...prev, [clamped.lngLat[1], clamped.lngLat[0]]]);
                  if (clamped.snapped) {
                    setStatus(
                      `📍 Snapped to ${state.canonicalActiveDistrict || distName} border (boundary constrained)`
                    );
                  }
                } else if (state.mode === "radius" || state.allowRadiusSelect) {
                  callbacks.handleRadiusAt(e.latlng.lat, e.latlng.lng, state.radius || state.radiusKm || 5);
                } else {
                  callbacks.emitPolygon(feature.geometry);
                }
              },
            });
          });
        },
      }
    );

    layer.addTo(g.districts);
  }, [
    layers.districts,
    effectiveTnFeatures,
    selectedTnDistrict,
    selectedDistrictName,
    selectedDistrictId,
    effectiveDistricts,
    canonicalActiveDistrict,
    conflictDistrictNames,
  ]);

  const fitTamilNadu = useCallback(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;
    map.invalidateSize();
    try {
      map.fitBounds(TN_BOUNDS, { padding: [15, 15] });
    } catch {
      /* ignore */
    }
    setSelectedTnDistrict("");
    setStatus("Tamil Nadu Operational Overview — All 38 Revenue Districts");
  }, []);

  const handleFocusDistrict = useCallback(
    (targetName) => {
      const map = leafletMap.current;
      if (!map || !mapAliveRef.current) return;
      const active = (targetName || canonicalActiveDistrict || selectedTnDistrict || districtName || "").trim();
      if (!active || active.toLowerCase() === "tamil nadu") {
        fitTamilNadu();
        return;
      }
      const feat = (effectiveTnFeatures || []).find((f) => {
        const dName = (f.properties?.district || f.properties?.name || "").toLowerCase();
        const dCode = (f.properties?.code || f.properties?.dtcode || "").toLowerCase();
        const aLower = active.toLowerCase();
        return dName === aLower || dCode === aLower || aLower.includes(dName) || dName.includes(aLower);
      });
      if (feat) {
        try {
          const b = L.geoJSON(feat).getBounds();
          if (b.isValid()) {
            map.fitBounds(b, { padding: [35, 35], maxZoom: 13 });
            setStatus(`Focused on ${active} • Boundary & Micro-Zones`);
          }
        } catch {
          /* ignore */
        }
      }
    },
    [canonicalActiveDistrict, selectedTnDistrict, districtName, effectiveTnFeatures, fitTamilNadu]
  );

  const fitAll = useCallback(() => {
    const map = leafletMap.current;
    if (!map || !mapAliveRef.current) return;
    const g = groups.current;
    const b = L.latLngBounds([]);
    [g.boundary, g.zones].forEach((lg) => {
      lg &&
        lg.eachLayer((l) => {
          if (l.getBounds && l.getBounds().isValid()) b.extend(l.getBounds());
        });
    });
    if (b.isValid()) map.fitBounds(b, { padding: [35, 35], maxZoom: 13 });
    else fitTamilNadu();
  }, [fitTamilNadu]);

  const handleSelectDistrictByName = useCallback(
    (distName) => {
      if (!distName) {
        fitTamilNadu();
        return;
      }
      const feat = effectiveTnFeatures.find((f) => {
        const n = f.properties?.district || f.properties?.name;
        return n?.toLowerCase() === distName.toLowerCase();
      });
      const d = TAMIL_NADU_DISTRICTS.find((x) => x.name.toLowerCase() === distName.toLowerCase());
      const boundary = feat?.geometry || null;
      const lat = feat?.properties?.center?.[0] || d?.center?.[0] || d?.lat || 11.1085;
      const lng = feat?.properties?.center?.[1] || d?.center?.[1] || d?.lng || 77.3411;

      setCenter([lat, lng]);
      setSelectedTnDistrict(distName);
      if (leafletMap.current && mapAliveRef.current) {
        if (feat) {
          try {
            const temp = L.geoJSON(feat);
            leafletMap.current.fitBounds(temp.getBounds(), { padding: [25, 25], maxZoom: 13 });
          } catch {
            leafletMap.current.setView([lat, lng], 10, { animate: true });
          }
        } else {
          leafletMap.current.setView([lat, lng], 10, { animate: true });
        }
      }
      if (boundary && editable && !drawMode && mode !== "radius" && !allowRadiusSelect) {
        emitPolygon(boundary);
      }
      const backendMatch = findMatchingDistrictRecord(effectiveDistricts, {
        name: distName,
        code: d?.code || "",
      });
      if (onSelectDistrict) {
        onSelectDistrict(
          backendMatch || {
            _id: null,
            name: distName,
            city: distName,
            code: d?.code || "",
            polygon: boundary,
            geometry: boundary,
          }
        );
      }
      if (onCitySelect && d) onCitySelect({ name: d.name, code: d.code, lat, lng });
      setStatus(`Selected ${distName} — Official Survey of India Boundary`);
    },
    [fitTamilNadu, effectiveTnFeatures, editable, drawMode, emitPolygon, effectiveDistricts, onSelectDistrict, onCitySelect]
  );

  // ---- toolbar actions ----
  const applyRadius = (km) => {
    setRadius(km);
    if (onRadiusChange) onRadiusChange(km);
    if (!editable || drawMode || !center || !Number.isFinite(center[0])) return;
    handleRadiusAt(center[0], center[1], km);
  };

  const finishDraft = () => {
    if (draftPoints.length < 3) {
      setStatus("Add at least 3 points, then Finish.");
      return;
    }
    const ring = [...draftPoints.map(([lat, lng]) => [lng, lat]), [draftPoints[0][1], draftPoints[0][0]]];

    let polygon = { type: "Polygon", coordinates: [ring] };
    let cutToDistrict = false;

    if (authoritativeDistrictGeometry?.coordinates) {
      try {
        const geom = authoritativeDistrictGeometry;
        const districtInput = geom.type === "MultiPolygon" ? geom.coordinates : [geom.coordinates];
        const clipped = polygonClipping.intersection(districtInput, [[[...ring]]]);
        if (clipped && clipped.length > 0) {
          const rawGeo = multiPolygonToGeoJSON(clipped);
          const bestPoly = pickLargestPolygonPart(rawGeo, [draftPoints[0][1], draftPoints[0][0]]) || rawGeo;
          if (bestPoly) {
            polygon = microInsetPolygonInsideDistrict(bestPoly, authoritativeDistrictGeometry);
            cutToDistrict = true;
          }
        }
      } catch (err) {
        console.warn("polygonClipping finishDraft error:", err);
      }
    }

    const areaSqKm = estimatePolygonAreaSqKm(polygon);
    emitPolygon(polygon);
    setDraftPoints([]);
    const ringCoords = polygon.coordinates?.[0] || ring;
    const centroid = calculatePolygonCentroid(ringCoords.slice(0, -1));
    if (centroid && Number.isFinite(centroid[0])) {
      setCenter(centroid);
      const localSuggestion = suggestPlaceAtCoordinate(centroid[0], centroid[1]);
      if (mapCallbacksRef.current?.onCitySelect) {
        mapCallbacksRef.current.onCitySelect({
          name: localSuggestion.suggestedName,
          fullName: localSuggestion.suggestedName,
          city: localSuggestion.suggestedCity,
          code: localSuggestion.suggestedCode,
          zoneCode: localSuggestion.suggestedCode,
          lat: centroid[0],
          lng: centroid[1],
          areaSqKm,
          cutToDistrict,
          isAutoClick: true,
        });
      }
    }
    setStatus(
      `Polygon ready: ${ringCoords.length - 1} vertices • ${areaSqKm} km²${
        cutToDistrict ? " (fitted inside district border)" : ""
      }.`
    );
  };

  const showTb = showToolbar && !readOnly ? true : showToolbar && mode === "view";

  return (
    <VStack spacing={2} align="stretch" w="100%" h="100%" flex="1" overflow="hidden">
      {showTb && (
        <Flex
          align="center"
          justify="space-between"
          bg="rgba(15, 23, 42, 0.95)"
          px={3.5}
          py={2}
          borderRadius="10px"
          border="1px solid"
          borderColor="rgba(6, 182, 212, 0.25)"
          boxShadow="0 4px 14px rgba(0,0,0,0.35)"
          gap={2.5}
          flexWrap="wrap"
        >
          {/* Searchable Location Search inside Active District */}
          {canonicalActiveDistrict && showSearch && (
            <Box position="relative" flex={{ base: "1 1 100%", md: "1 1 280px" }} maxW="360px">
              <HStack spacing={1.5}>
                <InputGroup size="sm">
                  <InputLeftElement pointerEvents="none">
                    <Icon as={MdSearch} color="cyan.400" boxSize={4} />
                  </InputLeftElement>
                  <Input
                    bg="#1e293b"
                    borderRadius="8px"
                    borderColor="cyan.500"
                    color="white"
                    fontWeight="600"
                    fontSize="xs"
                    placeholder={`Search location, pincode in ${canonicalActiveDistrict}...`}
                    value={locationQuery}
                    onFocus={() => setLocationMenuOpen(true)}
                    onBlur={() => setTimeout(() => setLocationMenuOpen(false), 180)}
                    onChange={(e) => {
                      setLocationQuery(e.target.value);
                      setLocationMenuOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (localSearchOptions.length === 1 && remoteSearchResults.length === 0) {
                          handleSelectSearchEntry(localSearchOptions[0]);
                        } else {
                          handleDistrictPlaceSearch();
                        }
                      } else if (e.key === "Escape") {
                        setLocationMenuOpen(false);
                      }
                    }}
                    _placeholder={{ color: "gray.400" }}
                    _focus={{ borderColor: "cyan.400", boxShadow: "0 0 0 1px #06b6d4" }}
                  />
                  {locationQuery && (
                    <InputRightElement>
                      <IconButton
                        size="xs"
                        variant="ghost"
                        colorScheme="cyan"
                        aria-label="Clear search"
                        icon={<MdClear />}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setLocationQuery("");
                          setRemoteSearchResults([]);
                        }}
                      />
                    </InputRightElement>
                  )}
                </InputGroup>
                <Button
                  size="sm"
                  colorScheme="cyan"
                  variant="solid"
                  px={3}
                  fontSize="xs"
                  fontWeight="700"
                  isLoading={remoteSearchLoading}
                  isDisabled={!locationQuery.trim()}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleDistrictPlaceSearch();
                  }}
                >
                  Find
                </Button>
              </HStack>

              {locationMenuOpen && (localSearchOptions.length > 0 || remoteSearchResults.length > 0 || remoteSearchLoading) && (
                <Box
                  position="absolute"
                  top="calc(100% + 4px)"
                  left={0}
                  right={0}
                  bg="#0f172a"
                  border="1px solid"
                  borderColor="cyan.600"
                  borderRadius="10px"
                  boxShadow="0 12px 28px rgba(0,0,0,0.55)"
                  maxH="270px"
                  overflowY="auto"
                  zIndex={1500}
                  py={1}
                >
                  {remoteSearchResults.length > 0 && (
                    <>
                      <Text px={3} py={1} fontSize="10px" fontWeight="700" color="cyan.300" textTransform="uppercase">
                        Map Places Inside {canonicalActiveDistrict}
                      </Text>
                      {remoteSearchResults.map((entry) => (
                        <Box
                          key={entry.key}
                          px={3}
                          py={1.5}
                          cursor="pointer"
                          _hover={{ bg: "rgba(6, 182, 212, 0.2)" }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSearchEntry(entry);
                          }}
                        >
                          <Text fontSize="xs" fontWeight="700" color="white" isTruncated>
                            📍 {entry.label}
                          </Text>
                          <Text fontSize="10px" color="gray.400" isTruncated>
                            {entry.subtitle}
                          </Text>
                        </Box>
                      ))}
                    </>
                  )}
                  {localSearchOptions.length > 0 && (
                    <>
                      <Text px={3} py={1} fontSize="10px" fontWeight="700" color="teal.300" textTransform="uppercase">
                        {canonicalActiveDistrict} Towns &amp; Hubs ({localSearchOptions.length})
                      </Text>
                      {localSearchOptions.map((entry) => (
                        <Box
                          key={entry.key}
                          px={3}
                          py={1.5}
                          cursor="pointer"
                          _hover={{ bg: "rgba(20, 184, 166, 0.2)" }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSearchEntry(entry);
                          }}
                        >
                          <Text fontSize="xs" fontWeight="700" color="white" isTruncated>
                            {entry.kind === "city" ? "🏙️" : "⚡"} {entry.label}
                          </Text>
                          <Text fontSize="10px" color="gray.400" isTruncated>
                            {entry.subtitle}
                          </Text>
                        </Box>
                      ))}
                    </>
                  )}
                </Box>
              )}
            </Box>
          )}

          {/* District Switcher (Only shown when navigation controls are enabled) */}
          {showNavControls && (
            <HStack spacing={1.5} flex={{ base: "1 1 100%", md: "0 0 200px" }} maxW="230px">
              <Select aria-label="Jump to district"
                size="sm"
                w="100%"
                bg="#1e293b"
                borderRadius="8px"
                borderColor="teal.500"
                fontWeight="600"
                color="gray.200"
                value={selectedTnDistrict || ""}
                placeholder={
                  Array.isArray(districts) && districts.length > 0
                    ? `District (${districtOptions.length})...`
                    : "District (38)..."
                }
                onChange={(e) => handleSelectDistrictByName(e.target.value)}
                _focus={{ borderColor: "cyan.400", boxShadow: "0 0 0 1px #06b6d4" }}
              >
                {districtOptions.map((d) => (
                  <option key={d.name} value={d.name} style={{ background: "#0f172a", color: "#f8fafc" }}>
                    📍 {d.name} ({d.code || "TN"})
                  </option>
                ))}
              </Select>
              {selectedTnDistrict && (
                <IconButton
                  size="xs"
                  icon={<MdClear />}
                  variant="ghost"
                  colorScheme="cyan"
                  aria-label="Clear selection"
                  title="Reset to Full Tamil Nadu Map"
                  onClick={fitTamilNadu}
                />
              )}
            </HStack>
          )}

          {/* Controls: Focus District & Radius Kilometres */}
          <HStack spacing={2} flexWrap="wrap" align="center">
            {parentDistrictActive === false && (
              <Badge colorScheme="orange" variant="subtle" borderRadius="6px" px={2} py={1} fontSize="10px" fontWeight="700">
                ⚠ Parent district disabled — enable it to draw or edit zones
              </Badge>
            )}

            {Boolean(canonicalActiveDistrict || selectedTnDistrict || districtName) && (
              <Button
                size="xs"
                variant="outline"
                colorScheme="cyan"
                leftIcon={<MdGpsFixed />}
                onClick={() => handleFocusDistrict(canonicalActiveDistrict || selectedTnDistrict || districtName)}
                title={`Focus on ${canonicalActiveDistrict || selectedTnDistrict || districtName}`}
              >
                🎯 Focus {(canonicalActiveDistrict || selectedTnDistrict || districtName).split(" ")[0]}
              </Button>
            )}

            {editable && (
              <>
                {showDrawTools && (
                  <ButtonGroup size="xs" isAttached variant="outline" colorScheme="teal">
                    <Button
                      variant={!drawMode ? "solid" : "outline"}
                      colorScheme="teal"
                      onClick={() => {
                        setDrawMode(false);
                        setDraftPoints([]);
                      }}
                    >
                      ⭕ Radius
                    </Button>
                    <Button
                      variant={drawMode ? "solid" : "outline"}
                      colorScheme="teal"
                      onClick={() => setDrawMode(true)}
                    >
                      ✏️ Draw
                    </Button>
                  </ButtonGroup>
                )}

                {editable && liveOverlap.hasOverlap && (
                  <Tooltip
                    label={`Shares area with ${liveOverlap.conflictNames}. Overlapping zones inside the same district are allowed.`}
                    hasArrow
                  >
                    <Badge colorScheme="purple" variant="solid" px={2.5} py={1} borderRadius="6px" fontSize="11px" fontWeight="700">
                      ✓ Shared with {liveOverlap.overlappingZones.length} Zone{liveOverlap.overlappingZones.length > 1 ? "s" : ""} (Allowed)
                    </Badge>
                  </Tooltip>
                )}

                {editable && parsedPolygon && (
                  <Badge colorScheme="blue" variant="subtle" px={2} py={1} borderRadius="6px" fontSize="10px" fontWeight="700">
                    📐 {estimatePolygonAreaSqKm(parsedPolygon)} km²
                  </Badge>
                )}

                {/* Radius Kilometres Selection */}
                {(!drawMode || !showDrawTools) && allowRadiusSelect && (
                  <HStack spacing={1.5} align="center" flexWrap="wrap">
                    <Badge
                      colorScheme="teal"
                      variant="solid"
                      px={2}
                      py={1}
                      borderRadius="6px"
                      fontSize="11px"
                      fontWeight="700"
                      letterSpacing="0.3px"
                    >
                      ⭕ Radius: {radius || radiusKm || 5} km
                    </Badge>
                    <ButtonGroup size="xs" isAttached variant="outline" colorScheme="cyan">
                      {[3, 5, 8, 10, 15, 20].map((km) => (
                        <Button
                          key={km}
                          variant={(radius || radiusKm || 5) === km ? "solid" : "outline"}
                          colorScheme="cyan"
                          fontWeight="700"
                          px={2}
                          onClick={() => applyRadius(km)}
                        >
                          {km} km
                        </Button>
                      ))}
                    </ButtonGroup>
                  </HStack>
                )}

                {drawMode && (
                  <HStack spacing={1.5}>
                    <Button
                      size="xs"
                      colorScheme="green"
                      onClick={finishDraft}
                      isDisabled={draftPoints.length < 3}
                    >
                      Finish ({draftPoints.length})
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      colorScheme="red"
                      onClick={() => {
                        setDrawMode(false);
                        setDraftPoints([]);
                      }}
                    >
                      Cancel
                    </Button>
                  </HStack>
                )}

                {!drawMode && parsedPolygon && (
                  <Button
                    size="xs"
                    variant="ghost"
                    colorScheme="red"
                    onClick={() => {
                      emitPolygon(null);
                      setStatus("Boundary cleared.");
                    }}
                  >
                    Clear
                  </Button>
                )}
              </>
            )}
          </HStack>
        </Flex>
      )}

      {/* Big Dark Leaflet Canvas */}
      <Box
        ref={mapRef}
        h={height === "100%" ? "100%" : height}
        flex="1"
        w="100%"
        minH={height === "100%" ? "0" : "420px"}
        borderRadius="10px"
        border="1px solid"
        borderColor="rgba(6, 182, 212, 0.3)"
        overflow="hidden"
        boxShadow="md"
        position="relative"
        bg="#0b111e"
        style={{
          backgroundColor: "#0b111e",
          backgroundImage:
            "radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px), radial-gradient(rgba(6, 182, 212, 0.05) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          backgroundPosition: "0 0, 16px 16px",
        }}
      >
        {(overlayLoading || overlayError) && (
          <Flex
            position="absolute"
            inset={0}
            zIndex={500}
            align="center"
            justify="center"
            bg="rgba(2, 6, 23, 0.55)"
            pointerEvents="none"
          >
            <VStack
              spacing={2}
              bg="rgba(15, 23, 42, 0.96)"
              border="1px solid"
              borderColor="rgba(6, 182, 212, 0.35)"
              borderRadius="10px"
              px={4}
              py={3}
              boxShadow="0 8px 24px rgba(0,0,0,0.45)"
              pointerEvents="auto"
            >
              {overlayError ? (
                <>
                  <Text fontSize="xs" fontWeight="700" color="red.600" textAlign="center">
                    {overlayError}
                  </Text>
                  <Button size="xs" colorScheme="cyan" onClick={() => requestOverlay(true)}>
                    Retry
                  </Button>
                </>
              ) : (
                <>
                  <Skeleton h="16px" w="160px" borderRadius="4px" />
                </>
              )}
            </VStack>
          </Flex>
        )}

        {mapGeocode && (
          <Box
            position="absolute"
            left="10px"
            bottom="10px"
            zIndex={450}
            maxW="calc(100% - 20px)"
            bg="rgba(2, 6, 23, 0.92)"
            border="1px solid"
            borderColor="rgba(6, 182, 212, 0.45)"
            borderRadius="10px"
            px={3}
            py={2}
            boxShadow="0 6px 18px rgba(0,0,0,0.4)"
          >
            <HStack spacing={2} align="flex-start">
              <Icon as={MdLocationOn} color="cyan.700" boxSize={4} mt="1px" />
              <Box minW={0}>
                <HStack spacing={2} flexWrap="wrap">
                  <Text fontSize="11px" fontWeight="800" color="cyan.200" noOfLines={1}>
                    {mapGeocode.label}
                  </Text>
                  <Badge colorScheme="cyan" variant="subtle" fontSize="9px" borderRadius="4px">
                    {mapGeocode.plusCode}
                  </Badge>
                </HStack>
                <Text fontSize="10px" color="gray.300" mt="1px">
                  {mapGeocode.lat.toFixed(5)}° N, {mapGeocode.lng.toFixed(5)}° E
                  {mapGeocode.pincode ? ` • PIN ${mapGeocode.pincode}` : ""}
                  {mapGeocode.adminCode ? ` • ${mapGeocode.adminCode}` : ""}
                </Text>
              </Box>
              <IconButton
                size="xs"
                variant="ghost"
                colorScheme="cyan"
                icon={<MdContentCopy />}
                aria-label="Copy geo code"
                title="Copy geo code"
                onClick={copyGeocode}
              />
            </HStack>
          </Box>
        )}
      </Box>

      {/* Clean Status Strip */}
      <Flex
        align="center"
        justify="space-between"
        px={3}
        py={1.5}
        borderRadius="8px"
        fontSize="xs"
        bg="rgba(15, 23, 42, 0.95)"
        border="1px solid"
        borderColor="rgba(255, 255, 255, 0.08)"
        color="gray.300"
        flexWrap="wrap"
        gap={2}
      >
        <HStack spacing={2}>
          <Icon as={MdLocationOn} color="teal.600" />
          <Text fontWeight="700" color="cyan.700">
            {selectedTnDistrict && selectedTnDistrict.toLowerCase() !== "tamil nadu"
              ? `📍 ${selectedTnDistrict} • Tamil Nadu Operational Service Grid`
              : "Tamil Nadu Operational Service Grid (All 38 Districts)"}
          </Text>
          <Text color="gray.500" fontSize="11px">
            {selectedTnDistrict && selectedTnDistrict.toLowerCase() !== "tamil nadu"
              ? "• Full state grid active • Survey of India Boundary Ready"
              : drawMode
              ? `• Click map to place boundary points (${draftPoints.length} added)`
              : "• Click any district or zone on map to inspect"}
          </Text>
        </HStack>
        {status && (
          <Text color="teal.600" fontSize="11px" fontWeight="600">
            {status}
          </Text>
        )}
      </Flex>
    </VStack>
  );
}

export { TAMIL_NADU_CITIES, CITY_LOOKUP, generateCircularGeoJSON, calculatePolygonCentroid };
