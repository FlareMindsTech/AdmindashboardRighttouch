import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Badge,
  Box,
  Flex,
  HStack,
  VStack,
  Text,
  Heading,
  Button,
  Input,
  Select,
  FormControl,
  FormLabel,
  Switch,
  Icon,
  Grid,
} from "@chakra-ui/react";
import { useAppToast } from "components/feedback";
import {
  MdMap,
  MdArrowBack,
  MdCheckCircle,
  MdContentCut,
  MdWarning,
  MdErrorOutline,
  MdClear,
} from "react-icons/md";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAppSelector } from "store/hooks";
import { selectIsOwner, selectUser } from "store/slices/authSlice";
import { getAdminAssignedDistrictIds } from "config/accessPolicy";
import ZoneMap from "components/Map/ZoneMap";
import {
  findTnDistrict,
  getTnDistrictBoundary,
  calculatePolygonCentroid,
} from "data/tamilNaduLocations";
import {
  createZone,
  updateZone,
  getZoneById,
  getAllZones,
  getAllDistricts,
  syncOfficialDistrictBoundaries,
} from "views/utils/axiosInstance";
import {
  evaluateZoneOverlap,
  fitRadiusInDistrict,
  trimZoneOverlaps,
} from "views/utils/zoneGeometryOperations";
import {
  assignDistinctZoneColors,
  estimatePolygonAreaSqKm,
  getZoneId,
  pickNextDistinctZoneColor,
} from "views/utils/zoneGeometry";
import {
  autoFitPolygonInsideDistrict,
  getDistrictBoundaryGeometry,
  getDistrictLabel,
  inspectDistrictBoundaryAccuracy,
  inspectZoneContainment,
  parseGeozoneApiError,
} from "views/utils/geozonePolicy";

import { getErrorMessage } from "errors/normalizeError";
const BRAND = "#008080";
const BRAND_HOVER = "#006666";

export default function CreateZonePage({ isEditing: isEditingProp }) {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const toast = useAppToast();
  const isOwner = useAppSelector(selectIsOwner);
  const authUser = useAppSelector(selectUser);

  const isEditing = Boolean(isEditingProp || routeId);
  const zoneId = routeId || searchParams.get("id");
  const presetDistrictId = searchParams.get("districtId") || "";

  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [districts, setDistricts] = useState([]);
  const [existingZones, setExistingZones] = useState([]);

  // Form State
  const [formData, setFormData] = useState({
    operationalCityId: presetDistrictId,
    name: "",
    city: "",
    zoneCode: "",
    description: "",
    active: true,
    serviceMode: "INHERIT",
    polygonCoordinates: "",
  });
  const [liveZoneOverlap, setLiveZoneOverlap] = useState(null);

  const zoneFitRequestRef = useRef(0);
  const manualEditsRef = useRef({ name: false, zoneCode: false, city: false });

  // Load existing districts and zones
  useEffect(() => {
    let isMounted = true;
    const fetchPrerequisites = async () => {
      try {
        const [distRes, zoneRes] = await Promise.all([
          getAllDistricts().catch(() => []),
          getAllZones(1, 300).catch(() => []),
        ]);
        if (!isMounted) return;

        const distListRaw = Array.isArray(distRes) ? distRes : distRes?.data || distRes?.result || [];
        const assignedSet = new Set(getAdminAssignedDistrictIds(authUser).map(String));
        const distList = isOwner
          ? distListRaw
          : distListRaw.filter((d) => assignedSet.has(String(d._id || d.id || "")));
        const zoneList = Array.isArray(zoneRes) ? zoneRes : zoneRes?.data || zoneRes?.result || [];

        setDistricts(distList);
        setExistingZones(zoneList);
        if (!presetDistrictId && !isEditing && !isOwner && distList.length > 0) {
          setFormData((prev) => ({
            ...prev,
            operationalCityId: String(distList[0]._id || distList[0].id || ""),
          }));
        }

        if (presetDistrictId && !isEditing) {
          const parent = distList.find((d) => String(d._id) === String(presetDistrictId));
          if (parent) {
            setFormData((prev) => ({
              ...prev,
              operationalCityId: presetDistrictId,
              city: parent.city || parent.name,
            }));
          }
        }
      } catch {
        // Soft fail
      }
    };

    fetchPrerequisites();
    return () => {
      isMounted = false;
    };
  }, [presetDistrictId, isEditing]);

  // Load zone data if in edit mode
  useEffect(() => {
    if (!isEditing || !zoneId) return;

    let isMounted = true;
    const loadZone = async () => {
      try {
        setIsLoading(true);
        const res = await getZoneById(zoneId);
        const z = res?.data || res?.result || res;
        if (!z || !isMounted) return;

        const distId = z.operationalCityId?._id || z.operationalCityId || z.districtId || "";
        const polyStr = z.polygon
          ? JSON.stringify(z.polygon, null, 2)
          : z.geometry
          ? JSON.stringify(z.geometry, null, 2)
          : "";

        setFormData({
          operationalCityId: String(distId),
          name: z.name || "",
          city: z.city || "",
          zoneCode: z.zoneCode || z.code || "",
          description: z.description || "",
          active: z.active !== false,
          polygonCoordinates: polyStr,
        });
      } catch (err) {
        toast({
          title: "Failed to load zone",
          description: getErrorMessage(err, "Could not retrieve zone details."),
          status: "error",
          duration: 3500,
          isClosable: true,
        });
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadZone();
    return () => {
      isMounted = false;
    };
  }, [isEditing, zoneId, toast]);

  // Selected parent district record
  const selectedDistrict = districts.find(
    (d) => String(d._id) === String(formData.operationalCityId)
  );
  const districtName = selectedDistrict?.name || "";

  const districtBoundaryGeometry = useMemo(
    () => getDistrictBoundaryGeometry(selectedDistrict),
    [selectedDistrict]
  );

  const [isSyncingDistrict, setIsSyncingDistrict] = useState(false);
  const selectedDistrictAccuracy = useMemo(
    () => (selectedDistrict ? inspectDistrictBoundaryAccuracy(selectedDistrict) : null),
    [selectedDistrict]
  );

  const handleSyncParentDistrictBoundary = async () => {
    if (!selectedDistrict || !selectedDistrictAccuracy?.officialGeometry) return;
    try {
      setIsSyncingDistrict(true);
      await syncOfficialDistrictBoundaries({
        districts: [
          {
            id: selectedDistrict._id || selectedDistrict.id,
            name: selectedDistrict.name || selectedDistrictAccuracy.tnDistrict?.name,
            city: selectedDistrict.city || selectedDistrictAccuracy.tnDistrict?.name,
            code: selectedDistrict.code || selectedDistrictAccuracy.tnDistrict?.code,
            state: selectedDistrict.state || "Tamil Nadu",
            country: selectedDistrict.country || "India",
            polygon: selectedDistrictAccuracy.officialGeometry,
          },
        ],
        createMissing: false,
      });
      const distRes = await getAllDistricts();
      const distListRaw = Array.isArray(distRes) ? distRes : distRes?.data || distRes?.result || [];
      setDistricts(distListRaw);
      toast({
        title: "District Boundary Synced",
        description: `${districtName || "District"} now uses its full official Tamil Nadu boundary.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: "Sync Failed",
        description: parseGeozoneApiError(err)?.message || getErrorMessage(err, "Could not sync boundary."),
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsSyncingDistrict(false);
    }
  };

  const parsedPolygon = useMemo(() => {
    if (!formData.polygonCoordinates) return null;
    try {
      return JSON.parse(formData.polygonCoordinates);
    } catch {
      return null;
    }
  }, [formData.polygonCoordinates]);

  const parentContainment = useMemo(() => {
    if (!parsedPolygon || !selectedDistrict) {
      return { checked: false, contained: true, outsideRatio: 0 };
    }
    return inspectZoneContainment(parsedPolygon, selectedDistrict);
  }, [parsedPolygon, selectedDistrict]);

  const districtZones = useMemo(() => {
    if (!formData.operationalCityId) return existingZones;
    return (existingZones || []).filter((z) => {
      const ref = z?.operationalCityId?._id || z?.operationalCityId || z?.districtId || "";
      return String(ref) === String(formData.operationalCityId);
    });
  }, [existingZones, formData.operationalCityId]);

  const zoneColorMap = useMemo(
    () => assignDistinctZoneColors(districtZones),
    [districtZones]
  );
  const previewZoneColor = useMemo(
    () => pickNextDistinctZoneColor(zoneColorMap),
    [zoneColorMap]
  );
  const previewAreaSqKm = useMemo(
    () => (parsedPolygon ? estimatePolygonAreaSqKm(parsedPolygon) : 0),
    [parsedPolygon]
  );

  const buildUniqueZoneIdentity = (baseName, desiredCode = "") => {
    const cleanBase = String(baseName || "").trim() || `${districtName || "Service"} Zone`;
    const existingNames = new Set(
      districtZones
        .filter((z) => String(getZoneId(z)) !== String(zoneId || ""))
        .map((z) => String(z.name || "").trim().toLowerCase())
    );
    let candidateName = cleanBase;
    if (existingNames.has(candidateName.toLowerCase())) {
      let suffix = 2;
      while (existingNames.has(`${cleanBase} ${suffix}`.toLowerCase())) suffix += 1;
      candidateName = `${cleanBase} ${suffix}`;
    }

    const existingCodes = new Set(
      (existingZones || [])
        .filter((z) => String(getZoneId(z)) !== String(zoneId || ""))
        .map((z) => String(z.zoneCode || z.code || "").trim().toUpperCase())
    );
    const distCode =
      selectedDistrict?.code ||
      (districtName || "TN").replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase() ||
      "TN";
    const baseCode = (
      desiredCode ||
      `${distCode}-${cleanBase.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase() || "ZN"}`
    ).toUpperCase();
    let candidateCode = baseCode;
    if (existingCodes.has(candidateCode)) {
      let seq = districtZones.length + 1;
      while (existingCodes.has(`${baseCode}-${seq}`) || existingCodes.has(`${distCode}-${String(seq).padStart(2, "0")}`)) {
        seq += 1;
      }
      candidateCode = `${baseCode}-${seq}`;
    }

    return { name: candidateName, zoneCode: candidateCode };
  };

  const handleMapLocationAutofill = (info) => {
    if (!info || isEditing) return;
    const identity = buildUniqueZoneIdentity(info.name || info.city, info.code || info.zoneCode);
    setFormData((prev) => ({
      ...prev,
      name: !manualEditsRef.current.name ? identity.name : prev.name,
      zoneCode: !manualEditsRef.current.zoneCode ? identity.zoneCode : prev.zoneCode,
      city: !manualEditsRef.current.city ? (info.city || prev.city || districtName) : prev.city,
    }));
  };

  const computedOverlap = useMemo(() => {
    if (!parsedPolygon) {
      return { hasOverlap: false, overlappingZones: [], totalOverlapRatio: 0, conflictNames: "" };
    }
    return evaluateZoneOverlap({
      candidatePolygon: parsedPolygon,
      siblingZones: districtZones,
      excludeZoneId: isEditing && zoneId ? zoneId : null,
    });
  }, [parsedPolygon, districtZones, isEditing, zoneId]);

  const activeOverlap = liveZoneOverlap?.hasOverlap ? liveZoneOverlap : computedOverlap;

  const handleFitInsideDistrict = () => {
    if (!parsedPolygon || !selectedDistrict) return;
    const fixed = autoFitPolygonInsideDistrict(parsedPolygon, selectedDistrict);
    if (!fixed) {
      toast({
        title: "Cannot Fit Inside District",
        description: `Click inside ${districtName || "the parent district"} on the map to generate a valid zone.`,
        status: "warning",
        duration: 3500,
        isClosable: true,
      });
      return;
    }
    setFormData((prev) => ({
      ...prev,
      polygonCoordinates: JSON.stringify(fixed, null, 2),
    }));
    setErrorMessage("");
    toast({
      title: "Fitted Inside District",
      description: `Trimmed outside edges to fit cleanly inside ${districtName || "parent district"}.`,
      status: "success",
      duration: 2500,
      isClosable: true,
    });
  };

  const handleTrimZoneOverlap = () => {
    if (!parsedPolygon) return;
    const ring = parsedPolygon?.coordinates?.[0];
    const centerPt = ring?.length ? calculatePolygonCentroid(ring.slice(0, -1)) : null;
    const preferPoint =
      centerPt && Number.isFinite(centerPt[0]) && Number.isFinite(centerPt[1])
        ? [centerPt[1], centerPt[0]]
        : null;

    const trimmed = trimZoneOverlaps({
      candidatePolygon: parsedPolygon,
      siblingZones: districtZones,
      districtGeometry: districtBoundaryGeometry,
      excludeZoneId: isEditing && zoneId ? zoneId : null,
      preferPoint,
    });

    if (trimmed.empty || !trimmed.polygon) {
      toast({
        title: "Overlap Covers Entire Area",
        description: trimmed.reason || "Existing zones already cover this entire spot.",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    setFormData((prev) => ({
      ...prev,
      polygonCoordinates: JSON.stringify(trimmed.polygon, null, 2),
    }));
    setErrorMessage("");
    toast({
      title: "Overlapping Coverage Trimmed",
      description: "Zone edges carved cleanly around neighboring zones inside this district.",
      status: "success",
      duration: 2500,
      isClosable: true,
    });
  };

  // Auto-fit circular zone strictly inside parent district boundary on subzone select
  const handleSelectSubzonePreset = async (sz) => {
    const requestId = ++zoneFitRequestRef.current;
    setErrorMessage("");
    const distName = sz.district || districtName || "Tamil Nadu";
    const boundary =
      getDistrictBoundaryGeometry(selectedDistrict) || getTnDistrictBoundary(distName);

    const payload = {
      lat: sz.lat,
      lng: sz.lng,
      radiusKm: sz.radius_km || 5,
      districtGeometry: boundary,
      districtRing: null,
      requireInsideDistrict: true,
      fallbackToCircle: false,
    };

    const result = fitRadiusInDistrict(payload);
    if (requestId !== zoneFitRequestRef.current) return;

    if (result.outsideDistrict || !result.polygon) {
      toast({
        title: "Location Outside District",
        description: `${sz.name} falls outside ${districtName || "the selected district"}. Pick a hub inside ${districtName || "this district"}.`,
        status: "warning",
        duration: 3500,
        isClosable: true,
      });
      return;
    }

    const polygon = result.polygon;
    const polyStr = JSON.stringify(polygon, null, 2);

    setFormData((prev) => ({
      ...prev,
      name: sz.name,
      city: sz.district || prev.city || distName,
      zoneCode: sz.id || sz.admin_code || sz.name.slice(0, 3).toUpperCase(),
      polygonCoordinates: polyStr,
    }));

    toast({
      title: `Loaded ${sz.name}`,
      description: `Positioned zone inside ${districtName || distName} (${result.radiusKm || 5} km).`,
      status: "info",
      duration: 2500,
    });
  };

  const handleSubmit = async () => {
    setErrorMessage("");

    if (!formData.operationalCityId) {
      setErrorMessage("Please select a Parent Operational District.");
      return;
    }
    if (!formData.name.trim()) {
      setErrorMessage("Please enter a Micro-Zone Name.");
      return;
    }
    if (!formData.polygonCoordinates) {
      setErrorMessage("Please draw or generate a zone boundary on the map.");
      return;
    }

    let parsedPolygon = null;
    try {
      parsedPolygon = JSON.parse(formData.polygonCoordinates);
    } catch {
      setErrorMessage("Invalid polygon boundary format.");
      return;
    }

    const parentContainment = inspectZoneContainment(parsedPolygon, selectedDistrict);
    if (selectedDistrict && !parentContainment.checked) {
      const msg = `The boundary for "${getDistrictLabel(
        selectedDistrict
      )}" could not be resolved. Refresh the district data before saving this zone.`;
      setErrorMessage(msg);
      toast({
        title: "District Boundary Missing",
        description: msg,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
      return;
    }
    if (parentContainment.checked && !parentContainment.contained) {
      const msg = `Zone boundary extends outside the parent district (${(
        parentContainment.outsideRatio * 100
      ).toFixed(1)}% outside). Move or resize the boundary so it stays inside ${
        selectedDistrict ? getDistrictLabel(selectedDistrict) : "the district"
      }.`;
      setErrorMessage(msg);
      toast({
        title: "Boundary Outside District",
        description: msg,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
      return;
    }

    const ring = Array.isArray(parsedPolygon?.coordinates?.[0]) ? parsedPolygon.coordinates[0] : [];
    const centroid = ring.length ? calculatePolygonCentroid(ring.slice(0, -1)) : null;
    const centerLat = centroid && Number.isFinite(centroid[0]) ? centroid[0] : null;
    const centerLng = centroid && Number.isFinite(centroid[1]) ? centroid[1] : null;

    const payload = {
      operationalCityId: formData.operationalCityId,
      districtId: formData.operationalCityId,
      name: formData.name.trim(),
      city: formData.city.trim() || formData.name.trim(),
      zoneCode: (formData.zoneCode.trim() || formData.name.slice(0, 3)).toUpperCase(),
      description: formData.description.trim(),
      active: formData.active !== false,
      serviceMode: formData.serviceMode || "INHERIT",
      polygon: parsedPolygon,
      geometry: parsedPolygon,
      officialBoundary: parsedPolygon,
      geocode: {
        type: "Point",
        coordinates: centerLng && centerLat ? [centerLng, centerLat] : [],
        latitude: centerLat,
        longitude: centerLng,
      },
    };

    try {
      setIsSubmitting(true);
      if (isEditing && zoneId) {
        await updateZone(zoneId, payload);
        toast({
          title: "Zone Updated",
          description: `"${payload.name}" updated successfully.`,
          status: "success",
          duration: 2500,
          isClosable: true,
        });
      } else {
        await createZone(payload);
        toast({
          title: "Zone Created",
          description: `"${payload.name}" created successfully.`,
          status: "success",
          duration: 2500,
          isClosable: true,
        });
      }
      navigate("/owner/city-zones");
    } catch (err) {
      const parsed = parseGeozoneApiError(err);
      const errMsg = parsed.message || getErrorMessage(err, "Failed to save zone. Please verify fields and try again.");
      setErrorMessage(errMsg);
      toast({
        title: "Save Failed",
        description: errMsg,
        status: "error",
        duration: 4500,
        isClosable: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box
      pt={0}
      px={{ base: 3, md: 5, lg: 6 }}
      pb={{ base: 6, md: 8 }}
      maxW="100%"
      w="100%"
      mx="auto"
      minH="calc(100vh - 60px)"
    >
      {/* Top Header & Breadcrumb */}
      <Flex
        justify="space-between"
        align="center"
        mb={5}
        pb={4}
        borderBottom="1px solid"
        borderColor="gray.200"
        flexWrap="wrap"
        gap={3}
      >
        <HStack spacing={3}>
          <Button
            leftIcon={<MdArrowBack />}
            variant="ghost"
            size="sm"
            borderRadius="8px"
            onClick={() => navigate("/owner/city-zones")}
            color="gray.600"
            _hover={{ bg: "gray.100" }}
          >
            Back to City Zone Governance
          </Button>
          <Box h="20px" w="1px" bg="gray.300" />
          <HStack spacing={2.5}>
            <Flex
              w="36px"
              h="36px"
              borderRadius="10px"
              bg="purple.50"
              color="purple.600"
              align="center"
              justify="center"
              fontSize="20px"
            >
              <MdMap />
            </Flex>
            <Box>
              <Heading size="md" color="gray.800" fontWeight="800">
                {isEditing ? "Edit City Zone" : "Create New City Zone"}
              </Heading>
              <Text fontSize="xs" color="gray.500">
                Define operational boundaries and service coverage
              </Text>
            </Box>
          </HStack>
        </HStack>

        <HStack spacing={3}>
          <Button
            variant="outline"
            size="sm"
            borderRadius="8px"
            onClick={() => navigate("/owner/city-zones")}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            bg={BRAND}
            color="white"
            _hover={{ bg: BRAND_HOVER }}
            borderRadius="8px"
            leftIcon={<MdCheckCircle />}
            onClick={handleSubmit}
            isLoading={isSubmitting || isLoading}
            fontWeight="bold"
            px={5}
          >
            {isEditing ? "Update Zone" : "Save Zone"}
          </Button>
        </HStack>
      </Flex>

      {/* Error Banner */}
      {errorMessage && (
        <Flex
          align="center"
          bg="red.50"
          border="1px solid"
          borderColor="red.300"
          color="red.800"
          px={4}
          py={3}
          borderRadius="12px"
          mb={4}
          justify="space-between"
          boxShadow="xs"
        >
          <HStack spacing={2.5}>
            <Icon as={MdErrorOutline} boxSize={5} color="red.600" />
            <Text fontSize="sm" fontWeight="600">
              {errorMessage}
            </Text>
          </HStack>
          <Button size="xs" variant="ghost" colorScheme="red" onClick={() => setErrorMessage("")}>
            <MdClear />
          </Button>
        </Flex>
      )}

      {/* Main Split Grid */}
      <Grid
        templateColumns={{ base: "1fr", lg: "330px 1fr", xl: "360px 1fr" }}
        gap={{ base: 4, lg: 5 }}
        alignItems="stretch"
        minH={{ base: "auto", lg: "820px", xl: "880px" }}
      >
        {/* Left Column: Zone Details */}
        <VStack spacing={4} align="stretch">
          <Box
            bg="white"
            p={5}
            borderRadius="16px"
            border="1px solid"
            borderColor="gray.200"
            boxShadow="sm"
          >
            <Flex align="center" gap={2} mb={4} pb={2} borderBottom="1px solid" borderColor="gray.100">
              <Icon as={MdMap} color={BRAND} boxSize={4} />
              <Text fontSize="xs" fontWeight="700" color="gray.800" textTransform="uppercase" letterSpacing="0.5px">
                Micro-Zone Configuration
              </Text>
            </Flex>

            <VStack spacing={3.5} align="stretch">
              <FormControl isRequired>
                <FormLabel fontSize="xs" fontWeight="700" color="teal.800" mb={1.5}>
                  Parent Operational District
                </FormLabel>
                <Select
                  size="md"
                  h="42px"
                  value={formData.operationalCityId}
                  onChange={(e) => {
                    const chosenId = e.target.value;
                    const parent = districts.find((d) => String(d._id) === String(chosenId));
                    setFormData((prev) => ({
                      ...prev,
                      operationalCityId: chosenId,
                      city: parent ? parent.city || parent.name : prev.city,
                    }));
                  }}
                  borderRadius="10px"
                  fontWeight="600"
                  borderColor="teal.400"
                  bg="white"
                  fontSize="sm"
                  _hover={{ borderColor: "teal.600" }}
                  _focus={{ borderColor: "teal.600", boxShadow: "0 0 0 2px rgba(0, 128, 128, 0.2)" }}
                  cursor="pointer"
                >
                  <option value="">-- Select Parent District --</option>
                  {districts.map((d) => (
                    <option key={d._id} value={d._id}>
                      📍 {d.name} ({d.city})
                    </option>
                  ))}
                </Select>
                <Text fontSize="2xs" color="gray.500" mt={1.5} lineHeight="short">
                  Micro-zones must belong to an active operational district.
                </Text>
              </FormControl>

              <FormControl isRequired>
                <FormLabel fontSize="xs" fontWeight="600" color="gray.700" mb={1}>
                  Micro-Zone Name
                </FormLabel>
                <Input
                  size="sm"
                  value={formData.name}
                  onChange={(e) => {
                    manualEditsRef.current.name = Boolean(e.target.value.trim());
                    setFormData({ ...formData, name: e.target.value });
                  }}
                  placeholder="Click map or search district to autofill..."
                  borderRadius="8px"
                  fontWeight="600"
                />
              </FormControl>

              <Grid templateColumns="1fr 1fr" gap={3}>
                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color="gray.700" mb={1}>
                    Zone Code
                  </FormLabel>
                  <Input
                    size="sm"
                    value={formData.zoneCode}
                    onChange={(e) => {
                      manualEditsRef.current.zoneCode = Boolean(e.target.value.trim());
                      setFormData({ ...formData, zoneCode: e.target.value.toUpperCase() });
                    }}
                    placeholder="e.g. TPR-CEN"
                    borderRadius="8px"
                    textTransform="uppercase"
                    fontWeight="700"
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color="gray.700" mb={1}>
                    Town / Hub
                  </FormLabel>
                  <Input
                    size="sm"
                    value={formData.city}
                    onChange={(e) => {
                      manualEditsRef.current.city = Boolean(e.target.value.trim());
                      setFormData({ ...formData, city: e.target.value });
                    }}
                    placeholder="e.g. Tiruppur"
                    borderRadius="8px"
                  />
                </FormControl>
              </Grid>

              <FormControl>
                <FormLabel fontSize="xs" fontWeight="600" color="gray.700" mb={1}>
                  Description
                </FormLabel>
                <Input
                  size="sm"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="e.g. Covers commercial hub and inner city radius"
                  borderRadius="8px"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" fontWeight="600" color="gray.700" mb={1}>
                  Initial Service Rules
                </FormLabel>
                <Select
                  size="sm"
                  borderRadius="8px"
                  value={formData.serviceMode || "INHERIT"}
                  onChange={(e) => setFormData({ ...formData, serviceMode: e.target.value })}
                >
                  <option value="INHERIT">Inherit from Parent District (Recommended)</option>
                  <option value="ENABLE_ALL">Enable All Active Services</option>
                  <option value="DISABLE_ALL">Start Disabled (Configure Later)</option>
                </Select>
              </FormControl>

              <Flex justify="space-between" align="center" p={3} bg="gray.50" borderRadius="10px">
                <Box>
                  <Text fontSize="sm" fontWeight="700" color="gray.800">
                    Zone Active
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    Enable service dispatch in this zone
                  </Text>
                </Box>
                <Switch
                  isChecked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  colorScheme="teal"
                  size="md"
                />
              </Flex>
            </VStack>
          </Box>

          {/* User-Friendly Boundary & Intra-District Overlap Status */}
          <VStack spacing={3} align="stretch">
            {selectedDistrictAccuracy?.checked && selectedDistrictAccuracy?.needsSync && (
              <Box
                p={4}
                borderRadius="14px"
                bg="orange.50"
                border="1px solid"
                borderColor="orange.300"
              >
                <HStack spacing={2} mb={1}>
                  <Icon as={MdWarning} color="orange.600" boxSize={4} />
                  <Text fontSize="xs" fontWeight="800" color="orange.900" textTransform="uppercase">
                    Incomplete District Boundary ({selectedDistrictAccuracy.coveragePercent}%)
                  </Text>
                </HStack>
                <Text fontSize="xs" color="orange.800" mb={2.5} lineHeight="short">
                  {districtName} currently stores only {selectedDistrictAccuracy.coveragePercent}% of its official TN territory in the database. Sync it first to draw zones across the entire district.
                </Text>
                <Button
                  size="xs"
                  colorScheme="orange"
                  isLoading={isSyncingDistrict}
                  onClick={handleSyncParentDistrictBoundary}
                >
                  Sync Official {districtName} Boundary
                </Button>
              </Box>
            )}

            {/* Check 1: Parent District Containment */}
            <Box
              p={4}
              borderRadius="14px"
              bg={
                !parsedPolygon
                  ? "orange.50"
                  : parentContainment.checked && !parentContainment.contained
                  ? "red.50"
                  : "teal.50"
              }
              border="1px solid"
              borderColor={
                !parsedPolygon
                  ? "orange.300"
                  : parentContainment.checked && !parentContainment.contained
                  ? "red.300"
                  : "teal.300"
              }
            >
              <HStack spacing={2.5} align="center" mb={1}>
                <Icon
                  as={
                    !parsedPolygon
                      ? MdWarning
                      : parentContainment.checked && !parentContainment.contained
                      ? MdErrorOutline
                      : MdCheckCircle
                  }
                  color={
                    !parsedPolygon
                      ? "orange.600"
                      : parentContainment.checked && !parentContainment.contained
                      ? "red.600"
                      : "teal.600"
                  }
                  boxSize={5}
                />
                <Text
                  fontSize="sm"
                  fontWeight="bold"
                  color={
                    !parsedPolygon
                      ? "orange.900"
                      : parentContainment.checked && !parentContainment.contained
                      ? "red.900"
                      : "teal.900"
                  }
                >
                  {!parsedPolygon
                    ? "Step 1: Set Zone on Map"
                    : parentContainment.checked && !parentContainment.contained
                    ? "Outside Parent District"
                    : `Fits Inside ${districtName || "District"} ✓`}
                </Text>
              </HStack>
              <Text
                fontSize="xs"
                color={
                  !parsedPolygon
                    ? "orange.800"
                    : parentContainment.checked && !parentContainment.contained
                    ? "red.800"
                    : "teal.800"
                }
              >
                {!parsedPolygon
                  ? "Click inside the highlighted green district using Radius (3-20 km) or Draw mode."
                  : parentContainment.checked && !parentContainment.contained
                  ? `${(parentContainment.outsideRatio * 100).toFixed(1)}% extends outside ${
                      districtName || "parent district"
                    }. Sub-zones must stay inside the parent district.`
                  : "Zone stays completely inside the parent district boundary."}
              </Text>
              {parsedPolygon && (
                <HStack spacing={2} mt={2} flexWrap="wrap">
                  <Badge colorScheme="blue" variant="subtle" fontSize="10px" px={2} borderRadius="full">
                    📐 Area Coverage: {previewAreaSqKm} km²
                  </Badge>
                  <HStack spacing={1} bg="white" px={2} py={0.5} borderRadius="full" border="1px solid" borderColor="gray.200">
                    <Box w="8px" h="8px" borderRadius="full" bg={previewZoneColor.fill} />
                    <Text fontSize="10px" fontWeight="700" color="gray.700">
                      Zone Color: {previewZoneColor.name}
                    </Text>
                  </HStack>
                </HStack>
              )}
              {parsedPolygon && parentContainment.checked && !parentContainment.contained && (
                <Button
                  mt={3}
                  size="xs"
                  colorScheme="red"
                  leftIcon={<MdContentCut />}
                  onClick={handleFitInsideDistrict}
                >
                  Fit Inside District
                </Button>
              )}
            </Box>

            {/* Check 2: Shared Coverage Inside Same District (Fully Permitted) */}
            {parsedPolygon && (
              <Box
                p={4}
                borderRadius="14px"
                bg={activeOverlap?.hasOverlap ? "purple.50" : "green.50"}
                border="1px solid"
                borderColor={activeOverlap?.hasOverlap ? "purple.200" : "green.200"}
              >
                <Flex justify="space-between" align="center" mb={1.5} gap={2}>
                  <HStack spacing={2}>
                    <Icon
                      as={MdCheckCircle}
                      color={activeOverlap?.hasOverlap ? "purple.600" : "green.600"}
                      boxSize={5}
                    />
                    <Text
                      fontSize="sm"
                      fontWeight="bold"
                      color={activeOverlap?.hasOverlap ? "purple.900" : "green.900"}
                    >
                      {activeOverlap?.hasOverlap
                        ? `Shared With ${activeOverlap.overlappingZones.length} Zone${
                            activeOverlap.overlappingZones.length > 1 ? "s" : ""
                          } (Allowed ✓)`
                        : "Distinct Area · Zero Overlap ✓"}
                    </Text>
                  </HStack>
                  {activeOverlap?.hasOverlap && (
                    <Badge colorScheme="purple" fontSize="2xs" borderRadius="full" px={2}>
                      {Math.round((activeOverlap.totalOverlapRatio || 0) * 100)}% shared
                    </Badge>
                  )}
                </Flex>

                {activeOverlap?.hasOverlap ? (
                  <>
                    <VStack align="stretch" spacing={1} my={2}>
                      {activeOverlap.overlappingZones.slice(0, 5).map((oz) => {
                        const swatch = zoneColorMap.get(String(oz.id || oz.name || ""));
                        return (
                          <Flex
                            key={oz.id || oz.name}
                            justify="space-between"
                            align="center"
                            fontSize="xs"
                            bg="white"
                            px={2.5}
                            py={1}
                            borderRadius="6px"
                            border="1px solid"
                            borderColor="purple.100"
                          >
                            <HStack spacing={1.5} minW={0}>
                              <Box
                                w="9px"
                                h="9px"
                                borderRadius="full"
                                flexShrink={0}
                                bg={swatch?.fill || "#8b5cf6"}
                              />
                              <Text fontWeight="600" color="gray.800" isTruncated>
                                {oz.name}
                              </Text>
                            </HStack>
                            <Text fontWeight="700" color="purple.700" flexShrink={0}>
                              {oz.overlapPercent}% shared
                            </Text>
                          </Flex>
                        );
                      })}
                    </VStack>
                    <Text fontSize="2xs" color="purple.900" lineHeight="short">
                      Multiple zones can freely overlap inside {districtName || "this district"}. Only the district outer border is strictly enforced.
                    </Text>
                    <Button
                      mt={2.5}
                      size="xs"
                      variant="outline"
                      colorScheme="purple"
                      leftIcon={<MdContentCut />}
                      onClick={handleTrimZoneOverlap}
                    >
                      Optional: Trim Overlapping Edges
                    </Button>
                  </>
                ) : (
                  <Text fontSize="xs" color="green.800">
                    Dedicated coverage — does not overlap any existing zone in {districtName || "this district"}.
                  </Text>
                )}
              </Box>
            )}
          </VStack>
        </VStack>

        {/* Right Map Column */}
        <Box
          bg="#0b111e"
          borderRadius="16px"
          border="1px solid"
          borderColor="rgba(6, 182, 212, 0.3)"
          boxShadow="lg"
          overflow="hidden"
          display="flex"
          flexDirection="column"
          minH={{ base: "560px", lg: "820px", xl: "880px" }}
          h={{ base: "560px", lg: "820px", xl: "880px" }}
          p={2}
        >
          <ZoneMap
            viewMode="auto"
            cityName={formData.city || ""}
            selectedCityName={formData.city || ""}
            districtName={districtName || "Tamil Nadu"}
            selectedDistrictName={districtName || ""}
            polygonCoordinates={formData.polygonCoordinates}
            onPolygonChange={(newPoly) => setFormData((prev) => ({ ...prev, polygonCoordinates: newPoly }))}
            onOverlapChange={setLiveZoneOverlap}
            onCitySelect={handleMapLocationAutofill}
            height="100%"
            mode="radius"
            radiusKm={5}
            showSearch={true}
            showDrawTools={true}
            showNavControls={false}
            allowRadiusSelect={true}
            showToolbar={true}
            districts={districts}
            allDistricts={districts}
            zones={existingZones}
            selectedDistrictId={formData.operationalCityId || null}
            selectedZoneId={isEditing && zoneId ? zoneId : null}
            onSelectSubzone={handleSelectSubzonePreset}
            onlyTamilNadu={true}
          />
        </Box>
      </Grid>
    </Box>
  );
}
