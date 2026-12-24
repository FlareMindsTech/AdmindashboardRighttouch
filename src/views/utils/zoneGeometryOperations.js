import polygonClipping from "polygon-clipping";
import {
  bboxOfPolygon,
  bboxesIntersect,
  clipPolygonAgainstZones,
  estimatePolygonAreaSqKm,
  geometryArea,
  getZoneId,
  getZonePolygon,
  isPointInRing,
  multiPolygonToGeoJSON,
  pickLargestPolygonPart,
  toMultiPolygonCoordinates,
} from "./zoneGeometry";

const isPointInDistrictMulti = (pt, districtMulti) => {
  if (!Array.isArray(districtMulti) || districtMulti.length === 0) return true;
  for (const rings of districtMulti) {
    if (!Array.isArray(rings) || rings.length === 0) continue;
    if (!isPointInRing(pt, rings[0])) continue;
    let inHole = false;
    for (let h = 1; h < rings.length; h++) {
      if (isPointInRing(pt, rings[h])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
};

const minDistanceToDistrictEdge = (pt, districtMulti) => {
  if (!Array.isArray(districtMulti)) return Infinity;
  let bestSq = Infinity;
  for (const rings of districtMulti) {
    for (const ring of rings || []) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i];
        const b = ring[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const lenSq = dx * dx + dy * dy;
        const t =
          lenSq > 0
            ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq))
            : 0;
        const px = a[0] + t * dx;
        const py = a[1] + t * dy;
        const dSq = (pt[0] - px) ** 2 + (pt[1] - py) ** 2;
        if (dSq < bestSq) bestSq = dSq;
      }
    }
  }
  return Math.sqrt(bestSq);
};

/**
 * Ensures every clipped polygon vertex sits safely inside the parent district
 * geometry so IEEE-754 float rounding from polygonClipping.intersection never
 * trips strict server-side vertex containment checks (~22 cm tolerance).
 */
export const microInsetPolygonInsideDistrict = (
  polygon,
  districtGeometry,
  insetDeg = 3e-6
) => {
  if (!polygon || !districtGeometry) return polygon;
  const districtMulti = toMultiPolygonCoordinates(districtGeometry);
  if (!districtMulti) return polygon;

  const nudgeRing = (ring) => {
    if (!Array.isArray(ring) || ring.length < 4) return ring;
    const pts = ring.slice(0, -1);
    const n = pts.length;
    const cx = pts.reduce((s, p) => s + p[0], 0) / n;
    const cy = pts.reduce((s, p) => s + p[1], 0) / n;

    const updated = pts.map((pt, idx) => {
      const strictlyInside = isPointInDistrictMulti(pt, districtMulti);
      const distToEdge = minDistanceToDistrictEdge(pt, districtMulti);
      if (strictlyInside && distToEdge >= insetDeg * 0.5) {
        return pt;
      }

      const prev = pts[(idx - 1 + n) % n];
      const next = pts[(idx + 1) % n];
      const chordMid = [(prev[0] + next[0]) / 2, (prev[1] + next[1]) / 2];

      // Try inward directions (toward neighbor chord midpoint first, then centroid)
      const dirs = [
        [chordMid[0] - pt[0], chordMid[1] - pt[1]],
        [cx - pt[0], cy - pt[1]],
        [prev[0] - pt[0], prev[1] - pt[1]],
        [next[0] - pt[0], next[1] - pt[1]],
      ];

      const scales = [insetDeg, insetDeg * 2.5, insetDeg * 6, insetDeg * 12];
      for (const [vx, vy] of dirs) {
        const mag = Math.hypot(vx, vy);
        if (mag <= 1e-12) continue;
        const ux = vx / mag;
        const uy = vy / mag;
        for (const step of scales) {
          const cand = [pt[0] + ux * step, pt[1] + uy * step];
          if (isPointInDistrictMulti(cand, districtMulti)) {
            return cand;
          }
        }
      }
      return pt;
    });

    updated.push([updated[0][0], updated[0][1]]);
    return updated;
  };

  let nudged = polygon;
  if (polygon.type === "Polygon" && Array.isArray(polygon.coordinates)) {
    nudged = {
      type: "Polygon",
      coordinates: polygon.coordinates.map(nudgeRing),
    };
  } else if (polygon.type === "MultiPolygon" && Array.isArray(polygon.coordinates)) {
    nudged = {
      type: "MultiPolygon",
      coordinates: polygon.coordinates.map((part) => part.map(nudgeRing)),
    };
  }

  // On concave district borders, inward nudging can push a connecting chord across
  // a neighbor concave vertex. If any part escaped districtMulti, re-clip cleanly
  // back inside the district boundary while keeping non-escaping convex insets intact.
  try {
    const nudgedMulti = toMultiPolygonCoordinates(nudged);
    if (nudgedMulti && polygonClipping.difference(nudgedMulti, districtMulti).length > 0) {
      const reclipped = polygonClipping.intersection(districtMulti, nudgedMulti);
      const safeGeo =
        nudged.type === "Polygon"
          ? pickLargestPolygonPart(multiPolygonToGeoJSON(reclipped))
          : multiPolygonToGeoJSON(reclipped);
      if (safeGeo) return safeGeo;
    }
  } catch {
    /* keep nudged polygon if difference/intersection fails on degenerate input */
  }
  return nudged;
};

export const serializeZonesForGeometry = (zones = []) =>
  (Array.isArray(zones) ? zones : [])
    .map((zone) => {
      const polygon = getZonePolygon(zone);
      if (!polygon) return null;
      return {
        id: getZoneId(zone),
        name: zone.name || zone.zoneCode || "Zone",
        zoneCode: zone.zoneCode || "",
        polygon,
      };
    })
    .filter(Boolean);

export const generateCirclePolygon = (lat, lng, radiusKm = 10, numPoints = 48) => {
  const points = [];
  const kmInDegLat = 1 / 110.574;
  const kmInDegLng = 1 / (111.32 * Math.cos((lat * Math.PI) / 180));

  for (let i = 0; i < numPoints; i += 1) {
    const angle = (i * 360) / numPoints;
    const rad = (angle * Math.PI) / 180;
    const pLat = lat + radiusKm * kmInDegLat * Math.sin(rad);
    const pLng = lng + radiusKm * kmInDegLng * Math.cos(rad);
    points.push([parseFloat(pLng.toFixed(6)), parseFloat(pLat.toFixed(6))]);
  }
  if (points.length > 0) points.push([points[0][0], points[0][1]]);

  return { type: "Polygon", coordinates: [points] };
};

const pickDistrictPiece = (clipped, lng, lat) => {
  if (!clipped?.length) return null;
  if (clipped.length === 1) return clipped[0];
  for (const poly of clipped) {
    if (poly?.[0] && isPointInRing([lng, lat], poly[0])) return poly;
  }
  return clipped[0];
};

export const buildRadiusCandidate = ({
  lat,
  lng,
  radiusKm = 5,
  districtGeometry = null,
  districtRing = null,
  requireInsideDistrict = true,
  fallbackToCircle = false,
}) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { outsideDistrict: true, invalidPoint: true };
  }

  const districtMulti = toMultiPolygonCoordinates(districtGeometry);
  const pointOutsideDistrict = districtMulti
    ? !isPointInDistrictMulti([lng, lat], districtMulti)
    : districtRing && districtRing.length >= 3 && !isPointInRing([lng, lat], districtRing);

  if (requireInsideDistrict && pointOutsideDistrict) {
    return { outsideDistrict: true };
  }

  const baseCircle = generateCirclePolygon(lat, lng, radiusKm, 64);
  let circle = baseCircle;
  let cutToDistrict = false;

  if (districtMulti) {
    try {
      const clipped = polygonClipping.intersection(districtMulti, [baseCircle.coordinates]);
      const bestPoly = pickDistrictPiece(clipped, lng, lat);
      if (bestPoly) {
        circle = microInsetPolygonInsideDistrict(
          { type: "Polygon", coordinates: bestPoly },
          districtGeometry
        );
        cutToDistrict = true;
      } else if (!fallbackToCircle) {
        return { outsideDistrict: true };
      }
    } catch {
      circle = baseCircle;
      cutToDistrict = false;
    }
  }

  // Zone-to-zone overlap is allowed inside a district. Only the district
  // boundary clips a zone; sibling zones are never subtracted here.
  return {
    polygon: circle,
    adjusted: cutToDistrict,
    overlappingZones: [],
    blockers: [],
    compatible: true,
    failed: false,
    circle,
    cutToDistrict,
    requestedRadiusKm: radiusKm,
    radiusKm,
    areaSqKm: estimatePolygonAreaSqKm(circle),
  };
};

export const clipPolygonToDistrict = (polygon, districtGeometry, preferPoint = null) => {
  const polyMulti = toMultiPolygonCoordinates(polygon);
  const districtMulti = toMultiPolygonCoordinates(districtGeometry);
  if (!polyMulti || !districtMulti) return polygon;
  try {
    const clipped = polygonClipping.intersection(districtMulti, polyMulti);
    if (!clipped || !clipped.length) return null;
    const rawGeo = multiPolygonToGeoJSON(clipped);
    const chosen = pickLargestPolygonPart(rawGeo, preferPoint) || rawGeo;
    return microInsetPolygonInsideDistrict(chosen, districtGeometry);
  } catch {
    return polygon;
  }
};

export const fitRadiusInDistrict = ({
  lat,
  lng,
  radiusKm = 5,
  districtGeometry = null,
  districtRing = null,
  requireInsideDistrict = true,
  fallbackToCircle = false,
}) => {
  const requestedKm = Number(radiusKm) || 5;
  const primary = buildRadiusCandidate({
    lat,
    lng,
    districtGeometry,
    districtRing,
    requireInsideDistrict,
    fallbackToCircle,
    radiusKm: requestedKm,
  });

  if (primary.outsideDistrict) return primary;

  return {
    ...primary,
    requestedRadiusKm: requestedKm,
    conflictKeys: [],
    conflictNames: "",
    radiusKm: requestedKm,
    reduced: false,
  };
};

const MIN_ZONE_OVERLAP_AREA = 1e-10;

export const evaluateZoneOverlap = ({
  candidatePolygon,
  siblingZones = [],
  excludeZoneId = null,
}) => {
  const empty = {
    hasOverlap: false,
    overlappingZones: [],
    conflictZoneKeys: [],
    conflictNames: "",
    overlapHighlightGeoJSON: null,
    totalOverlapRatio: 0,
    maxOverlapRatio: 0,
  };

  const candMulti = toMultiPolygonCoordinates(candidatePolygon);
  if (!candMulti) return empty;
  const candArea = geometryArea(candidatePolygon);
  if (!(candArea > 0)) return empty;
  const candBbox = bboxOfPolygon(candidatePolygon);

  const overlappingZones = [];
  const conflictZoneKeys = [];
  const overlapPolys = [];
  let maxOverlapRatio = 0;

  for (const zone of siblingZones || []) {
    if (!zone || zone.active === false) continue;
    const zId = getZoneId(zone);
    if (excludeZoneId && zId && String(zId) === String(excludeZoneId)) continue;
    const zPoly = getZonePolygon(zone);
    const zMulti = toMultiPolygonCoordinates(zPoly);
    if (!zMulti) continue;
    const zBbox = bboxOfPolygon(zPoly);
    if (candBbox && zBbox && !bboxesIntersect(candBbox, zBbox)) continue;

    let intersection = [];
    try {
      intersection = polygonClipping.intersection(candMulti, zMulti);
    } catch {
      continue;
    }
    if (!intersection?.length) continue;

    const overlapArea = geometryArea({ type: "MultiPolygon", coordinates: intersection });
    if (overlapArea <= MIN_ZONE_OVERLAP_AREA) continue;

    const overlapRatio = Math.min(1, overlapArea / candArea);
    if (overlapRatio > maxOverlapRatio) maxOverlapRatio = overlapRatio;
    overlapPolys.push(...intersection);

    const key = String(zId || zone.zoneCode || zone.name || "");
    if (key) conflictZoneKeys.push(key);
    overlappingZones.push({
      id: zId || key,
      name: zone.name || zone.zoneCode || "Zone",
      zoneCode: zone.zoneCode || "",
      overlapArea,
      overlapRatio,
      overlapPercent: Math.round(overlapRatio * 100),
    });
  }

  if (overlappingZones.length === 0) return empty;

  let totalOverlapRatio = maxOverlapRatio;
  let overlapHighlightGeoJSON = null;
  try {
    const unionOverlap =
      overlapPolys.length === 1
        ? overlapPolys
        : overlapPolys.reduce((acc, part) => polygonClipping.union(acc, [part]), [overlapPolys[0]]);
    overlapHighlightGeoJSON = multiPolygonToGeoJSON(unionOverlap);
    if (overlapHighlightGeoJSON) {
      totalOverlapRatio = Math.min(1, geometryArea(overlapHighlightGeoJSON) / candArea);
    }
  } catch {
    overlapHighlightGeoJSON = multiPolygonToGeoJSON(overlapPolys);
  }

  return {
    hasOverlap: true,
    overlappingZones: overlappingZones.sort((a, b) => b.overlapRatio - a.overlapRatio),
    conflictZoneKeys,
    conflictNames: overlappingZones.map((z) => z.name).join(", "),
    overlapHighlightGeoJSON,
    totalOverlapRatio,
    maxOverlapRatio,
  };
};

export const trimZoneOverlaps = ({
  candidatePolygon,
  siblingZones = [],
  districtGeometry = null,
  excludeZoneId = null,
  preferPoint = null,
}) => {
  const activeSiblings = (siblingZones || []).filter((z) => z && z.active !== false);
  const clipped = clipPolygonAgainstZones(candidatePolygon, activeSiblings, {
    excludeZoneId,
    preferPoint,
  });

  if (!clipped.polygon) {
    return {
      polygon: null,
      trimmed: true,
      empty: true,
      overlappingZones: clipped.overlappingZones || [],
      reason: "Existing zones already cover 100% of this area. Pick an open spot or smaller radius.",
    };
  }

  let finalPoly = pickLargestPolygonPart(clipped.polygon, preferPoint) || clipped.polygon;
  if (districtGeometry) {
    finalPoly = microInsetPolygonInsideDistrict(finalPoly, districtGeometry);
  }

  return {
    polygon: finalPoly,
    trimmed: Boolean(clipped.adjusted),
    empty: false,
    overlappingZones: clipped.overlappingZones || [],
    reason: "",
  };
};
