const normalizeId = (ref) => {
  if (!ref) return "";
  if (typeof ref === "object") {
    return String(ref._id || ref.id || ref.districtId?._id || ref.districtId || "");
  }
  return String(ref || "");
};

const getKycIndex = (() => {
  const cache = new WeakMap();
  return (kycRecords) => {
    if (!Array.isArray(kycRecords) || kycRecords.length === 0) return null;
    let index = cache.get(kycRecords);
    if (index) return index;

    const byId = new Map();
    const byEmail = new Map();
    const byPhone = new Map();

    for (let i = 0; i < kycRecords.length; i += 1) {
      const k = kycRecords[i];
      if (!k) continue;

      const techId = normalizeId(k.technicianId || k.technician);
      if (techId) byId.set(techId, k);

      const userId = normalizeId(k.userId || k.user);
      if (userId) byId.set(userId, k);

      const recId = normalizeId(k);
      if (recId) byId.set(recId, k);

      const email = String(k.email || k.userId?.email || k.technicianId?.email || "")
        .toLowerCase()
        .trim();
      if (email) byEmail.set(email, k);

      const phone = String(
        k.phone ||
          k.mobileNumber ||
          k.mobile ||
          k.personalDetails?.phone ||
          k.technicianId?.mobileNumber ||
          k.userId?.mobileNumber ||
          ""
      ).replace(/\D/g, "");
      if (phone.length >= 8) {
        byPhone.set(phone.slice(-10), k);
      }
    }

    index = { byId, byEmail, byPhone };
    cache.set(kycRecords, index);
    return index;
  };
})();

export const findMatchingKycRecord = (tech, kycRecordsOrDoc) => {
  if (!tech) return null;
  if (kycRecordsOrDoc && !Array.isArray(kycRecordsOrDoc) && typeof kycRecordsOrDoc === "object") {
    return kycRecordsOrDoc;
  }
  const index = getKycIndex(kycRecordsOrDoc);
  if (!index) return null;

  const techId = normalizeId(tech);
  if (techId && index.byId.has(techId)) return index.byId.get(techId);

  const userId = normalizeId(tech.userId || tech.user);
  if (userId && index.byId.has(userId)) return index.byId.get(userId);

  const email = String(tech.email || tech.userId?.email || "")
    .toLowerCase()
    .trim();
  if (email && index.byEmail.has(email)) return index.byEmail.get(email);

  const phone = String(
    tech.mobileNumber || tech.phone || tech.userId?.mobileNumber || tech.userId?.phone || ""
  ).replace(/\D/g, "");
  if (phone.length >= 8 && index.byPhone.has(phone.slice(-10))) {
    return index.byPhone.get(phone.slice(-10));
  }

  return null;
};

export const isTechnicianKycApproved = (tech, kycRecordsOrDoc = []) => {
  if (!tech) return false;
  const kycMatch = findMatchingKycRecord(tech, kycRecordsOrDoc);

  if (kycMatch?.kycVerified === true || kycMatch?.isKycVerified === true) {
    return true;
  }

  const status = String(
    kycMatch?.status ||
      kycMatch?.verificationStatus ||
      tech?.kycStatus ||
      tech?.kycDetails?.status ||
      tech?.kyc?.verificationStatus ||
      tech?.kyc?.status ||
      ""
  )
    .toLowerCase()
    .trim();

  return Boolean(
    status === "approved" ||
      status === "verified" ||
      tech?.kycVerified === true ||
      tech?.isKycVerified === true ||
      tech?.kyc?.kycVerified === true ||
      tech?.kyc?.isVerified === true ||
      tech?.kycDetails?.verified === true
  );
};

export const isTechnicianBankApproved = (tech, kycRecordsOrDoc = []) => {
  if (!tech) return false;
  const kycMatch = findMatchingKycRecord(tech, kycRecordsOrDoc);

  const bankStatus = String(
    kycMatch?.bankVerificationStatus ||
      kycMatch?.bankDetails?.bankVerificationStatus ||
      kycMatch?.bankDetails?.verificationStatus ||
      kycMatch?.bankDetails?.status ||
      tech?.bankVerificationStatus ||
      tech?.bankDetails?.bankVerificationStatus ||
      tech?.bankDetails?.verificationStatus ||
      tech?.bankDetails?.status ||
      tech?.kyc?.bankVerificationStatus ||
      tech?.kyc?.bankDetails?.bankVerificationStatus ||
      tech?.kyc?.bankDetails?.status ||
      ""
  )
    .toLowerCase()
    .trim();

  return Boolean(
    kycMatch?.bankVerified === true ||
      kycMatch?.isBankVerified === true ||
      kycMatch?.bankDetails?.verified === true ||
      bankStatus === "approved" ||
      bankStatus === "verified" ||
      tech?.bankVerified === true ||
      tech?.isBankVerified === true ||
      tech?.bankDetails?.verified === true ||
      tech?.kyc?.bankVerified === true ||
      tech?.kyc?.bankDetails?.verified === true
  );
};

const hasMediaValue = (val) => {
  if (Array.isArray(val)) return val.some((item) => Boolean(String(item || "").trim()));
  return Boolean(String(val || "").trim());
};

const hasTextValue = (val) => Boolean(String(val || "").trim());

export const getKycMissingChecklist = (kycData = null, tech = null) => {
  const source = kycData || tech?.kyc || {};
  const docs = source?.documents || source || {};

  const aadhaarNumber =
    source?.aadhaarNumber ||
    source?.personalDetails?.aadhaarNumber ||
    tech?.aadhaarNumber ||
    "";
  const panNumber =
    source?.panNumber ||
    source?.personalDetails?.panNumber ||
    tech?.panNumber ||
    "";
  const drivingLicenseNumber =
    source?.drivingLicenseNumber ||
    source?.dlNumber ||
    source?.personalDetails?.drivingLicenseNumber ||
    tech?.drivingLicenseNumber ||
    "";

  const aadhaarUrl = docs?.aadhaarUrl || source?.aadhaarUrl || [];
  const panUrl = docs?.panUrl || source?.panUrl || [];
  const dlUrl = docs?.dlUrl || source?.dlUrl || [];

  const items = [
    { key: "aadhaarNumber", label: "Aadhaar Number", passed: hasTextValue(aadhaarNumber) },
    { key: "aadhaarUrl", label: "Aadhaar Image", passed: hasMediaValue(aadhaarUrl) },
    { key: "panNumber", label: "PAN Number", passed: hasTextValue(panNumber) },
    { key: "panUrl", label: "PAN Image", passed: hasMediaValue(panUrl) },
    { key: "drivingLicenseNumber", label: "Driving License Number", passed: hasTextValue(drivingLicenseNumber) },
    { key: "dlUrl", label: "Driving License Image", passed: hasMediaValue(dlUrl) },
  ];

  const missingFields = items.filter((item) => !item.passed).map((item) => item.label);
  const hasAnyUploaded = items.some((item) => item.passed);

  return {
    items,
    missingFields,
    missingCount: missingFields.length,
    isCompleteForApproval: missingFields.length === 0,
    hasAnyUploaded,
  };
};

export const getDistrictMetaReadiness = (district, tech = null) => {
  if (!district) {
    return {
      isActive: false,
      isJobEnabled: false,
      activeZonesCount: 0,
      hasActiveZone: false,
      isOperational: false,
    };
  }
  const districtId = normalizeId(district);
  const isActive = district.active !== false && district.isActive !== false;
  const isJobEnabled = district.isJobEnabled !== false;

  let activeZonesCount =
    typeof district.activeZonesCount === "number" ? district.activeZonesCount : null;
  let hasActiveZone =
    typeof district.hasActiveZone === "boolean"
      ? district.hasActiveZone
      : activeZonesCount != null
      ? activeZonesCount > 0
      : null;

  if (hasActiveZone === null && Array.isArray(tech?.enabledCityZoneIds)) {
    const matchingZones = tech.enabledCityZoneIds.filter((z) => {
      if (!z || typeof z !== "object") return false;
      return normalizeId(z.operationalCityId) === districtId && z.active !== false;
    });
    if (matchingZones.length > 0) {
      activeZonesCount = matchingZones.length;
      hasActiveZone = true;
    }
  }

  // Only treat zone check as unknown/pending when server sent neither count nor zone array
  const effectiveHasActiveZone = hasActiveZone === null ? true : hasActiveZone;
  return {
    isActive,
    isJobEnabled,
    activeZonesCount,
    hasActiveZone: effectiveHasActiveZone,
    isOperational: Boolean(isActive && isJobEnabled && effectiveHasActiveZone),
  };
};

export const getTechnicianAssignedDistricts = (tech, masterDistricts = []) => {
  if (!tech) return [];

  const explicitDistrictEntries = [
    ...(Array.isArray(tech.allowedDistricts) ? tech.allowedDistricts : []),
    ...(Array.isArray(tech.districts) ? tech.districts : []),
    ...(Array.isArray(tech.serviceDistricts) ? tech.serviceDistricts : []),
  ].filter((ref) => typeof ref !== "object" || ref?.isEnabled !== false);

  const refs = [
    ...explicitDistrictEntries,
    ...(Array.isArray(tech.enabledDistrictIds) ? tech.enabledDistrictIds : []),
    ...(Array.isArray(tech.allowedCityIds) ? tech.allowedCityIds : []),
  ];

  const map = new Map();
  refs.forEach((ref) => {
    if (!ref) return;
    const id = normalizeId(ref);
    if (!id || map.has(id)) return;

    const refObj = typeof ref === "object" ? ref : null;
    const masterMatch = (masterDistricts || []).find(
      (district) =>
        normalizeId(district) === id ||
        String(district?.name || district?.districtName || district?.city || "").toLowerCase() ===
          id.toLowerCase() ||
        (refObj &&
          String(district?.name || district?.districtName || district?.city || "").toLowerCase() ===
            String(refObj?.name || refObj?.districtName || refObj?.city || "").toLowerCase())
    );

    const name =
      (refObj && (refObj.name || refObj.districtName || refObj.city)) ||
      masterMatch?.name ||
      masterMatch?.districtName ||
      masterMatch?.city ||
      id;

    const mergedMeta = {
      ...(masterMatch || {}),
      ...(refObj || {}),
      _id: id,
      activeZonesCount:
        typeof refObj?.activeZonesCount === "number"
          ? refObj.activeZonesCount
          : typeof masterMatch?.activeZonesCount === "number"
          ? masterMatch.activeZonesCount
          : undefined,
      hasActiveZone:
        typeof refObj?.hasActiveZone === "boolean"
          ? refObj.hasActiveZone
          : typeof masterMatch?.hasActiveZone === "boolean"
          ? masterMatch.hasActiveZone
          : undefined,
      active: masterMatch ? masterMatch.active : refObj?.active,
      isActive: masterMatch ? masterMatch.isActive : refObj?.isActive,
      isJobEnabled: masterMatch ? masterMatch.isJobEnabled : refObj?.isJobEnabled,
    };

    const readiness = getDistrictMetaReadiness(mergedMeta, tech);

    map.set(id, {
      id,
      _id: id,
      name: String(name).trim(),
      city: refObj?.city || masterMatch?.city || "",
      state: refObj?.state || masterMatch?.state || "",
      ...readiness,
    });
  });

  return Array.from(map.values());
};

export const getTechnicianApprovedDistricts = (tech, masterDistricts = []) =>
  getTechnicianAssignedDistricts(tech, masterDistricts).filter((d) => d.isOperational);

export const getAvailableAssignableDistricts = (assignedDistricts = [], masterDistricts = []) => {
  const list = Array.isArray(masterDistricts) ? masterDistricts : [];
  const assignedIds = new Set(
    (assignedDistricts || []).map((d) => normalizeId(d)).filter(Boolean)
  );

  return list
    .filter((d) => {
      const id = normalizeId(d);
      return id && !assignedIds.has(id);
    })
    .map((d) => ({
      ...d,
      id: normalizeId(d),
      ...getDistrictMetaReadiness(d),
    }))
    .sort((a, b) => {
      if (a.isOperational !== b.isOperational) return a.isOperational ? -1 : 1;
      return String(a?.name || a?.districtName || "").localeCompare(
        String(b?.name || b?.districtName || "")
      );
    });
};

export const evaluateWorkStatusEligibility = (
  tech,
  kycRecordsOrDoc = [],
  masterDistricts = [],
  isTechnicianKYCVerifiedFn,
  isTechnicianBankVerifiedFn,
  getTechnicianApprovedDistrictsFn
) => {
  if (!tech) {
    return {
      isEligible: false,
      completedCount: 0,
      totalCount: 4,
      missingGates: ["training", "kyc", "bank", "coverage"],
      gates: {
        training: { passed: false, label: "Gate 1: Training Completion", note: "Pending" },
        kyc: { passed: false, label: "Gate 2: Identity & KYC Verification", note: "Pending" },
        bank: { passed: false, label: "Gate 3: Bank & Payout Verification", note: "Pending" },
        coverage: { passed: false, label: "Gate 4: District & Active Zone Coverage", note: "Pending" },
      },
      assignedDistricts: [],
      approvedDistricts: [],
      blockedDistricts: [],
    };
  }

  const isGate1Complete = Boolean(tech.trainingCompleted);
  const isGate2Complete = isTechnicianKYCVerifiedFn
    ? Boolean(isTechnicianKYCVerifiedFn(tech, kycRecordsOrDoc))
    : isTechnicianKycApproved(tech, kycRecordsOrDoc);
  const isGate3Complete = isTechnicianBankVerifiedFn
    ? Boolean(isTechnicianBankVerifiedFn(tech, kycRecordsOrDoc))
    : isTechnicianBankApproved(tech, kycRecordsOrDoc);

  const assignedDistricts = getTechnicianAssignedDistricts(tech, masterDistricts);
  const approvedDistricts = getTechnicianApprovedDistrictsFn
    ? getTechnicianApprovedDistrictsFn(tech, masterDistricts)
    : assignedDistricts.filter((d) => d.isOperational);
  const blockedDistricts = getTechnicianApprovedDistrictsFn
    ? []
    : assignedDistricts.filter((d) => !d.isOperational);
  const hasDistrictCoverage = approvedDistricts.length > 0;

  let coverageNote = "At least one active operational district with an active zone must be assigned.";
  if (hasDistrictCoverage) {
    coverageNote = `${approvedDistricts.length} operational district(s) with active zone coverage`;
  } else if (blockedDistricts.length > 0) {
    const firstBlocked = blockedDistricts[0];
    if (!firstBlocked.isActive || !firstBlocked.isJobEnabled) {
      coverageNote = `Assigned district "${firstBlocked.name}" is inactive or jobs are disabled.`;
    } else if (!firstBlocked.hasActiveZone) {
      coverageNote = `Assigned district "${firstBlocked.name}" has 0 active zones in Zone Management.`;
    }
  }

  const gateStates = [
    ["training", isGate1Complete],
    ["kyc", isGate2Complete],
    ["bank", isGate3Complete],
    ["coverage", hasDistrictCoverage],
  ];
  const missingGates = gateStates.filter(([, passed]) => !passed).map(([key]) => key);
  const completedCount = 4 - missingGates.length;

  return {
    isEligible: completedCount === 4,
    completedCount,
    totalCount: 4,
    missingGates,
    gates: {
      training: {
        passed: isGate1Complete,
        label: "Gate 1: Training Completion",
        note: isGate1Complete
          ? "Training verified and completed"
          : "Required training must be completed before activation",
      },
      kyc: {
        passed: isGate2Complete,
        label: "Gate 2: Identity & KYC Documents",
        note: isGate2Complete
          ? "Government identity (Aadhaar, PAN, Driving License) verified"
          : "Complete 6/6 identity fields & images and approve KYC",
      },
      bank: {
        passed: isGate3Complete,
        label: "Gate 3: Bank Account & Payouts",
        note: isGate3Complete
          ? "Bank account verified for settlement payouts"
          : "Bank account verification required (Owner action)",
      },
      coverage: {
        passed: hasDistrictCoverage,
        label: "Gate 4: Operational District Coverage",
        note: coverageNote,
      },
    },
    assignedDistricts,
    approvedDistricts,
    blockedDistricts,
  };
};
