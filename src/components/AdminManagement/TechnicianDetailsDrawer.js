import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerCloseButton,
  DrawerBody,
  DrawerFooter,
  Flex,
  Box,
  Heading,
  Text,
  Badge,
  Button,
  Avatar,
  SimpleGrid,
  VStack,
  HStack,
  Link,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  IconButton,
  Tooltip,
  Image,
  Input,
  FormControl,
  FormLabel,
  Textarea,
  Select,
  Progress,
  Icon,
  Spinner,
  Alert,
  AlertIcon,
} from "@chakra-ui/react";
import {
  FaUserGraduate,
  FaUniversity,
  FaPhoneAlt,
  FaEnvelope,
  FaMapMarkerAlt,
  FaMapMarkedAlt,
  FaBriefcase,
  FaStar,
  FaCalendarAlt,
  FaCheck,
  FaUserSlash,
  FaCopy,
  FaUserTie,
  FaCheckCircle,
  FaTimesCircle,
  FaTimes,
  FaClock,
  FaTools,
  FaWrench,
  FaLock,
  FaUnlock,
  FaEdit,
  FaExclamationTriangle,
  FaSyncAlt,
  FaClipboardList,
  FaWallet,
  FaMoneyBillWave,
  FaGavel,
  FaShieldAlt,
  FaIdCard,
  FaArrowRight,
  FaPlus,
} from "react-icons/fa";
import { getTechnicianWalletOverview, freezeTechnicianPayout } from "api/wallet";
import {
  addTechnicianDistrictPermission,
  removeTechnicianDistrictPermission,
  updateTechnicianServiceRadius,
} from "api/technicianDistricts";
import { MdOutlinePending, MdOutlineVerifiedUser, MdOutlineAccountBalance } from "react-icons/md";
import { useAppDispatch, useAppSelector } from "store/hooks";
import { useAppToast } from "components/feedback";
import { fetchServices } from "store/slices/referenceSlice";
import {
  fetchKYCDetail,
  verifyTechnicianKYC,
  editTechnicianKYC,
  verifyTechnicianBank,
  editTechnicianBank,
  setTrainingStatus,
  setWorkStatus,
} from "store/slices/techniciansSlice";
import { getKYCFullPII } from "views/utils/axiosInstance";
import WorkStatusPrerequisitesModal from "./WorkStatusPrerequisitesModal";
import {
  evaluateWorkStatusEligibility,
  isTechnicianKycApproved,
  isTechnicianBankApproved,
  getAvailableAssignableDistricts,
  getKycMissingChecklist,
} from "utils/technicianApprovalUtils";
import RecordLink from "components/common/RecordLink";
import JobsTab from "./technician360/JobsTab";
import ReviewsTab from "./technician360/ReviewsTab";
import ComplaintsTab from "./technician360/ComplaintsTab";
import PenaltiesTab from "./technician360/PenaltiesTab";
import WalletPayoutsTab from "./technician360/WalletPayoutsTab";
import RequestsTab from "./technician360/RequestsTab";

import { getErrorMessage } from "errors/normalizeError";
// Defense-in-depth masking for banking identifiers. The backend already masks
// these for non-Owners, but masking in the view guarantees an Admin can never
// render full values even if an older API build responds with plaintext.
const maskIfscValue = (value) => {
  if (!value) return value;
  const s = String(value);
  return s.length < 8 ? "XXXXXX" : `${s.slice(0, 4)}******`;
};

const maskUpiValue = (value) => {
  if (!value) return value;
  const s = String(value);
  const at = s.indexOf("@");
  if (at <= 0) return s;
  const local = s.slice(0, at);
  if (local.length <= 2) return `**${s.slice(at)}`;
  return `${local.slice(0, 2)}${"*".repeat(local.length - 2)}${s.slice(at)}`;
};

const DRAWER_TABS = {
  SKILLS_OPERATIONS: 0,
  KYC: 1,
  BANK: 2,
  WORK_STATUS: 3,
  JOBS: 4,
  REVIEWS: 5,
  COMPLAINTS: 6,
  PENALTIES: 7,
  WALLET: 8,
  REQUESTS: 9,
};

function TechnicianDetailsDrawer({
  isOpen,
  onClose,
  selectedTechnician,
  setSelectedTechnician,
  initialTab = 0,
  allKycRecords = [],
  masterDistricts = [],
  isOwner = false,
  canManageWorkStatus = false,
  canVerifyKyc = false,
  canManageTraining = false,
  canManageDistrictCoverage = false,
  customColor = "#008080",
  getTechnicianName,
  getTechnicianImage,
  isTechnicianKYCVerified,
  isTechnicianBankVerified,
  findKYCRecord,
  getTechnicianPhone,
  getTechnicianEmail,
  getTechnicianDistrict,
  getTechnicianApprovedDistricts,
  getTechnicianAddress,
  getTechnicianSpecialization,
  getImageUrl,
  onDataChanged,
}) {
  const dispatch = useAppDispatch();
  const toast = useAppToast();

  const [copiedId, setCopiedId] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab || 0);
  const [refreshing, setRefreshing] = useState(false);

  const servicesList = useAppSelector((state) => state.reference?.services?.data || []);

  useEffect(() => {
    if (isOpen && (!servicesList || servicesList.length === 0)) {
      dispatch(fetchServices());
    }
  }, [isOpen, servicesList, dispatch]);

  const [walletOverview, setWalletOverview] = useState(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState(null);
  const [freezeLoading, setFreezeLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 0);
    }
  }, [isOpen, initialTab]);

  const loadWallet = useCallback(async () => {
    if (!selectedTechnician?._id) return;
    try {
      setWalletLoading(true);
      setWalletError(null);
      const { data, error } = await getTechnicianWalletOverview(
        selectedTechnician._id
      );
      if (error) {
        setWalletError(error);
      } else if (data) {
        setWalletOverview(data?.result || data);
      }
    } catch (err) {
      setWalletError(err);
    } finally {
      setWalletLoading(false);
    }
  }, [selectedTechnician?._id]);

  useEffect(() => {
    if (!isOpen || !selectedTechnician?._id) {
      setWalletOverview(null);
      setWalletError(null);
      return;
    }
    loadWallet();
  }, [isOpen, selectedTechnician?._id, loadWallet]);

  const handleToggleFreezeDrawer = async () => {
    if (!isOwner || !selectedTechnician?._id) return;
    const currentlyBlocked = walletOverview?.payoutStatus?.payoutBlocked ?? selectedTechnician?.payoutBlocked ?? false;
    const action = currentlyBlocked ? "unfreeze" : "freeze";
    setFreezeLoading(true);
    try {
      const { data, error } = await freezeTechnicianPayout(selectedTechnician._id, {
        freeze: !currentlyBlocked,
        reason: currentlyBlocked ? "Unfrozen by administrator" : "Administrative hold via Technician Details Drawer",
      });
      if (error) throw new Error(error);
      toast({
        title: currentlyBlocked ? "Payouts Unfrozen" : "Payouts Frozen",
        description: `Successfully ${action}d technician payouts.`,
        status: "success",
        duration: 2500,
        isClosable: true,
      });
      const refreshRes = await getTechnicianWalletOverview(selectedTechnician._id);
      if (refreshRes?.data) setWalletOverview(refreshRes.data.result || refreshRes.data);
      if (onDataChanged) onDataChanged();
    } catch (err) {
      toast.error(err, {
        title: "Payout Hold Failed",
        description: getErrorMessage(err, `Failed to ${action} payouts.`),
        duration: 3500,
        isClosable: true,
      });
    } finally {
      setFreezeLoading(false);
    }
  };

  // KYC Verification state inside drawer
  const [kycData, setKYCData] = useState(null);
  const [kycLoading, setKYcLoading] = useState(false);
  const [isUnmaskedPII, setIsUnmaskedPII] = useState(false);
  const [showKycRejection, setShowKycRejection] = useState(false);
  const [kycRejectionReason, setKycRejectionReason] = useState("");
  const [isEditingKyc, setIsEditingKyc] = useState(false);
  const [kycEditForm, setKycEditForm] = useState({ aadhaarNumber: "", panNumber: "", drivingLicenseNumber: "" });
  const [savingKycEdit, setSavingKycEdit] = useState(false);

  // Bank Verification state inside drawer
  const [showBankRejection, setShowBankRejection] = useState(false);
  const [bankRejectionReason, setBankRejectionReason] = useState("");
  const [isEditingBank, setIsEditingBank] = useState(false);
  const [bankEditForm, setBankEditForm] = useState({
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    branchName: "",
    upiId: "",
  });
  const [savingBankEdit, setSavingBankEdit] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [districtActionLoading, setDistrictActionLoading] = useState(false);
  const [radiusInput, setRadiusInput] = useState("");
  const [radiusSaving, setRadiusSaving] = useState(false);
  const currentRadiusKm = Number(selectedTechnician?.serviceRadiusKm) || 10;
  useEffect(() => {
    setRadiusInput(String(Number(selectedTechnician?.serviceRadiusKm) || 10));
  }, [selectedTechnician?._id, selectedTechnician?.serviceRadiusKm]);
  const [selectedDistrictId, setSelectedDistrictId] = useState("");
  const [showSuspendBox, setShowSuspendBox] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [isPrereqModalOpen, setIsPrereqModalOpen] = useState(false);
  const [prereqEvaluation, setPrereqEvaluation] = useState(null);

  // Fetch / Sync KYC details when selectedTechnician changes
  // Defer full document fetch by 120ms to allow drawer CSS slide animation to complete at 60fps
  useEffect(() => {
    if (isOpen && selectedTechnician?._id) {
      syncBankForm();
      setShowKycRejection(false);
      setKycRejectionReason("");
      setIsEditingKyc(false);
      setShowBankRejection(false);
      setBankRejectionReason("");
      setIsEditingBank(false);
      setIsUnmaskedPII(false);
      setShowSuspendBox(false);
      setSuspendReason("");

      const timer = setTimeout(() => {
        loadKycDetails(selectedTechnician._id);
      }, 120);

      return () => clearTimeout(timer);
    }
  }, [isOpen, selectedTechnician?._id]);

  const loadKycDetails = async (techId) => {
    if (!techId) return;
    setKYcLoading(true);
    try {
      const { detail } = await dispatch(fetchKYCDetail(techId)).unwrap();
      setKYCData(detail);
      const rec = Array.isArray(detail)
        ? detail.find((d) => (d.technicianId?._id || d.technicianId) === techId) || detail[0]
        : detail;
      if (rec) {
        setKycEditForm({
          aadhaarNumber: rec.aadhaarNumber || "",
          panNumber: rec.panNumber || "",
          drivingLicenseNumber: rec.drivingLicenseNumber || "",
        });
      }
    } catch (e) {
      console.warn("Could not load KYC detail:", e);
      setKYCData(null);
    } finally {
      setKYcLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!selectedTechnician?._id) return;
    setRefreshing(true);
    try {
      await Promise.all([
        loadKycDetails(selectedTechnician._id),
        onDataChanged ? Promise.resolve(onDataChanged()) : Promise.resolve(),
      ]);
      toast({
        title: "Profile Refreshed",
        description: "Technician details & verification gates refreshed.",
        status: "info",
        duration: 2000,
        isClosable: true,
      });
    } catch (e) {
      // refresh error suppressed
    } finally {
      setRefreshing(false);
    }
  };

  const syncBankForm = () => {
    if (!selectedTechnician) return;
    const kycMatch = findKYCRecord ? findKYCRecord(selectedTechnician, allKycRecords) : null;
    const b = activeKycRec?.bankDetails || kycMatch?.bankDetails || selectedTechnician.bankDetails || selectedTechnician.profile?.bankDetails || selectedTechnician.bankAccount || {};
    const rawAcc = String(b.accountNumber || "");
    const isMaskedOrHash = rawAcc.includes("X") || rawAcc.includes("•") || rawAcc.includes("*") || (rawAcc.length === 64 && /^[a-f0-9]{64}$/i.test(rawAcc));
    setBankEditForm({
      accountHolderName: b.accountHolderName || "",
      bankName: b.bankName || "",
      accountNumber: isMaskedOrHash ? "" : rawAcc,
      ifscCode: b.ifscCode || "",
      branchName: b.branchName || "",
      upiId: b.upiId || "",
    });
  };

  const handleCopy = (text, type) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    if (type === "id") {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } else if (type === "upi") {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } else if (type === "account") {
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    }
  };

  const kycMatch = useMemo(
    () => (findKYCRecord && selectedTechnician ? findKYCRecord(selectedTechnician, allKycRecords) : null),
    [findKYCRecord, selectedTechnician, allKycRecords]
  );

  const activeKycRec = useMemo(() => {
    if (kycData) {
      return Array.isArray(kycData)
        ? kycData.find((d) => (d.technicianId?._id || d.technicianId) === selectedTechnician?._id) || kycData[0]
        : kycData;
    }
    return kycMatch;
  }, [kycData, selectedTechnician?._id, kycMatch]);

  const eligibility = useMemo(
    () =>
      evaluateWorkStatusEligibility(
        selectedTechnician,
        activeKycRec || allKycRecords,
        masterDistricts
      ),
    [selectedTechnician, activeKycRec, allKycRecords, masterDistricts]
  );

  const approvedDistricts = eligibility.approvedDistricts;
  const assignedDistricts = eligibility.assignedDistricts;
  const blockedDistricts = eligibility.blockedDistricts;

  const availableDistricts = useMemo(
    () => getAvailableAssignableDistricts(assignedDistricts, masterDistricts),
    [assignedDistricts, masterDistricts]
  );

  const assignableDistricts = useMemo(
    () => availableDistricts.filter((d) => d.isOperational),
    [availableDistricts]
  );

  useEffect(() => {
    if (!isOpen || !selectedTechnician?._id || assignableDistricts.length === 0) {
      setSelectedDistrictId("");
      return;
    }
    const regName = String(
      selectedTechnician?.district ||
        selectedTechnician?.profile?.district ||
        selectedTechnician?.address?.district ||
        selectedTechnician?.districtName ||
        ""
    )
      .trim()
      .toLowerCase();
    const matched = assignableDistricts.find((d) => {
      const id = String(d?._id || d?.id || "");
      const name = String(d?.name || d?.districtName || d?.city || "")
        .trim()
        .toLowerCase();
      return (regName && (name === regName || id === regName)) || String(selectedTechnician?.districtId || "") === id;
    });
    setSelectedDistrictId((prev) => {
      if (prev && assignableDistricts.some((d) => String(d?._id || d?.id) === prev)) {
        return prev;
      }
      return String(matched?._id || matched?.id || assignableDistricts[0]?._id || assignableDistricts[0]?.id || "");
    });
  }, [isOpen, selectedTechnician, assignableDistricts]);

  const isKycApproved = useMemo(
    () =>
      selectedTechnician
        ? isTechnicianKycApproved(selectedTechnician, activeKycRec || allKycRecords)
        : false,
    [selectedTechnician, activeKycRec, allKycRecords]
  );

  const isBankApproved = useMemo(
    () =>
      selectedTechnician
        ? isTechnicianBankApproved(selectedTechnician, activeKycRec || allKycRecords)
        : false,
    [selectedTechnician, activeKycRec, allKycRecords]
  );

  const kycChecklist = useMemo(
    () => getKycMissingChecklist(activeKycRec, selectedTechnician),
    [activeKycRec, selectedTechnician]
  );

  const bankDetails = useMemo(() => {
    return (
      activeKycRec?.bankDetails ||
      kycMatch?.bankDetails ||
      selectedTechnician?.bankDetails ||
      selectedTechnician?.profile?.bankDetails ||
      selectedTechnician?.bankAccount ||
      {}
    );
  }, [activeKycRec, kycMatch, selectedTechnician]);

  const techId = String(selectedTechnician?._id || selectedTechnician?.id || "");
  const techName = useMemo(
    () => (getTechnicianName && selectedTechnician ? getTechnicianName(selectedTechnician, allKycRecords) : selectedTechnician?.name || "Technician"),
    [getTechnicianName, selectedTechnician, allKycRecords]
  );
  const techImage = useMemo(
    () => (getTechnicianImage && selectedTechnician ? getTechnicianImage(selectedTechnician, allKycRecords) : null),
    [getTechnicianImage, selectedTechnician, allKycRecords]
  );
  const techPhone = useMemo(
    () => (getTechnicianPhone && selectedTechnician ? getTechnicianPhone(selectedTechnician, allKycRecords) : selectedTechnician?.phone || ""),
    [getTechnicianPhone, selectedTechnician, allKycRecords]
  );
  const techEmail = useMemo(
    () => (getTechnicianEmail && selectedTechnician ? getTechnicianEmail(selectedTechnician, allKycRecords) : selectedTechnician?.email || ""),
    [getTechnicianEmail, selectedTechnician, allKycRecords]
  );
  const techDistrict = useMemo(
    () => (getTechnicianDistrict && selectedTechnician ? getTechnicianDistrict(selectedTechnician) : selectedTechnician?.district || ""),
    [getTechnicianDistrict, selectedTechnician]
  );
  const techAddress = useMemo(
    () => (getTechnicianAddress && selectedTechnician ? getTechnicianAddress(selectedTechnician, allKycRecords) : selectedTechnician?.address || "Not provided"),
    [getTechnicianAddress, selectedTechnician, allKycRecords]
  );
  const techSpecialization = useMemo(
    () => (getTechnicianSpecialization && selectedTechnician ? getTechnicianSpecialization(selectedTechnician) : "General"),
    [getTechnicianSpecialization, selectedTechnician]
  );
  const expYears = selectedTechnician?.experienceYears || selectedTechnician?.profile?.experienceYears || selectedTechnician?.experience || 0;

  const workStatus = (selectedTechnician?.workStatus || "pending").toLowerCase();
  const isOnline = Boolean(selectedTechnician?.availability?.isOnline);

  // Keep prereq modal live-updated when any gate changes while open
  useEffect(() => {
    if (isPrereqModalOpen && selectedTechnician) {
      setPrereqEvaluation(eligibility);
    }
  }, [isPrereqModalOpen, selectedTechnician, eligibility]);

  if (!isOpen || !selectedTechnician) return null;

  // --- Inline Gate 1 Training Handler ---
  const handleToggleTrainingAction = async (targetStatus) => {
    const nextStatus = typeof targetStatus === "boolean" ? targetStatus : !selectedTechnician.trainingCompleted;
    try {
      setActionLoading(true);
      await dispatch(setTrainingStatus({ id: selectedTechnician._id, completed: nextStatus })).unwrap();
      toast({
        title: nextStatus ? "Training Approved" : "Training Incomplete",
        description: `Gate 1 training marked as ${nextStatus ? "Completed" : "Pending"}.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      const updated = { ...selectedTechnician, trainingCompleted: nextStatus };
      if (setSelectedTechnician) {
        setSelectedTechnician(updated);
      }
      if (isPrereqModalOpen) {
        const updatedEval = evaluateWorkStatusEligibility(
          updated,
          activeKycRec || allKycRecords,
          masterDistricts
        );
        setPrereqEvaluation(updatedEval);
      }
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch: { trainingCompleted: nextStatus },
      });
    } catch (err) {
      toast.error(err, { title: "Training Update Error", duration: 3500, isClosable: true });
    } finally {
      setActionLoading(false);
    }
  };

  const allowWorkStatus = isOwner || canManageWorkStatus;
  const allowVerifyKyc = isOwner || canVerifyKyc;
  const allowManageTraining = isOwner || canManageTraining;
  const allowManageDistrictCoverage = isOwner || canManageDistrictCoverage;

  // Banking details (account number / IFSC / UPI) are Owner-only. Admins see
  // masked values and cannot edit or approve bank data.
  const canViewFullBank = Boolean(isOwner);
  const canReviewBank = Boolean(isOwner);

  // --- Instant-job service radius ---
  const handleSaveRadius = async () => {
    const km = Number(radiusInput);
    if (!Number.isFinite(km) || km < 1 || km > 100) {
      toast({ title: "Invalid radius", description: "Enter a radius between 1 and 100 km.", status: "warning", duration: 3000, isClosable: true });
      return;
    }
    if (!allowManageDistrictCoverage) {
      toast({ title: "Permission required", description: "You do not have permission to change coverage.", status: "warning", duration: 3000, isClosable: true });
      return;
    }
    try {
      setRadiusSaving(true);
      const { data, error } = await updateTechnicianServiceRadius(selectedTechnician._id, km);
      if (error) throw new Error(error);
      const savedKm = Number(data?.result?.serviceRadiusKm) || km;
      toast({ title: "Service radius updated", description: `Instant jobs within ${savedKm} km will now be offered.`, status: "success", duration: 3000, isClosable: true });
      if (setSelectedTechnician) setSelectedTechnician({ ...selectedTechnician, serviceRadiusKm: savedKm });
      await onDataChanged?.({ technicianId: selectedTechnician._id, optimisticPatch: { serviceRadiusKm: savedKm } });
    } catch (err) {
      toast({ title: "Could not update radius", description: err?.message || String(err), status: "error", duration: 3500, isClosable: true });
    } finally {
      setRadiusSaving(false);
    }
  };

  // --- Inline Gate 4 District Coverage Handlers ---
  const handleGrantDistrictAction = async (districtIdToGrant) => {
    const targetId = String(districtIdToGrant || selectedDistrictId || "").trim();
    if (!targetId || !selectedTechnician?._id) return;
    if (!allowManageDistrictCoverage) {
      toast({
        title: "Permission required",
        description: "You do not have permission to assign operational districts.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    try {
      setDistrictActionLoading(true);
      const { data, error } = await addTechnicianDistrictPermission(selectedTechnician._id, targetId);
      if (error) throw new Error(error);

      const matched = (masterDistricts || []).find(
        (d) => String(d?._id || d?.id) === targetId
      );
      const districtLabel = matched?.name || matched?.districtName || matched?.city || "District";
      const updatedAllowed = data?.allowedDistricts || data?.result?.allowedDistricts;
      const updatedEnabledIds = data?.enabledDistrictIds || data?.result?.enabledDistrictIds;
      const zoneWarning = data?.warning || data?.result?.warning;

      if (setSelectedTechnician) {
        setSelectedTechnician((prev) => {
          if (!prev) return prev;
          const prevIds = Array.isArray(prev.enabledDistrictIds) ? prev.enabledDistrictIds : [];
          const hasId = prevIds.some((d) => String(d?._id || d?.id || d) === targetId);
          return {
            ...prev,
            ...(updatedAllowed ? { allowedDistricts: updatedAllowed, districts: updatedAllowed } : {}),
            enabledDistrictIds: updatedEnabledIds || (hasId ? prevIds : [...prevIds, matched || targetId]),
          };
        });
      }

      toast({
        title: zoneWarning ? "District Assigned (Needs Active Zone)" : "District Access Granted",
        description: zoneWarning || `${districtLabel} added to technician's operational coverage.`,
        status: zoneWarning ? "warning" : "success",
        duration: zoneWarning ? 5000 : 3000,
        isClosable: true,
      });
      const optimisticDistrictPatch = {
        ...(updatedAllowed ? { allowedDistricts: updatedAllowed, districts: updatedAllowed } : {}),
        ...(updatedEnabledIds ? { enabledDistrictIds: updatedEnabledIds } : {}),
      };
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch:
          Object.keys(optimisticDistrictPatch).length > 0 ? optimisticDistrictPatch : undefined,
      });
    } catch (err) {
      toast.error(err, {
        title: "District Grant Failed",
        description: getErrorMessage(err, "Failed to grant operational district access."),
        duration: 3500,
        isClosable: true,
      });
    } finally {
      setDistrictActionLoading(false);
    }
  };

  const handleRevokeDistrictAction = async (districtIdToRevoke) => {
    const targetId = String(districtIdToRevoke || "").trim();
    if (!targetId || !selectedTechnician?._id || !allowManageDistrictCoverage) return;

    try {
      setDistrictActionLoading(true);
      const { error } = await removeTechnicianDistrictPermission(selectedTechnician._id, targetId);
      if (error) throw new Error(error);

      const filterOut = (arr) =>
        Array.isArray(arr)
          ? arr.filter((d) => String(d?._id || d?.id || d) !== targetId)
          : arr;

      if (setSelectedTechnician) {
        setSelectedTechnician((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            allowedDistricts: filterOut(prev.allowedDistricts),
            enabledDistrictIds: filterOut(prev.enabledDistrictIds),
            allowedCityIds: filterOut(prev.allowedCityIds),
            districts: filterOut(prev.districts),
            serviceDistricts: filterOut(prev.serviceDistricts),
          };
        });
      }

      toast({
        title: "District Access Removed",
        description: "Operational district permission revoked.",
        status: "info",
        duration: 2500,
        isClosable: true,
      });
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch: (prev) => ({
          ...prev,
          allowedDistricts: filterOut(prev.allowedDistricts),
          enabledDistrictIds: filterOut(prev.enabledDistrictIds),
          allowedCityIds: filterOut(prev.allowedCityIds),
          districts: filterOut(prev.districts),
          serviceDistricts: filterOut(prev.serviceDistricts),
        }),
      });
    } catch (err) {
      toast.error(err, {
        title: "Revoke Failed",
        description: getErrorMessage(err, "Failed to remove district permission."),
        duration: 3500,
        isClosable: true,
      });
    } finally {
      setDistrictActionLoading(false);
    }
  };

  // --- Inline Work Status Handler ---
  const handleSetWorkStatusAction = async (newStatus, { reason = "" } = {}) => {
    if (!allowWorkStatus) {
      toast({
        title: "Permission required",
        description: "You do not have permission to change technician work status.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    if (newStatus === "approved") {
      if (!eligibility.isEligible) {
        setPrereqEvaluation(eligibility);
        setIsPrereqModalOpen(true);
        return;
      }
    }

    if (newStatus === "suspended" && !String(reason || "").trim()) {
      setShowSuspendBox(true);
      setActiveTab(DRAWER_TABS.WORK_STATUS);
      return;
    }

    try {
      setActionLoading(true);
      await dispatch(setWorkStatus({
        technicianId: selectedTechnician._id,
        id: selectedTechnician._id,
        workStatus: newStatus,
        status: newStatus === "approved" ? "Active" : "Inactive",
        ...(reason ? { reason: reason.trim() } : {}),
      })).unwrap();
      toast({
        title: "Work Status Updated",
        description: `Technician work status set to ${newStatus}.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      setShowSuspendBox(false);
      setSuspendReason("");
      if (setSelectedTechnician) {
        setSelectedTechnician((prev) => ({ ...prev, workStatus: newStatus, status: newStatus === "approved" ? "Active" : "Inactive" }));
      }
      if (isPrereqModalOpen) {
        setIsPrereqModalOpen(false);
      }
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch: {
          workStatus: newStatus,
          status: newStatus === "approved" ? "Active" : "Inactive",
        },
      });
    } catch (err) {
      const errCode = err?.code || "";
      const prereqGateMap = {
        TRAINING_REQUIRED: DRAWER_TABS.WORK_STATUS,
        KYC_NOT_APPROVED: DRAWER_TABS.KYC,
        BANK_NOT_APPROVED: DRAWER_TABS.BANK,
        COVERAGE_REQUIRED: DRAWER_TABS.WORK_STATUS,
      };
      toast.error(err, { title: "Cannot Update Work Status", duration: 4500, isClosable: true });
      if (prereqGateMap[errCode] !== undefined || err?.gate) {
        const targetTab =
          prereqGateMap[errCode] ??
          (err?.gate === "kyc"
            ? DRAWER_TABS.KYC
            : err?.gate === "bank"
            ? DRAWER_TABS.BANK
            : DRAWER_TABS.WORK_STATUS);
        setActiveTab(targetTab);
      }
    } finally {
      setActionLoading(false);
    }
  };

  // --- Inline KYC Handlers ---
  const handleToggleUnmaskedPII = async () => {
    if (isUnmaskedPII) {
      loadKycDetails(selectedTechnician._id);
      setIsUnmaskedPII(false);
      return;
    }
    setKYcLoading(true);
    try {
      const response = await getKYCFullPII(selectedTechnician._id);
      const fetched = response?.result ?? response?.data ?? response;
      setKYCData(fetched);
      setIsUnmaskedPII(true);
      toast({
        title: "Unmasked PII Loaded",
        description: "Full identity numbers are now visible. Access has been logged.",
        status: "info",
        duration: 3000,
        isClosable: true,
      });
    } catch (e) {
      toast.error(e, { title: "Audit Error", description: "Failed to retrieve unmasked KYC details.", duration: 3000, isClosable: true });
    } finally {
      setKYcLoading(false);
    }
  };

  const handleSaveKycNumbers = async () => {
    setSavingKycEdit(true);
    try {
      const res = await dispatch(editTechnicianKYC({ id: selectedTechnician._id, body: kycEditForm })).unwrap();
      const updatedKyc = res?.result?.result || res?.result || res?.data || res;
      if (updatedKyc && typeof updatedKyc === "object" && (updatedKyc._id || updatedKyc.aadhaarNumber !== undefined)) {
        setKYCData(updatedKyc);
      } else {
        await loadKycDetails(selectedTechnician._id);
      }
      toast({
        title: "KYC Details Saved",
        description: "Technician identity document numbers updated successfully.",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      setIsEditingKyc(false);
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        kycPatch: updatedKyc && typeof updatedKyc === "object" ? updatedKyc : undefined,
      });
    } catch (e) {
      toast.error(e, { title: "Save Error", duration: 3500, isClosable: true });
    } finally {
      setSavingKycEdit(false);
    }
  };

  const handleVerifyKycDecision = async (status) => {
    if (status === "rejected" && (!kycRejectionReason || kycRejectionReason.trim() === "")) {
      return toast({
        title: "Rejection Reason Required",
        description: "Please specify why this KYC identity is being rejected.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
    }

    if (status === "approved" && !kycChecklist.isCompleteForApproval && !isKycApproved) {
      return toast({
        title: "Cannot Approve KYC",
        description: `Missing required items: ${kycChecklist.missingFields.join(", ")}. Complete these before approving.`,
        status: "warning",
        duration: 5000,
        isClosable: true,
      });
    }

    try {
      setKYcLoading(true);
      const res = await dispatch(verifyTechnicianKYC({
        technicianId: selectedTechnician._id,
        status: status,
        rejectionReason: status === "rejected" ? kycRejectionReason : null,
      })).unwrap();
      const updatedKyc = res?.result?.result || res?.result || res?.data || res;
      const resolvedKyc =
        updatedKyc && typeof updatedKyc === "object" && (updatedKyc._id || updatedKyc.verificationStatus)
          ? updatedKyc
          : { ...(activeKycRec || {}), technicianId: selectedTechnician._id, verificationStatus: status, kycVerified: status === "approved" };
      setKYCData(resolvedKyc);
      toast({
        title: status === "approved" ? "KYC Approved" : "KYC Rejected",
        description: `Technician identity verification marked as ${status}.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      setShowKycRejection(false);
      setKycRejectionReason("");
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch: { kycVerified: status === "approved" },
        kycPatch: resolvedKyc,
      });
    } catch (e) {
      const serverReason =
        (typeof e === "string"
          ? e
          : e?.message || e?.data?.message || e?.response?.data?.message || e?.error || "")
          .replace(/^Error:\s*/i, "")
          .trim();
      toast({
        title: "Verification Error",
        description: serverReason || "Failed to submit KYC verification.",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setKYcLoading(false);
    }
  };

  // --- Inline Bank Handlers ---
  const handleSaveBankNumbers = async () => {
    if (!canReviewBank) {
      toast({
        title: "Owner access required",
        description: "Only Owners can edit technician bank details.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
      return;
    }
    setSavingBankEdit(true);
    try {
      const res = await dispatch(editTechnicianBank({ id: selectedTechnician._id, body: bankEditForm })).unwrap();
      const updatedKyc = res?.result?.result || res?.result || res?.data || res;
      if (updatedKyc && typeof updatedKyc === "object" && (updatedKyc._id || updatedKyc.bankDetails)) {
        setKYCData(updatedKyc);
      } else {
        await loadKycDetails(selectedTechnician._id);
      }
      toast({
        title: "Bank Details Updated",
        description: "Technician payout bank details updated successfully.",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      setIsEditingBank(false);
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        kycPatch: updatedKyc && typeof updatedKyc === "object" ? updatedKyc : undefined,
      });
    } catch (e) {
      toast.error(e, { title: "Save Error", duration: 3500, isClosable: true });
    } finally {
      setSavingBankEdit(false);
    }
  };

  const handleVerifyBankDecision = async (verified) => {
    if (!canReviewBank) {
      toast({
        title: "Owner access required",
        description: "Only Owners can approve or reject technician bank details.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
      return;
    }
    if (!verified && (!bankRejectionReason || bankRejectionReason.trim() === "")) {
      return toast({
        title: "Rejection Reason Required",
        description: "Please specify why the bank account is being rejected.",
        status: "warning",
        duration: 3000,
        isClosable: true,
      });
    }

    try {
      setActionLoading(true);
      const res = await dispatch(verifyTechnicianBank({
        technicianId: selectedTechnician._id,
        verified: verified,
        bankRejectionReason: !verified ? bankRejectionReason : null,
      })).unwrap();
      const updatedKyc = res?.result?.result || res?.result || res?.data || res;
      const resolvedKyc =
        updatedKyc && typeof updatedKyc === "object" && (updatedKyc._id || updatedKyc.bankVerificationStatus !== undefined)
          ? updatedKyc
          : {
              ...(activeKycRec || {}),
              technicianId: selectedTechnician._id,
              bankVerified: verified,
              bankVerificationStatus: verified ? "approved" : "rejected",
            };
      setKYCData(resolvedKyc);
      toast({
        title: verified ? "Bank Verified" : "Bank Rejected",
        description: verified
          ? "Technician bank verified for settlement."
          : "Bank verification rejected.",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      setShowBankRejection(false);
      setBankRejectionReason("");
      await onDataChanged?.({
        technicianId: selectedTechnician._id,
        optimisticPatch: { bankVerified: verified, isBankVerified: verified },
        kycPatch: resolvedKyc,
      });
    } catch (e) {
      const serverReason =
        (typeof e === "string" ? e : e?.message || e?.data?.message || "")
          .replace(/^Error:\s*/i, "")
          .trim();
      toast({
        title: "Bank Verification Error",
        description: serverReason || "Failed to update bank verification status.",
        status: "error",
        duration: 4500,
        isClosable: true,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const docs = activeKycRec?.documents || {};
  const hasIdentityDocs = kycChecklist.isCompleteForApproval;

  return (
    <>
      <Drawer isOpen={isOpen} placement="right" size="xl" onClose={onClose}>
      <DrawerOverlay bg="blackAlpha.600" />
      <DrawerContent
        minW={{ base: "100%", md: "720px", lg: "840px" }}
        maxW={{ base: "100%", md: "920px" }}
        bg="white"
        display="flex"
        flexDirection="column"
        h="100vh"
        boxShadow="2xl"
        overflowX="hidden"
        willChange="transform"
      >
        {/* STICKY 360° DRAWER HEADER */}
        <DrawerHeader
          borderBottomWidth="1px"
          borderColor="gray.200"
          bg="gray.50"
          py={3.5}
          px={{ base: 4, md: 6 }}
        >
          <Flex justify="space-between" align="center" pr={8} gap={3}>
            <HStack spacing={3} minW={0}>
              <Flex
                w="42px"
                h="42px"
                borderRadius="12px"
                bg={customColor}
                color="white"
                align="center"
                justify="center"
                flexShrink={0}
                boxShadow="md"
              >
                <FaUserTie size="20px" />
              </Flex>
              <Box minW={0}>
                <HStack spacing={2} align="center">
                  <Text fontSize="md" fontWeight="800" color="gray.800" noOfLines={1}>
                    Technician 360° Profile
                  </Text>
                  <Badge
                    colorScheme={isOnline ? "green" : "gray"}
                    px={2}
                    py={0.5}
                    borderRadius="full"
                    fontSize="3xs"
                    fontWeight="bold"
                    display="inline-flex"
                    alignItems="center"
                    gap={1}
                  >
                    <Box w="5px" h="5px" borderRadius="full" bg={isOnline ? "green.500" : "gray.400"} />
                    {isOnline ? "Online Now" : "Offline"}
                  </Badge>
                </HStack>
                <HStack spacing={1.5} mt={0.5} align="center">
                  <Text fontSize="2xs" color="gray.500" fontFamily="mono" isTruncated>
                    ID: #{techId.slice(-10)}
                  </Text>
                  <Tooltip label={copiedId ? "Copied full ID!" : "Copy full technician ID"} hasArrow>
                    <IconButton
                      size="xs"
                      minW="18px"
                      h="18px"
                      p={0}
                      icon={copiedId ? <FaCheck size="10px" color="#16a34a" /> : <FaCopy size="10px" />}
                      variant="ghost"
                      colorScheme={copiedId ? "green" : "gray"}
                      onClick={() => handleCopy(techId, "id")}
                      aria-label="Copy technician ID"
                    />
                  </Tooltip>
                </HStack>
              </Box>
            </HStack>

            <Tooltip label="Refresh profile and verification" hasArrow>
              <IconButton
                size="sm"
                variant="ghost"
                colorScheme="teal"
                icon={<Icon as={FaSyncAlt} boxSize={3.5} />}
                isLoading={refreshing}
                onClick={handleRefresh}
                aria-label="Refresh profile and verification"
              />
            </Tooltip>
          </Flex>
          <DrawerCloseButton top={3.5} right={4} />
        </DrawerHeader>

        {/* DRAWER BODY */}
        <DrawerBody p={{ base: 4, md: 6 }} overflowY="auto">
          <VStack spacing={4} align="stretch">
            {/* HERO PROFILE CARD */}
            <Box
              p={{ base: 4, md: 5 }}
              borderRadius="14px"
              bg="linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)"
              border="1px solid"
              borderColor="gray.200"
              boxShadow="sm"
            >
              <Flex direction={{ base: "column", sm: "row" }} align={{ base: "flex-start", sm: "center" }} gap={4}>
                <Box position="relative">
                  <Avatar
                    size="xl"
                    name={techName}
                    src={techImage}
                    border="3px solid"
                    borderColor={customColor}
                    boxShadow="md"
                  />
                  <Box
                    position="absolute"
                    bottom="2px"
                    right="2px"
                    w="15px"
                    h="15px"
                    borderRadius="full"
                    bg={isOnline ? "green.500" : "gray.400"}
                    border="2px solid white"
                    title={isOnline ? "Online Now" : "Offline"}
                  />
                </Box>

                <Box flex="1" w="100%">
                  <Flex justify="space-between" align="flex-start" flexWrap="wrap" gap={2}>
                    <Box>
                      <Heading size="md" color="gray.800" fontWeight="bold">
                        {techName}
                      </Heading>
                      <HStack spacing={2} mt={1} flexWrap="wrap">
                        <Badge colorScheme="teal" px={2.5} py={0.5} borderRadius="md" fontWeight="bold" fontSize="xs">
                          {techSpecialization}
                        </Badge>
                        <Badge colorScheme="blue" variant="subtle" px={2} py={0.5} borderRadius="md" fontSize="xs">
                          {expYears} Years Exp
                        </Badge>
                        <HStack spacing={1} color="gray.700" fontSize="xs" fontWeight="semibold" ml={1}>
                          <FaStar color="#f59e0b" size="11px" />
                          <Text>
                            {selectedTechnician.rating?.avg ? Number(selectedTechnician.rating.avg).toFixed(1) : "0.0"}
                          </Text>
                          <Text color="gray.500" fontSize="2xs">
                            ({selectedTechnician.rating?.count || 0})
                          </Text>
                        </HStack>
                      </HStack>
                    </Box>
                  </Flex>

                  {/* Contact Info Row */}
                  <HStack spacing={4} mt={3} flexWrap="wrap" fontSize="xs">
                    {techPhone ? (
                      <Link
                        href={`tel:${techPhone}`}
                        color="teal.700"
                        fontWeight="semibold"
                        display="flex"
                        alignItems="center"
                        gap={1.5}
                        _hover={{ textDecoration: "underline", color: "teal.800" }}
                      >
                        <FaPhoneAlt size="10px" />
                        {techPhone}
                      </Link>
                    ) : (
                      <Text color="gray.500" fontStyle="italic">No Phone</Text>
                    )}

                    {techEmail && (
                      <Link
                        href={`mailto:${techEmail}`}
                        color="teal.700"
                        fontWeight="medium"
                        display="flex"
                        alignItems="center"
                        gap={1.5}
                        _hover={{ textDecoration: "underline", color: "teal.800" }}
                      >
                        <FaEnvelope size="10px" />
                        {techEmail}
                      </Link>
                    )}

                    {techDistrict && (
                      <Text color="gray.600" display="flex" alignItems="center" gap={1.5} fontWeight="medium">
                        <FaMapMarkerAlt size="10px" color="#008080" />
                        {techDistrict}
                      </Text>
                    )}
                  </HStack>
                </Box>
              </Flex>

              {/* 4-GATE GOVERNANCE PIPELINE */}
              <SimpleGrid columns={{ base: 2, sm: 3, md: 5 }} spacing={2.5} mt={4} pt={3.5} borderTop="1px solid" borderColor="gray.200">
                {/* Gate 1 */}
                <Box
                  p={2.5}
                  borderRadius="8px"
                  bg={selectedTechnician.trainingCompleted ? "green.50" : "orange.50"}
                  border="1px solid"
                  borderColor={selectedTechnician.trainingCompleted ? "green.200" : "orange.200"}
                  cursor="pointer"
                  onClick={() => setActiveTab(DRAWER_TABS.SKILLS_OPERATIONS)}
                  _hover={{ shadow: "xs" }}
                >
                  <Text fontSize="2xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="0.3px">
                    Gate 1: Training
                  </Text>
                  <HStack spacing={1.5} mt={1}>
                    {selectedTechnician.trainingCompleted ? (
                      <FaCheckCircle color="#16a34a" size="12px" />
                    ) : (
                      <FaClock color="#ea580c" size="12px" />
                    )}
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={selectedTechnician.trainingCompleted ? "green.700" : "orange.700"}
                    >
                      {selectedTechnician.trainingCompleted ? "Completed" : "Pending"}
                    </Text>
                  </HStack>
                </Box>

                {/* Gate 2 */}
                <Box
                  p={2.5}
                  borderRadius="8px"
                  bg={isKycApproved ? "green.50" : "purple.50"}
                  border="1px solid"
                  borderColor={isKycApproved ? "green.200" : "purple.200"}
                  cursor="pointer"
                  onClick={() => setActiveTab(DRAWER_TABS.KYC)}
                  _hover={{ shadow: "xs" }}
                >
                  <Text fontSize="2xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="0.3px">
                    Gate 2: KYC
                  </Text>
                  <HStack spacing={1.5} mt={1}>
                    {isKycApproved ? (
                      <FaCheckCircle color="#16a34a" size="12px" />
                    ) : (
                      <FaClock color="#9333ea" size="12px" />
                    )}
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={isKycApproved ? "green.700" : "purple.700"}
                    >
                      {isKycApproved ? "Verified" : "Under Review"}
                    </Text>
                  </HStack>
                </Box>

                {/* Gate 3 */}
                <Box
                  p={2.5}
                  borderRadius="8px"
                  bg={isBankApproved ? "teal.50" : "orange.50"}
                  border="1px solid"
                  borderColor={isBankApproved ? "teal.200" : "orange.200"}
                  cursor="pointer"
                  onClick={() => setActiveTab(DRAWER_TABS.BANK)}
                  _hover={{ shadow: "xs" }}
                >
                  <Text fontSize="2xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="0.3px">
                    Gate 3: Bank
                  </Text>
                  <HStack spacing={1.5} mt={1}>
                    {isBankApproved ? (
                      <FaCheckCircle color="#008080" size="12px" />
                    ) : (
                      <FaClock color="#ea580c" size="12px" />
                    )}
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={isBankApproved ? "teal.700" : "orange.700"}
                    >
                      {isBankApproved ? "Verified" : "Pending"}
                    </Text>
                  </HStack>
                </Box>

                {/* Gate 4: District Access */}
                <Box
                  p={2.5}
                  borderRadius="8px"
                  bg={approvedDistricts.length > 0 ? "green.50" : "red.50"}
                  border="1px solid"
                  borderColor={approvedDistricts.length > 0 ? "green.200" : "red.200"}
                  cursor="pointer"
                  onClick={() => setActiveTab(DRAWER_TABS.WORK_STATUS)}
                  _hover={{ shadow: "xs" }}
                >
                  <Text fontSize="2xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="0.3px">
                    Gate 4: District
                  </Text>
                  <HStack spacing={1.5} mt={1}>
                    {approvedDistricts.length > 0 ? (
                      <FaCheckCircle color="#16a34a" size="12px" />
                    ) : (
                      <FaClock color="#dc2626" size="12px" />
                    )}
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={approvedDistricts.length > 0 ? "green.700" : "red.700"}
                    >
                      {approvedDistricts.length > 0
                        ? `${approvedDistricts.length} District${approvedDistricts.length > 1 ? "s" : ""}`
                        : "Missing"}
                    </Text>
                  </HStack>
                </Box>

                {/* Work Status */}
                <Box
                  p={2.5}
                  borderRadius="8px"
                  bg={workStatus === "approved" ? "green.50" : workStatus === "suspended" ? "red.50" : "orange.50"}
                  border="1px solid"
                  borderColor={workStatus === "approved" ? "green.200" : workStatus === "suspended" ? "red.200" : "orange.200"}
                  cursor="pointer"
                  onClick={() => setActiveTab(DRAWER_TABS.WORK_STATUS)}
                  _hover={{ shadow: "xs" }}
                >
                  <Text fontSize="2xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="0.3px">
                    Work Status
                  </Text>
                  <HStack spacing={1.5} mt={1}>
                    {workStatus === "approved" ? (
                      <FaCheckCircle color="#16a34a" size="12px" />
                    ) : workStatus === "suspended" ? (
                      <FaUserSlash color="#dc2626" size="12px" />
                    ) : (
                      <FaClock color="#ea580c" size="12px" />
                    )}
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={workStatus === "approved" ? "green.700" : workStatus === "suspended" ? "red.700" : "orange.700"}
                      textTransform="capitalize"
                    >
                      {workStatus}
                    </Text>
                  </HStack>
                </Box>
              </SimpleGrid>
            </Box>

            {eligibility.isEligible && workStatus !== "approved" && allowWorkStatus && (
              <Alert
                status="success"
                variant="subtle"
                borderRadius="12px"
                border="1px solid"
                borderColor="green.200"
                justifyContent="space-between"
                alignItems="center"
                flexWrap="wrap"
                gap={3}
                py={2.5}
                px={3.5}
              >
                <HStack spacing={2.5}>
                  <AlertIcon m={0} />
                  <Box>
                    <Text fontSize="xs" fontWeight="bold" color="green.900">
                      All 4 Gates Verified (Training, KYC, Bank &amp; District Zone Coverage)
                    </Text>
                    <Text fontSize="2xs" color="green.800">
                      Technician is eligible to go live for bookings.
                    </Text>
                  </Box>
                </HStack>
                <Button
                  size="xs"
                  colorScheme="green"
                  leftIcon={<FaCheckCircle />}
                  isLoading={actionLoading}
                  onClick={() => handleSetWorkStatusAction("approved")}
                >
                  Approve Work Status Now
                </Button>
              </Alert>
            )}

            {/* GOVERNANCE & VERIFICATION PIPELINE TRACKER */}
            <Box
              p={4}
              borderRadius="14px"
              bg="white"
              border="1px solid"
              borderColor="gray.200"
              boxShadow="xs"
            >
              <Flex justify="space-between" align="center" mb={3} flexWrap="wrap" gap={1}>
                <HStack spacing={2}>
                  <Icon as={FaClipboardList} color="teal.600" boxSize={3.5} />
                  <Text fontSize="xs" fontWeight="800" color="gray.700" textTransform="uppercase" letterSpacing="wider">
                    Verification &amp; Dispatch Pipeline
                  </Text>
                </HStack>
                <Text fontSize="2xs" color="gray.500">
                  {workStatus === "approved"
                    ? "All 4 gates cleared • Active for dispatch"
                    : eligibility.isEligible
                    ? "4 of 4 gates verified • Ready to approve"
                    : `${eligibility.completedCount} of 4 gates verified before approval`}
                </Text>
              </Flex>

              <Flex align="center" justify="space-between" position="relative" px={{ base: 1, sm: 2 }} overflowX="auto">
                {[
                  { key: "registered", label: "Registered", isDone: true, icon: FaCheckCircle, tabIndex: DRAWER_TABS.SKILLS_OPERATIONS },
                  { key: "training", label: "1. Training", isDone: Boolean(selectedTechnician.trainingCompleted), icon: FaUserGraduate, tabIndex: DRAWER_TABS.SKILLS_OPERATIONS },
                  { key: "kyc", label: "2. KYC", isDone: isKycApproved, icon: MdOutlineVerifiedUser, tabIndex: DRAWER_TABS.KYC },
                  { key: "bank", label: "3. Bank", isDone: isBankApproved, icon: FaUniversity, tabIndex: DRAWER_TABS.BANK },
                  { key: "district", label: "4. District", isDone: approvedDistricts.length > 0, icon: FaMapMarkedAlt, tabIndex: DRAWER_TABS.WORK_STATUS },
                  { key: "workStatus", label: "Work Approved", isDone: workStatus === "approved", icon: FaShieldAlt, tabIndex: DRAWER_TABS.WORK_STATUS },
                ].map((step, idx, arr) => {
                  const isDone = step.isDone;
                  const isCurrent = !isDone && (idx === 0 || arr[idx - 1].isDone);
                  return (
                    <React.Fragment key={step.key}>
                      <VStack
                        spacing={1.5}
                        align="center"
                        zIndex={1}
                        cursor="pointer"
                        onClick={() => setActiveTab(step.tabIndex)}
                        minW="52px"
                      >
                        <Flex
                          w="30px"
                          h="30px"
                          borderRadius="full"
                          bg={isDone ? "teal.500" : isCurrent ? "orange.500" : "gray.200"}
                          color="white"
                          align="center"
                          justify="center"
                          boxShadow={isDone ? "0 0 0 3px rgba(0,128,128,0.15)" : isCurrent ? "0 0 0 3px rgba(249,115,22,0.15)" : "none"}
                          transition="all 0.2s"
                        >
                          <Icon as={isDone ? FaCheck : step.icon} boxSize={isDone ? 2.5 : 3} />
                        </Flex>
                        <Text
                          fontSize="3xs"
                          fontWeight={isDone || isCurrent ? "800" : "600"}
                          color={isDone ? "teal.700" : isCurrent ? "orange.700" : "gray.500"}
                          textAlign="center"
                          lineHeight="short"
                        >
                          {step.label}
                        </Text>
                      </VStack>
                      {idx < arr.length - 1 && (
                        <Box
                          flex="1"
                          minW="12px"
                          h="2px"
                          mt="-18px"
                          bg={isDone && arr[idx + 1].isDone ? "teal.500" : "gray.200"}
                          transition="background-color 0.2s"
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </Flex>
            </Box>

            {/* STRUCTURED DETAILS & INLINE VERIFICATION TABS */}
            <Tabs
              key={selectedTechnician?._id}
              isLazy
              lazyBehavior="keepMounted"
              index={activeTab}
              onChange={(idx) => setActiveTab(idx)}
              variant="enclosed"
              colorScheme="teal"
              size="sm"
            >
              <TabList
                borderBottom="2px solid"
                borderColor="gray.100"
                overflowX="auto"
                overflowY="hidden"
                whiteSpace="nowrap"
                css={{
                  scrollbarWidth: "none",
                  msOverflowStyle: "none",
                  "&::-webkit-scrollbar": { display: "none" },
                }}
              >
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaBriefcase size="12px" />
                    <Text>Skills &amp; Operations</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <MdOutlineVerifiedUser size="14px" />
                    <Text>Gate 2: KYC Identity</Text>
                    {!isKycApproved && (
                      <Badge colorScheme="purple" fontSize="3xs" borderRadius="full" px={1.5}>
                        Action
                      </Badge>
                    )}
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <MdOutlineAccountBalance size="14px" />
                    <Text>Gate 3: Bank &amp; Payouts</Text>
                    {!isBankApproved && (
                      <Badge colorScheme="orange" fontSize="3xs" borderRadius="full" px={1.5}>
                        Action
                      </Badge>
                    )}
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaShieldAlt size="12px" />
                    <Text>Work Status &amp; Approval</Text>
                    <Badge
                      colorScheme={
                        workStatus === "approved"
                          ? "green"
                          : workStatus === "suspended"
                          ? "red"
                          : eligibility.isEligible
                          ? "teal"
                          : "orange"
                      }
                      fontSize="3xs"
                      borderRadius="full"
                      px={1.5}
                    >
                      {workStatus === "approved"
                        ? "Approved"
                        : workStatus === "suspended"
                        ? "Suspended"
                        : eligibility.isEligible
                        ? "Ready"
                        : `${eligibility.completedCount}/4`}
                    </Badge>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaBriefcase size="12px" />
                    <Text>Jobs</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaStar size="12px" />
                    <Text>Reviews</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaExclamationTriangle size="12px" />
                    <Text>Complaints</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaGavel size="12px" />
                    <Text>Penalties</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaMoneyBillWave size="12px" />
                    <Text>Wallet &amp; payouts</Text>
                  </HStack>
                </Tab>
                <Tab fontWeight="semibold" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <FaClipboardList size="12px" />
                    <Text>Requests</Text>
                  </HStack>
                </Tab>
              </TabList>

              <TabPanels>
                {/* ==================== TAB 1: SKILLS & OPERATIONS ==================== */}
                <TabPanel px={0} pt={3}>
                  <VStack spacing={3.5} align="stretch">
                    {/* Independent Gate 1 Training & Work Status Control Cards */}
                    <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3}>
                      {/* Card 1: Gate 1 Training */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        bg={selectedTechnician.trainingCompleted ? "green.50" : "orange.50"}
                        border="1px solid"
                        borderColor={selectedTechnician.trainingCompleted ? "green.200" : "orange.200"}
                      >
                        <Flex justify="space-between" align="center" mb={1.5}>
                          <HStack spacing={1.5}>
                            <FaUserGraduate color={selectedTechnician.trainingCompleted ? "#16a34a" : "#ea580c"} />
                            <Text fontSize="xs" fontWeight="bold" color="gray.800" textTransform="uppercase">
                              Gate 1: Training Status
                            </Text>
                          </HStack>
                          <Badge
                            colorScheme={selectedTechnician.trainingCompleted ? "green" : "orange"}
                            fontSize="2xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                            fontWeight="bold"
                          >
                            {selectedTechnician.trainingCompleted ? "Completed" : "Pending"}
                          </Badge>
                        </Flex>
                        <Text fontSize="2xs" color="gray.600" mb={3}>
                          Verifies technical service orientation & skill readiness (prerequisite for dispatch approval).
                        </Text>
                        <Flex justify="flex-end">
                          {allowManageTraining && (
                            <Button
                              size="xs"
                              colorScheme={selectedTechnician.trainingCompleted ? "gray" : "teal"}
                              variant={selectedTechnician.trainingCompleted ? "outline" : "solid"}
                              leftIcon={selectedTechnician.trainingCompleted ? <FaTimes /> : <FaCheck />}
                              onClick={() => handleToggleTrainingAction(!selectedTechnician.trainingCompleted)}
                              isLoading={actionLoading}
                            >
                              {selectedTechnician.trainingCompleted ? "Mark Incomplete" : "Approve Training"}
                            </Button>
                          )}
                        </Flex>
                      </Box>

                      {/* Card 2: Work Status & Approval Readiness Summary */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        bg={workStatus === "approved" ? "green.50" : eligibility.isEligible ? "teal.50" : "orange.50"}
                        border="1px solid"
                        borderColor={workStatus === "approved" ? "green.200" : eligibility.isEligible ? "teal.200" : "orange.200"}
                      >
                        <Flex justify="space-between" align="center" mb={1.5}>
                          <HStack spacing={1.5}>
                            <FaShieldAlt
                              color={workStatus === "approved" ? "#16a34a" : eligibility.isEligible ? "#008080" : "#ea580c"}
                              size="13px"
                            />
                            <Text fontSize="xs" fontWeight="bold" color="gray.800" textTransform="uppercase">
                              Work Status (Field Dispatch)
                            </Text>
                          </HStack>
                          <Badge
                            colorScheme={
                              workStatus === "approved"
                                ? "green"
                                : workStatus === "suspended"
                                ? "red"
                                : eligibility.isEligible
                                ? "teal"
                                : "orange"
                            }
                            fontSize="2xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                            fontWeight="bold"
                          >
                            {workStatus ? workStatus.charAt(0).toUpperCase() + workStatus.slice(1) : "Pending"}
                          </Badge>
                        </Flex>
                        <Text fontSize="2xs" color="gray.600" mb={3}>
                          {workStatus === "approved"
                            ? "Technician is active and eligible for live bookings."
                            : eligibility.isEligible
                            ? "All 4 gates verified! Ready for approval in Work Status & Approval."
                            : `${eligibility.completedCount} of 4 gates verified. Complete remaining gates in Work Status & Approval.`}
                        </Text>
                        <Flex justify="flex-end" gap={2} flexWrap="wrap">
                          <Button
                            size="xs"
                            variant="outline"
                            colorScheme="teal"
                            rightIcon={<FaArrowRight fontSize="9px" />}
                            onClick={() => setActiveTab(DRAWER_TABS.WORK_STATUS)}
                          >
                            Work Status &amp; Approval
                          </Button>
                          {allowWorkStatus && eligibility.isEligible && workStatus !== "approved" && (
                            <Button
                              size="xs"
                              colorScheme="green"
                              leftIcon={<FaCheckCircle />}
                              onClick={() => handleSetWorkStatusAction("approved")}
                              isLoading={actionLoading}
                            >
                              Approve Now
                            </Button>
                          )}
                        </Flex>
                      </Box>
                    </SimpleGrid>

                    <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3}>
                      {/* Professional Metrics Card */}
                      <Box p={4} border="1px solid #e2e8f0" borderRadius="10px" bg="white" boxShadow="xs">
                        <Flex align="center" gap={1.5} mb={3}>
                          <FaTools size="12px" color="#008080" />
                          <Text fontSize="xs" fontWeight="bold" color="gray.700" letterSpacing="wider">
                            PROFESSIONAL METRICS & SKILLS
                          </Text>
                        </Flex>
                        <VStack align="stretch" spacing={2.5} fontSize="xs">
                          <Flex justify="space-between" align="center">
                            <Text color="gray.600" fontWeight="medium">Specialization:</Text>
                            <Badge colorScheme="teal" px={2.5} py={0.5} borderRadius="md" fontWeight="bold">
                              {techSpecialization}
                            </Badge>
                          </Flex>

                          <Flex justify="space-between" align="center">
                            <Text color="gray.600" fontWeight="medium">Experience in Trade:</Text>
                            <Text fontWeight="bold" color="gray.800">
                              {expYears} Years
                            </Text>
                          </Flex>

                          <Flex justify="space-between" align="center">
                            <Text color="gray.600" fontWeight="medium">Completed Jobs:</Text>
                            <Text fontWeight="bold" color="gray.800">
                              {selectedTechnician.totalJobsCompleted || selectedTechnician.jobStats?.completed || 0}
                            </Text>
                          </Flex>

                          <Flex justify="space-between" align="center">
                            <Text color="gray.600" fontWeight="medium">Rating & Feedback:</Text>
                            <HStack spacing={1} color="gray.800" fontWeight="semibold">
                              <FaStar color="#f59e0b" size="12px" />
                              <Text>
                                {selectedTechnician.rating?.avg ? Number(selectedTechnician.rating.avg).toFixed(1) : "0.0"}
                              </Text>
                              <Text color="gray.500" fontSize="2xs">
                                ({selectedTechnician.rating?.count || 0} reviews)
                              </Text>
                            </HStack>
                          </Flex>

                          {/* Verified Capabilities & Skills */}
                          {(() => {
                            const rawSkills = Array.isArray(selectedTechnician.skills) ? selectedTechnician.skills : [];
                            const parsedSkills = rawSkills
                              .map((s) => {
                                if (!s) return null;
                                if (typeof s === "string") {
                                  const str = s.trim();
                                  if (!str || str.toLowerCase() === "skill") return null;
                                  return { name: str, experience: "" };
                                }

                                let serviceName = "";
                                if (s.serviceId && typeof s.serviceId === "object") {
                                  serviceName = s.serviceId.serviceName || s.serviceId.name || "";
                                }

                                if (!serviceName) {
                                  serviceName = s.serviceName || s.skillName || "";
                                }

                                // Lookup by ID in servicesList
                                if (!serviceName) {
                                  const idToFind = String(
                                    (typeof s.serviceId === "object" ? s.serviceId?._id || s.serviceId?.id : s.serviceId) ||
                                    s.id ||
                                    s._id ||
                                    ""
                                  );
                                  if (idToFind && Array.isArray(servicesList) && servicesList.length > 0) {
                                    const match = servicesList.find((svc) => String(svc._id || svc.id) === idToFind);
                                    if (match) {
                                      serviceName = match.serviceName || match.name || "";
                                    }
                                  }
                                }

                                // Check other candidate fields, but ignore literal "SKILL"
                                if (!serviceName) {
                                  const candidate = s.name || s.skill || s.title || s.categoryName || "";
                                  if (candidate && candidate.toLowerCase() !== "skill") {
                                    serviceName = candidate;
                                  }
                                }

                                if (!serviceName || serviceName.toLowerCase() === "skill") return null;

                                const exp =
                                  typeof s.experienceYears === "number" && s.experienceYears > 0
                                    ? `${s.experienceYears} ${s.experienceYears === 1 ? "yr" : "yrs"}`
                                    : typeof s.experience === "string"
                                    ? s.experience
                                    : "";
                                return { name: serviceName.trim(), experience: exp };
                              })
                              .filter(Boolean);

                            const displaySkills =
                              parsedSkills.length > 0
                                ? parsedSkills
                                : selectedTechnician.specialization && selectedTechnician.specialization !== "General"
                                ? [{ name: selectedTechnician.specialization, experience: selectedTechnician.experience || "" }]
                                : [];

                            if (displaySkills.length === 0) {
                              return (
                                <Box pt={2} borderTop="1px dashed" borderColor="gray.100">
                                  <Text color="gray.600" fontWeight="medium" mb={1}>
                                    Verified Capabilities:
                                  </Text>
                                  <Text fontSize="xs" color="gray.500" fontStyle="italic">
                                    No verified service skills mapped
                                  </Text>
                                </Box>
                              );
                            }

                            return (
                              <Box pt={2} borderTop="1px dashed" borderColor="gray.100">
                                <Text color="gray.600" fontWeight="medium" mb={1.5}>
                                  Verified Capabilities:
                                </Text>
                                <Flex wrap="wrap" gap={2} align="center">
                                  {displaySkills.map((s, idx) => (
                                    <Badge
                                      key={idx}
                                      colorScheme="teal"
                                      variant="subtle"
                                      px={2.5}
                                      py={1}
                                      borderRadius="md"
                                      display="inline-flex"
                                      alignItems="center"
                                      gap={1.5}
                                      fontSize="xs"
                                      fontWeight="700"
                                      m="0 !important"
                                    >
                                      <Icon as={FaWrench} color="teal.600" boxSize={2.5} />
                                      <Text as="span">{s.name}</Text>
                                      {s.experience && (
                                        <Text as="span" color="gray.500" fontSize="2xs" fontWeight="500">
                                          • {s.experience}
                                        </Text>
                                      )}
                                    </Badge>
                                  ))}
                                </Flex>
                              </Box>
                            );
                          })()}

                          {selectedTechnician.createdAt && (
                            <Flex justify="space-between" align="center" pt={2} borderTop="1px dashed" borderColor="gray.100">
                              <Text color="gray.600" fontWeight="medium">Registration Date:</Text>
                              <HStack spacing={1} color="gray.700">
                                <FaCalendarAlt size="11px" color="#64748B" />
                                <Text>
                                  {new Date(selectedTechnician.createdAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </Text>
                              </HStack>
                            </Flex>
                          )}
                        </VStack>
                      </Box>

                      {/* Geographic Coverage Card */}
                      <Box p={4} border="1px solid #e2e8f0" borderRadius="10px" bg="white" boxShadow="xs">
                        <Flex align="center" gap={1.5} mb={3}>
                          <FaMapMarkerAlt size="12px" color="#008080" />
                          <Text fontSize="xs" fontWeight="bold" color="gray.700" letterSpacing="wider">
                            OPERATIONAL COVERAGE & BASE
                          </Text>
                        </Flex>
                        <VStack align="stretch" spacing={2.5} fontSize="xs">
                          <Box>
                            <Text color="gray.600" fontWeight="medium" mb={2}>
                              Approved Operational Range:
                            </Text>
                            {approvedDistricts.length > 0 ? (
                              <VStack align="flex-start" spacing={2} w="100%">
                                {approvedDistricts.map((district) => {
                                  const rawName = district.name || "";
                                  const cleanBase = rawName.replace(/\s+Operational\s+Range$/i, "").trim();
                                  const displayLabel = cleanBase ? `${cleanBase} Operational Range` : rawName;
                                  return (
                                    <Badge
                                      key={district.id || district.name}
                                      colorScheme="teal"
                                      variant="subtle"
                                      px={3}
                                      py={1.5}
                                      borderRadius="md"
                                      display="inline-flex"
                                      alignItems="center"
                                      gap={1.5}
                                      fontSize="xs"
                                      fontWeight="700"
                                      maxW="100%"
                                      m="0 !important"
                                      alignSelf="flex-start"
                                      title={district.name}
                                    >
                                      <Icon as={FaMapMarkerAlt} boxSize="11px" flexShrink={0} />
                                      <Text as="span" isTruncated maxW="280px">{displayLabel}</Text>
                                    </Badge>
                                  );
                                })}
                              </VStack>
                            ) : (
                              <Badge colorScheme="orange" px={2.5} py={1} borderRadius="md" m="0 !important">
                                Coverage Pending
                              </Badge>
                            )}
                            <Text fontSize="2xs" color="gray.500" mt={2}>
                              Coverage districts authorize dispatch assignment in the booking scheduler.
                            </Text>
                          </Box>

                          <Box pt={2} borderTop="1px dashed" borderColor="gray.100">
                            <Text color="gray.600" fontWeight="medium" mb={1}>
                              Instant Job Radius:
                            </Text>
                            <HStack spacing={2}>
                              <Input
                                size="sm"
                                type="number"
                                min={1}
                                max={100}
                                step={1}
                                w="90px"
                                value={radiusInput}
                                onChange={(e) => setRadiusInput(e.target.value)}
                                isDisabled={!allowManageDistrictCoverage || radiusSaving}
                                aria-label="Instant job radius in km"
                              />
                              <Text color="gray.600">km</Text>
                              {allowManageDistrictCoverage && (
                                <Button
                                  size="xs"
                                  colorScheme="teal"
                                  onClick={handleSaveRadius}
                                  isLoading={radiusSaving}
                                  isDisabled={Number(radiusInput) === currentRadiusKm}
                                >
                                  Save
                                </Button>
                              )}
                            </HStack>
                            <Text fontSize="2xs" color="gray.500" mt={1}>
                              Instant jobs farther than this (straight line) are not offered. Scheduled jobs use the districts above. Default 10 km.
                            </Text>
                          </Box>

                          <Box pt={2} borderTop="1px dashed" borderColor="gray.100">
                            <Text color="gray.600" fontWeight="medium" mb={0.5}>
                              Residential / Service Address:
                            </Text>
                            <Text color="gray.700" lineHeight="short">
                              {techAddress}
                            </Text>
                          </Box>
                        </VStack>
                      </Box>
                    </SimpleGrid>
                  </VStack>
                </TabPanel>

                {/* ==================== TAB 2: INLINE GATE 2: KYC IDENTITY VERIFICATION ==================== */}
                <TabPanel px={0} pt={3}>
                  <Box p={{ base: 3.5, md: 4 }} border="1px solid #e2e8f0" borderRadius="12px" bg="white" boxShadow="xs">
                    {/* Header bar with Status & Unmask / Edit actions */}
                    <Flex justify="space-between" align="center" mb={3.5} pb={2.5} borderBottom="1px solid" borderColor="gray.100" flexWrap="wrap" gap={2}>
                      <Box>
                        <Flex align="center" gap={2}>
                          <Icon
                            as={isKycApproved ? FaCheckCircle : activeKycRec?.verificationStatus === "rejected" ? FaTimesCircle : MdOutlinePending}
                            color={isKycApproved ? "green.600" : activeKycRec?.verificationStatus === "rejected" ? "red.600" : "purple.600"}
                            boxSize="18px"
                          />
                          <Text fontSize="sm" fontWeight="bold" color="gray.800">
                            {isKycApproved ? "Already Verified (KYC Approved)" : activeKycRec?.verificationStatus === "rejected" ? "KYC Rejected" : "KYC Pending Verification"}
                          </Text>
                        </Flex>
                        {activeKycRec?.verifiedAt && (
                          <Text fontSize="2xs" color="gray.500" mt={0.5}>
                            Verified Date: {new Date(activeKycRec.verifiedAt).toLocaleDateString()}
                          </Text>
                        )}
                      </Box>

                      <HStack spacing={2}>
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={isUnmaskedPII ? <FaLock /> : <FaUnlock />}
                          colorScheme={isUnmaskedPII ? "purple" : "gray"}
                          onClick={handleToggleUnmaskedPII}
                          isLoading={kycLoading}
                        >
                          {isUnmaskedPII ? "Mask PII" : "Unmask Full PII"}
                        </Button>

                        <Button
                          size="xs"
                          variant="outline"
                          colorScheme="teal"
                          leftIcon={<FaEdit />}
                          onClick={() => setIsEditingKyc(!isEditingKyc)}
                        >
                          {isEditingKyc ? "Cancel Edit" : "Edit Numbers"}
                        </Button>
                      </HStack>
                    </Flex>

                    {activeKycRec?.rejectionReason && (
                      <Box p={3} mb={3} bg="red.50" border="1px solid" borderColor="red.200" borderRadius="8px">
                        <Text fontSize="xs" fontWeight="bold" color="red.700">
                          Rejection Reason:
                        </Text>
                        <Text fontSize="xs" color="red.600" mt={0.5}>
                          {activeKycRec.rejectionReason}
                        </Text>
                      </Box>
                    )}

                    {/* Missing Documents Alert */}
                    {!hasIdentityDocs && !isKycApproved && (
                      <Flex p={3} mb={3.5} bg="orange.50" border="1px solid" borderColor="orange.300" borderRadius="8px" align="center" gap={2}>
                        <Icon as={FaExclamationTriangle} color="orange.700" boxSize="18px" flexShrink={0} />
                        <Box>
                          <Text fontSize="xs" fontWeight="bold" color="orange.800">
                            Missing Identity Documents
                          </Text>
                          <Text fontSize="xs" color="orange.700">
                            Technician has not uploaded required identity documents. Document uploads are required before verification approval.
                          </Text>
                        </Box>
                      </Flex>
                    )}

                    {/* Inline Edit Form for KYC Numbers */}
                    {isEditingKyc ? (
                      <Box p={3.5} mb={3.5} bg="teal.50" borderRadius="10px" border="1px solid" borderColor="teal.200">
                        <Text fontSize="xs" fontWeight="bold" color="teal.900" mb={2}>
                          Edit Government Document Numbers:
                        </Text>
                        <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3}>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Aadhaar Number</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={kycEditForm.aadhaarNumber}
                              onChange={(e) => setKycEditForm({ ...kycEditForm, aadhaarNumber: e.target.value })}
                              placeholder="12 digit Aadhaar"
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">PAN Number</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={kycEditForm.panNumber}
                              onChange={(e) => setKycEditForm({ ...kycEditForm, panNumber: e.target.value.toUpperCase() })}
                              placeholder="10 char PAN"
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Driving License</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={kycEditForm.drivingLicenseNumber}
                              onChange={(e) => setKycEditForm({ ...kycEditForm, drivingLicenseNumber: e.target.value })}
                              placeholder="DL Number"
                            />
                          </FormControl>
                        </SimpleGrid>
                        <HStack spacing={2} justify="flex-end" mt={3}>
                          <Button size="xs" variant="ghost" onClick={() => setIsEditingKyc(false)}>
                            Cancel
                          </Button>
                          <Button size="xs" colorScheme="teal" onClick={handleSaveKycNumbers} isLoading={savingKycEdit}>
                            Save Numbers
                          </Button>
                        </HStack>
                      </Box>
                    ) : (
                      /* Document Preview Cards Grid */
                      <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3} mb={4}>
                        {/* Aadhaar */}
                        <Box p={3} border="1px solid" borderColor="gray.200" borderRadius="10px">
                          <Text fontSize="xs" fontWeight="bold" color="gray.600" mb={1.5}>
                            AADHAAR CARD
                          </Text>
                          {docs.aadhaarUrl ? (
                            <Box borderRadius="6px" overflow="hidden" border="1px solid #eee">
                              <Image
                                src={getImageUrl ? getImageUrl(docs.aadhaarUrl) : docs.aadhaarUrl}
                                alt="Aadhaar"
                                w="100%"
                                h="120px"
                                objectFit="cover"
                                cursor="pointer"
                                fallback={
                                  <Flex h="120px" bg="gray.100" align="center" justify="center" p={2} textAlign="center">
                                    <Text fontSize="2xs" color="gray.500">Image file not on server</Text>
                                  </Flex>
                                }
                                onClick={() => window.open(getImageUrl ? getImageUrl(docs.aadhaarUrl) : docs.aadhaarUrl, "_blank")}
                              />
                              <Button
                                size="xs"
                                w="100%"
                                variant="ghost"
                                colorScheme="purple"
                                as="a"
                                href={getImageUrl ? getImageUrl(docs.aadhaarUrl) : docs.aadhaarUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                View Full Size
                              </Button>
                            </Box>
                          ) : (
                            <Flex h="120px" bg="gray.50" align="center" justify="center" border="1px dashed #cbd5e1" borderRadius="6px">
                              <Text fontSize="xs" color="gray.500">Not Uploaded</Text>
                            </Flex>
                          )}
                          <Text fontSize="2xs" color="gray.500" mt={2} textTransform="uppercase">
                            Aadhaar Number
                          </Text>
                          <Text fontSize="xs" fontWeight="bold" fontFamily="monospace">
                            {activeKycRec?.aadhaarNumber ? (
                              isUnmaskedPII
                                ? activeKycRec.aadhaarNumber
                                : `•••• •••• ${String(activeKycRec.aadhaarNumber).slice(-4)}`
                            ) : "N/A"}
                          </Text>
                        </Box>

                        {/* PAN */}
                        <Box p={3} border="1px solid" borderColor="gray.200" borderRadius="10px">
                          <Text fontSize="xs" fontWeight="bold" color="gray.600" mb={1.5}>
                            PAN CARD
                          </Text>
                          {docs.panUrl ? (
                            <Box borderRadius="6px" overflow="hidden" border="1px solid #eee">
                              <Image
                                src={getImageUrl ? getImageUrl(docs.panUrl) : docs.panUrl}
                                alt="PAN"
                                w="100%"
                                h="120px"
                                objectFit="cover"
                                cursor="pointer"
                                fallback={
                                  <Flex h="120px" bg="gray.100" align="center" justify="center" p={2} textAlign="center">
                                    <Text fontSize="2xs" color="gray.500">Image file not on server</Text>
                                  </Flex>
                                }
                                onClick={() => window.open(getImageUrl ? getImageUrl(docs.panUrl) : docs.panUrl, "_blank")}
                              />
                              <Button
                                size="xs"
                                w="100%"
                                variant="ghost"
                                colorScheme="purple"
                                as="a"
                                href={getImageUrl ? getImageUrl(docs.panUrl) : docs.panUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                View Full Size
                              </Button>
                            </Box>
                          ) : (
                            <Flex h="120px" bg="gray.50" align="center" justify="center" border="1px dashed #cbd5e1" borderRadius="6px">
                              <Text fontSize="xs" color="gray.500">Not Uploaded</Text>
                            </Flex>
                          )}
                          <Text fontSize="2xs" color="gray.500" mt={2} textTransform="uppercase">
                            PAN Number
                          </Text>
                          <Text fontSize="xs" fontWeight="bold" fontFamily="monospace">
                            {activeKycRec?.panNumber ? (
                              isUnmaskedPII
                                ? activeKycRec.panNumber
                                : `${String(activeKycRec.panNumber).slice(0, 5)}••••${String(activeKycRec.panNumber).slice(-1)}`
                            ) : "N/A"}
                          </Text>
                        </Box>

                        {/* DL */}
                        <Box p={3} border="1px solid" borderColor="gray.200" borderRadius="10px">
                          <Text fontSize="xs" fontWeight="bold" color="gray.600" mb={1.5}>
                            DRIVING LICENSE
                          </Text>
                          {docs.dlUrl ? (
                            <Box borderRadius="6px" overflow="hidden" border="1px solid #eee">
                              <Image
                                src={getImageUrl ? getImageUrl(docs.dlUrl) : docs.dlUrl}
                                alt="Driving License"
                                w="100%"
                                h="120px"
                                objectFit="cover"
                                cursor="pointer"
                                fallback={
                                  <Flex h="120px" bg="gray.100" align="center" justify="center" p={2} textAlign="center">
                                    <Text fontSize="2xs" color="gray.500">Image file not on server</Text>
                                  </Flex>
                                }
                                onClick={() => window.open(getImageUrl ? getImageUrl(docs.dlUrl) : docs.dlUrl, "_blank")}
                              />
                              <Button
                                size="xs"
                                w="100%"
                                variant="ghost"
                                colorScheme="purple"
                                as="a"
                                href={getImageUrl ? getImageUrl(docs.dlUrl) : docs.dlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                View Full Size
                              </Button>
                            </Box>
                          ) : (
                            <Flex h="120px" bg="gray.50" align="center" justify="center" border="1px dashed #cbd5e1" borderRadius="6px">
                              <Text fontSize="xs" color="gray.500">Not Uploaded</Text>
                            </Flex>
                          )}
                          <Text fontSize="2xs" color="gray.500" mt={2} textTransform="uppercase">
                            DL Number
                          </Text>
                          <Text fontSize="xs" fontWeight="bold" fontFamily="monospace">
                            {activeKycRec?.drivingLicenseNumber || "N/A"}
                          </Text>
                        </Box>
                      </SimpleGrid>
                    )}

                    {/* KYC 6/6 Readiness Checklist & Decision Toolbar */}
                    <Box pt={3} borderTop="1px solid" borderColor="gray.100">
                      {!isKycApproved && (
                        <Box
                          mb={3}
                          p={3}
                          borderRadius="10px"
                          bg={kycChecklist.isCompleteForApproval ? "green.50" : "orange.50"}
                          border="1px solid"
                          borderColor={kycChecklist.isCompleteForApproval ? "green.200" : "orange.200"}
                        >
                          <Flex justify="space-between" align="center" mb={2} flexWrap="wrap" gap={2}>
                            <Text fontSize="xs" fontWeight="bold" color={kycChecklist.isCompleteForApproval ? "green.800" : "orange.900"}>
                              {kycChecklist.isCompleteForApproval
                                ? "6/6 Required Identity Fields & Images Complete"
                                : `Missing ${kycChecklist.missingCount} Required KYC Item${kycChecklist.missingCount === 1 ? "" : "s"} Before Approval`}
                            </Text>
                            {!kycChecklist.isCompleteForApproval && allowVerifyKyc && !isEditingKyc && (
                              <Button
                                size="xs"
                                variant="outline"
                                colorScheme="purple"
                                leftIcon={<FaEdit />}
                                onClick={() => setIsEditingKyc(true)}
                              >
                                Fill Missing Numbers
                              </Button>
                            )}
                          </Flex>
                          <SimpleGrid columns={{ base: 2, sm: 3 }} spacing={1.5}>
                            {kycChecklist.items.map((item) => (
                              <HStack key={item.key} spacing={1.5} fontSize="2xs">
                                {item.passed ? (
                                  <FaCheckCircle color="#16a34a" size="11px" />
                                ) : (
                                  <FaTimesCircle color="#dc2626" size="11px" />
                                )}
                                <Text color={item.passed ? "green.800" : "red.700"} fontWeight={item.passed ? "medium" : "bold"}>
                                  {item.label}
                                </Text>
                              </HStack>
                            ))}
                          </SimpleGrid>
                        </Box>
                      )}
                      {showKycRejection ? (
                        <Box p={3} bg="red.50" borderRadius="8px" border="1px solid" borderColor="red.200">
                          <Text fontSize="xs" fontWeight="bold" color="red.800" mb={1.5}>
                            Reason for KYC Rejection:
                          </Text>
                          <Textarea
                            size="sm"
                            bg="white"
                            placeholder="Specify why documents are rejected (e.g. Blurry photo, mismatched name...)"
                            value={kycRejectionReason}
                            onChange={(e) => setKycRejectionReason(e.target.value)}
                            mb={2}
                          />
                          <HStack justify="flex-end" spacing={2}>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => {
                                setShowKycRejection(false);
                                setKycRejectionReason("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="xs"
                              colorScheme="red"
                              onClick={() => handleVerifyKycDecision("rejected")}
                              isLoading={kycLoading}
                            >
                              Confirm Rejection
                            </Button>
                          </HStack>
                        </Box>
                      ) : allowVerifyKyc ? (
                        <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                          <Button
                            size="sm"
                            colorScheme="red"
                            variant="outline"
                            onClick={() => setShowKycRejection(true)}
                          >
                            Reject KYC
                          </Button>

                          <Tooltip
                            label={
                              !hasIdentityDocs && !isKycApproved
                                ? `Cannot approve: Missing ${kycChecklist.missingFields.join(", ")}`
                                : ""
                            }
                            hasArrow
                            isDisabled={hasIdentityDocs || isKycApproved}
                          >
                            <Button
                              size="sm"
                              colorScheme={isKycApproved ? "teal" : "green"}
                              leftIcon={<FaCheckCircle />}
                              isDisabled={!hasIdentityDocs && !isKycApproved}
                              onClick={() => handleVerifyKycDecision("approved")}
                              isLoading={kycLoading}
                            >
                              {isKycApproved ? "Already Verified ✓" : "Approve (Verify Identity)"}
                            </Button>
                          </Tooltip>
                        </Flex>
                      ) : (
                        <Alert status="info" borderRadius="8px" fontSize="xs">
                          <AlertIcon />
                          <Text>
                            Bank account verification and payout account edits are restricted to <strong>Owner</strong> accounts.
                          </Text>
                        </Alert>
                      )}
                    </Box>
                  </Box>
                </TabPanel>

                {/* ==================== TAB 3: INLINE GATE 3: BANK & PAYOUT VERIFICATION ==================== */}
                <TabPanel px={0} pt={3}>
                  {/* 1. LIVE WALLET BALANCES & GOVERNANCE */}
                  <Box p={{ base: 3.5, md: 4 }} mb={4} border="1px solid #e2e8f0" borderRadius="12px" bg="white" boxShadow="xs">
                    <Flex justify="space-between" align="center" mb={3} pb={2} borderBottom="1px solid" borderColor="gray.100" flexWrap="wrap" gap={2}>
                      <HStack spacing={2}>
                        <Icon as={FaWallet} color="purple.600" boxSize="18px" />
                        <Box>
                          <Text fontSize="sm" fontWeight="bold" color="gray.800">
                            Technician Wallet & Balance Overview
                          </Text>
                          <Text fontSize="2xs" color="gray.500">
                            Real-time ledger balances, reserves, and payout governance
                          </Text>
                        </Box>
                      </HStack>

                      <HStack spacing={2}>
                        {isOwner && (
                          <Button
                            size="xs"
                            variant="outline"
                            colorScheme={walletOverview?.payoutStatus?.payoutBlocked ? "green" : "orange"}
                            leftIcon={walletOverview?.payoutStatus?.payoutBlocked ? <FaUnlock /> : <FaLock />}
                            onClick={handleToggleFreezeDrawer}
                            isLoading={freezeLoading}
                          >
                            {walletOverview?.payoutStatus?.payoutBlocked ? "Unfreeze Payouts" : "Freeze Payouts (Hold)"}
                          </Button>
                        )}
                        {isOwner && (
                          <Button
                            size="xs"
                            variant="ghost"
                            colorScheme="purple"
                            leftIcon={<FaMoneyBillWave />}
                            onClick={() => window.open("#/owner/technician-payouts", "_blank")}
                          >
                            Payouts Console
                          </Button>
                        )}
                      </HStack>
                    </Flex>

                    {/* Realtime Wallet Error Alert */}
                    {walletError && (
                      <Alert status="warning" size="xs" borderRadius="8px" mb={3} p={2}>
                        <AlertIcon boxSize="12px" />
                        <Box flex="1" fontSize="2xs">
                          Could not refresh live wallet balance. Showing cached profile balances.
                        </Box>
                        <Button size="2xs" variant="ghost" colorScheme="orange" onClick={loadWallet}>
                          Retry
                        </Button>
                      </Alert>
                    )}

                    {/* 4-Stat Metric Grid */}
                    <SimpleGrid columns={{ base: 2, sm: 4 }} spacing={3} mb={3}>
                      <Box p={3} bg="teal.50" borderRadius="10px" border="1px solid" borderColor="teal.100">
                        <Text fontSize="3xs" fontWeight="bold" color="teal.800" textTransform="uppercase">
                          Available Balance
                        </Text>
                        <Text fontSize="lg" fontWeight="black" color="teal.900" mt={0.5}>
                          {walletLoading ? (
                            <Spinner size="xs" />
                          ) : (
                            `₹${(
                              Number(
                                walletOverview?.wallet?.availableBalancePaise ??
                                (walletOverview?.balances?.availableBalance != null
                                  ? walletOverview.balances.availableBalance * 100
                                  : selectedTechnician?.availableBalancePaise != null
                                  ? Number(selectedTechnician.availableBalancePaise)
                                  : (Number(selectedTechnician?.walletBalance) || 0) * 100)
                              ) / 100
                            ).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
                          )}
                        </Text>
                        <Text fontSize="3xs" color="teal.700" mt={0.5}>Ready for Payout</Text>
                      </Box>

                      <Box p={3} bg="blue.50" borderRadius="10px" border="1px solid" borderColor="blue.100">
                        <Text fontSize="3xs" fontWeight="bold" color="blue.800" textTransform="uppercase">
                          In-Flight / Reserved
                        </Text>
                        <Text fontSize="lg" fontWeight="black" color="blue.900" mt={0.5}>
                          {walletLoading ? (
                            <Spinner size="xs" />
                          ) : (
                            `₹${((Number(
                              walletOverview?.wallet?.inTransitPaise ??
                              walletOverview?.wallet?.reservedBalancePaise ??
                              walletOverview?.balances?.reservedBalancePaise ??
                              selectedTechnician?.reservedBalancePaise ??
                              0
                            )) / 100).toFixed(2)}`
                          )}
                        </Text>
                        <Text fontSize="3xs" color="blue.700" mt={0.5}>Pending Requests</Text>
                      </Box>

                      <Box p={3} bg="purple.50" borderRadius="10px" border="1px solid" borderColor="purple.100">
                        <Text fontSize="3xs" fontWeight="bold" color="purple.800" textTransform="uppercase">
                          Retention Reserve
                        </Text>
                        <Text fontSize="lg" fontWeight="black" color="purple.900" mt={0.5}>
                          {walletLoading ? (
                            <Spinner size="xs" />
                          ) : (
                            `₹${((Number(
                              walletOverview?.wallet?.reserveBalancePaise ??
                              walletOverview?.balances?.reserveBalancePaise ??
                              selectedTechnician?.reserveBalancePaise ??
                              0
                            )) / 100).toFixed(2)}`
                          )}
                        </Text>
                        <Text fontSize="3xs" color="purple.700" mt={0.5}>Quality Guarantee</Text>
                      </Box>

                      <Box p={3} bg="orange.50" borderRadius="10px" border="1px solid" borderColor="orange.100">
                        <Text fontSize="3xs" fontWeight="bold" color="orange.800" textTransform="uppercase">
                          Outstanding Dues
                        </Text>
                        <Text fontSize="lg" fontWeight="black" color="orange.900" mt={0.5}>
                          {walletLoading ? (
                            <Spinner size="xs" />
                          ) : (
                            `₹${((Number(
                              walletOverview?.wallet?.outstandingDuesPaise ??
                              walletOverview?.balances?.outstandingDuesPaise ??
                              selectedTechnician?.outstandingDuesPaise ??
                              0
                            )) / 100).toFixed(2)}`
                          )}
                        </Text>
                        <Text fontSize="3xs" color="orange.700" mt={0.5}>Clawbacks / Penalties</Text>
                      </Box>
                    </SimpleGrid>

                    {/* Dues Origin Explanation if dues exist */}
                    {Number(
                      walletOverview?.wallet?.outstandingDuesPaise ??
                      walletOverview?.balances?.outstandingDuesPaise ??
                      selectedTechnician?.outstandingDuesPaise ??
                      0
                    ) > 0 && (
                      <Box p={2.5} mb={3} bg="orange.50" borderRadius="8px" border="1px solid" borderColor="orange.200">
                        <Text fontSize="2xs" fontWeight="bold" color="orange.900">
                          Origin of Outstanding Dues:
                        </Text>
                        <Text fontSize="2xs" color="orange.800" mt={0.5}>
                          Dues accrue from technician cancellation fees (₹200) or post-completion customer dispute penalties (₹100) when available wallet balance was insufficient. Dues are automatically deducted as new booking payouts settle.
                        </Text>
                      </Box>
                    )}

                    {/* Payout Freeze Alert Banner if Frozen */}
                    {(walletOverview?.eligibility?.payoutBlocked ??
                      walletOverview?.payoutStatus?.payoutBlocked ??
                      selectedTechnician?.payoutBlocked) && (
                      <Box p={2.5} mb={3} bg="red.50" borderRadius="8px" border="1px solid" borderColor="red.200">
                        <Flex align="center" gap={2}>
                          <Icon as={FaLock} color="red.600" boxSize="14px" />
                          <Text fontSize="xs" fontWeight="bold" color="red.800">
                            Payouts are currently frozen for this technician.
                          </Text>
                        </Flex>
                        {(walletOverview?.eligibility?.payoutBlockedReason ??
                          walletOverview?.payoutStatus?.payoutBlockedReason ??
                          selectedTechnician?.payoutBlockedReason) && (
                          <Text fontSize="2xs" color="red.700" mt={0.5} pl={5}>
                            Reason: {walletOverview?.eligibility?.payoutBlockedReason ??
                              walletOverview?.payoutStatus?.payoutBlockedReason ??
                              selectedTechnician?.payoutBlockedReason}
                          </Text>
                        )}
                      </Box>
                    )}

                    {/* Lifetime Financial Summary */}
                    <Flex justify="space-between" align="center" bg="gray.50" px={3} py={2} borderRadius="8px" fontSize="2xs" color="gray.600">
                      <Text>
                        Lifetime Earned: <strong style={{ color: "#008080" }}>₹{((Number(walletOverview?.balances?.lifetimeEarnedPaise || selectedTechnician?.lifetimeEarnedPaise || 0)) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
                      </Text>
                      <Text>
                        Lifetime Withdrawn: <strong>₹{((Number(walletOverview?.balances?.lifetimeWithdrawnPaise || selectedTechnician?.lifetimeWithdrawnPaise || 0)) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
                      </Text>
                    </Flex>

                    {/* Mini Transaction History */}
                    {walletOverview?.recentTransactions && walletOverview.recentTransactions.length > 0 && (
                      <Box mt={3} pt={2} borderTop="1px dashed" borderColor="gray.200">
                        <Text fontSize="2xs" fontWeight="bold" color="gray.600" mb={1.5} textTransform="uppercase">
                          Recent Wallet Transactions:
                        </Text>
                        <VStack spacing={1} align="stretch">
                          {walletOverview.recentTransactions.slice(0, 5).map((txn) => {
                            const isCredit = txn.type === "credit";
                            const txnBookingId =
                              txn.bookingId?._id ||
                              txn.bookingId ||
                              (txn.referenceType === "booking" ? txn.referenceId : "");
                            const txnCustomerId = txn.customerId?._id || txn.customerId || "";
                            return (
                              <Flex key={txn._id} justify="space-between" align="center" py={1} px={2} bg="gray.50" borderRadius="6px" fontSize="2xs">
                                <HStack spacing={1.5}>
                                  <Badge colorScheme={isCredit ? "green" : "red"} fontSize="3xs" px={1}>
                                    {txn.type.toUpperCase()}
                                  </Badge>
                                  <Text color="gray.700" fontWeight="medium">
                                    {txn.source ? txn.source.toUpperCase() : "TRANSACTION"}
                                  </Text>
                                  {txnBookingId && (
                                    <RecordLink
                                      type="booking"
                                      id={txnBookingId}
                                      label={txn.bookingCode ? `#${txn.bookingCode}` : `#${String(txnBookingId).slice(-6).toUpperCase()}`}
                                      fontSize="3xs"
                                      fontFamily="mono"
                                    />
                                  )}
                                  {(txnCustomerId || txn.customerName) && (
                                    <RecordLink
                                      type="customer"
                                      id={txnCustomerId}
                                      label={txn.customerName || "Customer"}
                                      fontSize="3xs"
                                    />
                                  )}
                                </HStack>
                                <HStack spacing={2}>
                                  <Text fontWeight="bold" color={isCredit ? "green.600" : "red.600"}>
                                    {isCredit ? "+" : "-"}₹{(Number(txn.amountPaise || txn.amount * 100 || 0) / 100).toFixed(2)}
                                  </Text>
                                  <Text color="gray.500" fontSize="3xs">
                                    {new Date(txn.createdAt).toLocaleDateString()}
                                  </Text>
                                </HStack>
                              </Flex>
                            );
                          })}
                        </VStack>
                      </Box>
                    )}
                  </Box>

                  {/* 2. VERIFIED BANK DETAILS & INLINE EDIT */}
                  <Box p={{ base: 3.5, md: 4 }} border="1px solid #e2e8f0" borderRadius="12px" bg="white" boxShadow="xs">
                    {/* Header bar with Status & Edit action */}
                    <Flex justify="space-between" align="center" mb={3.5} pb={2.5} borderBottom="1px solid" borderColor="gray.100" flexWrap="wrap" gap={2}>
                      <Box>
                        <Flex align="center" gap={2}>
                          <Icon
                            as={isBankApproved ? FaCheckCircle : FaUniversity}
                            color={isBankApproved ? "green.600" : "orange.500"}
                            boxSize="18px"
                          />
                          <Text fontSize="sm" fontWeight="bold" color="gray.800">
                            {isBankApproved ? "Bank Account Verified" : "Pending Verification"}
                          </Text>
                        </Flex>
                        <Text fontSize="2xs" color="gray.500" mt={0.5}>
                          {isBankApproved ? "Bank credentials verified for settlement" : "Bank credentials require administrative verification"}
                        </Text>
                      </Box>

                      <HStack spacing={2}>
                        {canViewFullBank ? (
                          <Badge colorScheme="purple" variant="subtle" px={2} py={1} borderRadius="md">
                            Owner · Full bank access
                          </Badge>
                        ) : (
                          <Badge colorScheme="gray" variant="subtle" px={2} py={1} borderRadius="md">
                            Masked · Owner only
                          </Badge>
                        )}
                        {canReviewBank && (
                          <Button
                            size="xs"
                            variant="outline"
                            colorScheme="teal"
                            leftIcon={<FaEdit />}
                            onClick={() => setIsEditingBank(!isEditingBank)}
                          >
                            {isEditingBank ? "Cancel Edit" : "Edit Bank Details"}
                          </Button>
                        )}
                      </HStack>
                    </Flex>

                    {/* Inline Edit Form for Bank Details */}
                    {canReviewBank && isEditingBank ? (
                      <Box p={3.5} mb={3.5} bg="orange.50" borderRadius="10px" border="1px solid" borderColor="orange.200">
                        <Text fontSize="xs" fontWeight="bold" color="orange.900" mb={2}>
                          Edit Technician Bank & Payout Details:
                        </Text>
                        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Account Holder Name</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.accountHolderName}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, accountHolderName: e.target.value })}
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Bank Name</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.bankName}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, bankName: e.target.value })}
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Account Number</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.accountNumber}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, accountNumber: e.target.value })}
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">IFSC Code</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.ifscCode}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, ifscCode: e.target.value.toUpperCase() })}
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">Branch Name</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.branchName}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, branchName: e.target.value })}
                            />
                          </FormControl>
                          <FormControl size="sm">
                            <FormLabel fontSize="2xs" color="gray.600">UPI ID (VPA)</FormLabel>
                            <Input
                              size="sm"
                              bg="white"
                              value={bankEditForm.upiId}
                              onChange={(e) => setBankEditForm({ ...bankEditForm, upiId: e.target.value })}
                            />
                          </FormControl>
                        </SimpleGrid>
                        <HStack spacing={2} justify="flex-end" mt={3}>
                          <Button size="xs" variant="ghost" onClick={() => setIsEditingBank(false)}>
                            Cancel
                          </Button>
                          <Button size="xs" colorScheme="orange" onClick={handleSaveBankNumbers} isLoading={savingBankEdit}>
                            Save Bank Details
                          </Button>
                        </HStack>
                      </Box>
                    ) : (
                      /* Display Bank Details Grid */
                      (bankDetails && (bankDetails.accountHolderName || bankDetails.accountNumber || bankDetails.bankName || bankDetails.upiId)) ? (
                        <SimpleGrid columns={{ base: 1, sm: 2, md: 3 }} spacing={3} mb={4} fontSize="xs">
                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Text color="gray.500" fontWeight="medium">Account Holder</Text>
                            <Text fontWeight="bold" color="gray.800" mt={0.5}>{bankDetails.accountHolderName || "N/A"}</Text>
                          </Box>

                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Text color="gray.500" fontWeight="medium">Bank Name</Text>
                            <Text fontWeight="bold" color="gray.800" mt={0.5}>{bankDetails.bankName || "N/A"}</Text>
                          </Box>

                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Flex justify="space-between" align="center">
                              <Text color="gray.500" fontWeight="medium">Account Number</Text>
                              {bankDetails.accountNumber && (
                                <Tooltip label={copiedAccount ? "Copied!" : "Copy Account"} hasArrow>
                                  <IconButton
                                    size="xs"
                                    minW="18px"
                                    h="18px"
                                    p={0}
                                    icon={copiedAccount ? <FaCheck size="10px" color="#16a34a" /> : <FaCopy size="10px" />}
                                    variant="ghost"
                                    colorScheme={copiedAccount ? "green" : "gray"}
                                    onClick={() => {
                                      const raw = String(bankDetails.accountNumber || "");
                                      const clean = raw.replace(/\s/g, "");
                                      handleCopy(canViewFullBank ? clean : clean.slice(-4), "account");
                                    }}
                                    aria-label="Copy Account Number"
                                  />
                                </Tooltip>
                              )}
                            </Flex>
                            <Text fontWeight="bold" fontFamily="monospace" color="gray.800" mt={0.5}>
                              {(() => {
                                const raw = String(bankDetails.accountNumber || "");
                                if (!raw) return "N/A";
                                const isHash = raw.length === 64 && /^[a-f0-9]{64}$/i.test(raw);
                                if (isHash) {
                                  return canViewFullBank ? (
                                    <Badge colorScheme="red" fontSize="3xs">Plaintext Required (Re-enter)</Badge>
                                  ) : (
                                    `•••• •••• ${raw.slice(-4)}`
                                  );
                                }
                                if (canViewFullBank) {
                                  const clean = raw.replace(/\D/g, "");
                                  return clean.length >= 8 ? clean.replace(/(\d{4})/g, "$1 ").trim() : raw;
                                }
                                return `•••• •••• ${raw.slice(-4)}`;
                              })()}
                            </Text>
                          </Box>

                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Text color="gray.500" fontWeight="medium">IFSC Code</Text>
                            <Text fontWeight="bold" fontFamily="monospace" color="gray.800" mt={0.5}>
                              {canViewFullBank
                                ? bankDetails.ifscCode || "N/A"
                                : maskIfscValue(bankDetails.ifscCode) || "N/A"}
                            </Text>
                          </Box>

                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Text color="gray.500" fontWeight="medium">Branch</Text>
                            <Text fontWeight="bold" color="gray.800" mt={0.5}>
                              {bankDetails.branchName || "N/A"}
                            </Text>
                          </Box>

                          <Box p={3} bg="gray.50" borderRadius="8px" border="1px solid" borderColor="gray.100">
                            <Flex justify="space-between" align="center">
                              <Text color="gray.500" fontWeight="medium">UPI ID (VPA)</Text>
                              {bankDetails.upiId && canViewFullBank && (
                                <Tooltip label={copiedUpi ? "Copied!" : "Copy UPI"} hasArrow>
                                  <IconButton
                                    size="xs"
                                    minW="18px"
                                    h="18px"
                                    p={0}
                                    icon={copiedUpi ? <FaCheck size="10px" color="#16a34a" /> : <FaCopy size="10px" />}
                                    variant="ghost"
                                    colorScheme={copiedUpi ? "green" : "gray"}
                                    onClick={() => handleCopy(bankDetails.upiId, "upi")}
                                    aria-label="Copy UPI"
                                  />
                                </Tooltip>
                              )}
                            </Flex>
                            <Text fontWeight="bold" color="gray.800" wordBreak="break-all" mt={0.5}>
                              {canViewFullBank
                                ? bankDetails.upiId || "N/A"
                                : maskUpiValue(bankDetails.upiId) || "N/A"}
                            </Text>
                          </Box>
                        </SimpleGrid>
                      ) : (
                        <Box p={4} textAlign="center" bg="gray.50" borderRadius="8px" mb={4}>
                          <Text fontSize="xs" color="gray.500" fontStyle="italic">
                            No bank details configured for this technician.
                          </Text>
                        </Box>
                      )
                    )}

                    {/* Bank Decision Toolbar */}
                    <Box pt={3} borderTop="1px solid" borderColor="gray.100">
                      {showBankRejection ? (
                        <Box p={3} bg="red.50" borderRadius="8px" border="1px solid" borderColor="red.200">
                          <Text fontSize="xs" fontWeight="bold" color="red.800" mb={1.5}>
                            Reason for Bank Rejection:
                          </Text>
                          <Textarea
                            size="sm"
                            bg="white"
                            placeholder="Specify why bank details are rejected (e.g. Invalid account number, name mismatch...)"
                            value={bankRejectionReason}
                            onChange={(e) => setBankRejectionReason(e.target.value)}
                            mb={2}
                          />
                          <HStack justify="flex-end" spacing={2}>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => {
                                setShowBankRejection(false);
                                setBankRejectionReason("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="xs"
                              colorScheme="red"
                              onClick={() => handleVerifyBankDecision(false)}
                              isLoading={actionLoading}
                            >
                              Confirm Rejection
                            </Button>
                          </HStack>
                        </Box>
                      ) : canReviewBank ? (
                        <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                          <Button
                            size="sm"
                            colorScheme="red"
                            variant="outline"
                            onClick={() => setShowBankRejection(true)}
                          >
                            Reject Bank
                          </Button>

                          <Button
                            size="sm"
                            colorScheme={isBankApproved ? "teal" : "green"}
                            leftIcon={<FaCheckCircle />}
                            onClick={() => handleVerifyBankDecision(true)}
                            isLoading={actionLoading}
                          >
                            {isBankApproved ? "Already Verified ✓" : "Verify Bank Account"}
                          </Button>
                        </Flex>
                      ) : (
                        <Alert status="info" borderRadius="8px" fontSize="xs">
                          <AlertIcon />
                          <Text>
                            Bank account verification and payout account edits are restricted to <strong>Owner</strong> accounts.
                          </Text>
                        </Alert>
                      )}
                    </Box>
                  </Box>
                </TabPanel>

                {/* ==================== TAB 4: DEDICATED WORK STATUS & APPROVAL SECTION ==================== */}
                <TabPanel px={0} pt={3}>
                  <VStack spacing={4} align="stretch">
                    {/* Readiness Overview & Validation Banner */}
                    <Box
                      p={4}
                      border="1px solid"
                      borderColor={
                        workStatus === "approved"
                          ? "green.200"
                          : workStatus === "suspended"
                          ? "red.200"
                          : eligibility.isEligible
                          ? "teal.200"
                          : "orange.200"
                      }
                      borderRadius="14px"
                      bg={
                        workStatus === "approved"
                          ? "green.50"
                          : workStatus === "suspended"
                          ? "red.50"
                          : "white"
                      }
                      boxShadow="xs"
                    >
                      <Flex justify="space-between" align="center" flexWrap="wrap" gap={2} mb={3}>
                        <HStack spacing={2.5}>
                          <Flex
                            w="36px"
                            h="36px"
                            borderRadius="10px"
                            bg={
                              workStatus === "approved"
                                ? "green.100"
                                : workStatus === "suspended"
                                ? "red.100"
                                : eligibility.isEligible
                                ? "teal.50"
                                : "orange.50"
                            }
                            color={
                              workStatus === "approved"
                                ? "green.700"
                                : workStatus === "suspended"
                                ? "red.600"
                                : eligibility.isEligible
                                ? "teal.600"
                                : "orange.600"
                            }
                            align="center"
                            justify="center"
                          >
                            <Icon
                              as={
                                workStatus === "approved"
                                  ? FaCheckCircle
                                  : workStatus === "suspended"
                                  ? FaUserSlash
                                  : FaShieldAlt
                              }
                              boxSize={4}
                            />
                          </Flex>
                          <Box>
                            <HStack spacing={2} flexWrap="wrap">
                              <Text fontSize="sm" fontWeight="800" color="gray.800">
                                Work Status &amp; Field Dispatch Approval
                              </Text>
                              <Badge
                                colorScheme={
                                  workStatus === "approved"
                                    ? "green"
                                    : workStatus === "suspended"
                                    ? "red"
                                    : "orange"
                                }
                                fontSize="2xs"
                                px={2.5}
                                py={0.5}
                                borderRadius="full"
                                fontWeight="bold"
                                textTransform="uppercase"
                              >
                                {workStatus}
                              </Badge>
                            </HStack>
                            <Text fontSize="xs" color="gray.600" mt={0.5}>
                              {workStatus === "approved"
                                ? "This technician is active and authorized to accept live customer bookings."
                                : workStatus === "suspended"
                                ? "This technician is currently suspended and cannot receive jobs."
                                : "All 4 verification gates must be completed before Work Status can be Approved."}
                            </Text>
                          </Box>
                        </HStack>

                        <Badge
                          colorScheme={eligibility.isEligible ? "green" : "teal"}
                          fontSize="xs"
                          px={3}
                          py={1}
                          borderRadius="full"
                          fontWeight="bold"
                        >
                          {eligibility.completedCount} of 4 Gates Verified
                        </Badge>
                      </Flex>

                      <Progress
                        value={Math.round((eligibility.completedCount / 4) * 100)}
                        size="sm"
                        borderRadius="full"
                        colorScheme={eligibility.isEligible ? "green" : "teal"}
                        bg="gray.100"
                        mb={3}
                      />

                      {workStatus !== "approved" && (
                        <Alert
                          status={eligibility.isEligible ? "success" : "warning"}
                          borderRadius="10px"
                          fontSize="xs"
                          py={2.5}
                        >
                          <AlertIcon />
                          {eligibility.isEligible ? (
                            <Text fontWeight="600" color="green.800">
                              All 4 verification gates are complete! Click <strong>Approve for Field Dispatch</strong> below to activate this technician.
                            </Text>
                          ) : (
                            <Box>
                              <Text fontWeight="700" color="orange.900">
                                Approval blocked until {4 - eligibility.completedCount} remaining gate{4 - eligibility.completedCount === 1 ? "" : "s"} pass:
                              </Text>
                              <Text color="orange.800" mt={0.5}>
                                {eligibility.missingGates
                                  .map((k) =>
                                    k === "training"
                                      ? "Training Completion"
                                      : k === "kyc"
                                      ? "KYC Verification"
                                      : k === "bank"
                                      ? "Bank Verification"
                                      : "Operational District Access"
                                  )
                                  .join(" · ")}
                              </Text>
                            </Box>
                          )}
                        </Alert>
                      )}
                    </Box>

                    {/* 4-Gate Interactive Pre-Approval Checklist */}
                    <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3}>
                      {/* Gate 1: Training */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        border="1px solid"
                        borderColor={eligibility.gates.training.passed ? "green.200" : "orange.200"}
                        bg="white"
                        boxShadow="2xs"
                      >
                        <Flex justify="space-between" align="flex-start" gap={2} mb={2}>
                          <HStack spacing={2.5}>
                            <Flex
                              w="34px"
                              h="34px"
                              borderRadius="10px"
                              bg={eligibility.gates.training.passed ? "green.50" : "orange.50"}
                              color={eligibility.gates.training.passed ? "green.600" : "orange.600"}
                              align="center"
                              justify="center"
                              flexShrink={0}
                            >
                              <FaUserGraduate />
                            </Flex>
                            <Box>
                              <Text fontSize="xs" fontWeight="bold" color="gray.800">
                                1. Training Completion
                              </Text>
                              <Text fontSize="2xs" color="gray.500">
                                {eligibility.gates.training.note}
                              </Text>
                            </Box>
                          </HStack>
                          <Badge
                            colorScheme={eligibility.gates.training.passed ? "green" : "orange"}
                            fontSize="3xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                          >
                            {eligibility.gates.training.passed ? "Completed" : "Pending"}
                          </Badge>
                        </Flex>
                        <Flex justify="flex-end" pt={1}>
                          {allowManageTraining ? (
                            <Button
                              size="xs"
                              colorScheme={eligibility.gates.training.passed ? "gray" : "teal"}
                              variant={eligibility.gates.training.passed ? "outline" : "solid"}
                              leftIcon={eligibility.gates.training.passed ? <FaTimes /> : <FaCheck />}
                              onClick={() => handleToggleTrainingAction(!selectedTechnician.trainingCompleted)}
                              isLoading={actionLoading}
                            >
                              {eligibility.gates.training.passed ? "Mark Incomplete" : "Approve Training"}
                            </Button>
                          ) : (
                            <Text fontSize="2xs" color="gray.500" fontStyle="italic">
                              Training permission required
                            </Text>
                          )}
                        </Flex>
                      </Box>

                      {/* Gate 2: KYC */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        border="1px solid"
                        borderColor={eligibility.gates.kyc.passed ? "green.200" : "purple.200"}
                        bg="white"
                        boxShadow="2xs"
                      >
                        <Flex justify="space-between" align="flex-start" gap={2} mb={2}>
                          <HStack spacing={2.5}>
                            <Flex
                              w="34px"
                              h="34px"
                              borderRadius="10px"
                              bg={eligibility.gates.kyc.passed ? "green.50" : "purple.50"}
                              color={eligibility.gates.kyc.passed ? "green.600" : "purple.600"}
                              align="center"
                              justify="center"
                              flexShrink={0}
                            >
                              <FaIdCard />
                            </Flex>
                            <Box>
                              <Text fontSize="xs" fontWeight="bold" color="gray.800">
                                2. Identity &amp; KYC Verification
                              </Text>
                              <Text fontSize="2xs" color="gray.500">
                                {eligibility.gates.kyc.note}
                              </Text>
                            </Box>
                          </HStack>
                          <Badge
                            colorScheme={eligibility.gates.kyc.passed ? "green" : "purple"}
                            fontSize="3xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                          >
                            {eligibility.gates.kyc.passed ? "Verified" : "Pending"}
                          </Badge>
                        </Flex>
                        <Flex justify="flex-end" pt={1}>
                          <Button
                            size="xs"
                            colorScheme={eligibility.gates.kyc.passed ? "gray" : "purple"}
                            variant="outline"
                            rightIcon={<FaArrowRight fontSize="9px" />}
                            onClick={() => setActiveTab(DRAWER_TABS.KYC)}
                          >
                            {eligibility.gates.kyc.passed ? "View KYC" : "Review & Verify KYC"}
                          </Button>
                        </Flex>
                      </Box>

                      {/* Gate 3: Bank */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        border="1px solid"
                        borderColor={eligibility.gates.bank.passed ? "green.200" : "blue.200"}
                        bg="white"
                        boxShadow="2xs"
                      >
                        <Flex justify="space-between" align="flex-start" gap={2} mb={2}>
                          <HStack spacing={2.5}>
                            <Flex
                              w="34px"
                              h="34px"
                              borderRadius="10px"
                              bg={eligibility.gates.bank.passed ? "green.50" : "blue.50"}
                              color={eligibility.gates.bank.passed ? "green.600" : "blue.600"}
                              align="center"
                              justify="center"
                              flexShrink={0}
                            >
                              <FaUniversity />
                            </Flex>
                            <Box>
                              <Text fontSize="xs" fontWeight="bold" color="gray.800">
                                3. Bank &amp; Payout Verification
                              </Text>
                              <Text fontSize="2xs" color="gray.500">
                                {eligibility.gates.bank.note}
                              </Text>
                            </Box>
                          </HStack>
                          <Badge
                            colorScheme={eligibility.gates.bank.passed ? "green" : "orange"}
                            fontSize="3xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                          >
                            {eligibility.gates.bank.passed ? "Verified" : "Pending"}
                          </Badge>
                        </Flex>
                        <Flex justify="flex-end" pt={1}>
                          {canReviewBank ? (
                            <Button
                              size="xs"
                              colorScheme={eligibility.gates.bank.passed ? "gray" : "blue"}
                              variant="outline"
                              rightIcon={<FaArrowRight fontSize="9px" />}
                              onClick={() => setActiveTab(DRAWER_TABS.BANK)}
                            >
                              {eligibility.gates.bank.passed ? "View Bank" : "Review & Verify Bank"}
                            </Button>
                          ) : (
                            <Badge colorScheme="orange" fontSize="3xs" px={2} py={0.5} borderRadius="full">
                              Owner verification required
                            </Badge>
                          )}
                        </Flex>
                      </Box>

                      {/* Gate 4: Operational District Access */}
                      <Box
                        p={3.5}
                        borderRadius="12px"
                        border="1px solid"
                        borderColor={eligibility.gates.coverage.passed ? "green.200" : "red.200"}
                        bg="white"
                        boxShadow="2xs"
                      >
                        <Flex justify="space-between" align="flex-start" gap={2} mb={2}>
                          <HStack spacing={2.5}>
                            <Flex
                              w="34px"
                              h="34px"
                              borderRadius="10px"
                              bg={eligibility.gates.coverage.passed ? "green.50" : "red.50"}
                              color={eligibility.gates.coverage.passed ? "green.600" : "red.500"}
                              align="center"
                              justify="center"
                              flexShrink={0}
                            >
                              <FaMapMarkedAlt />
                            </Flex>
                            <Box>
                              <Text fontSize="xs" fontWeight="bold" color="gray.800">
                                4. Operational District Access
                              </Text>
                              <Text fontSize="2xs" color="gray.500">
                                {eligibility.gates.coverage.note}
                              </Text>
                            </Box>
                          </HStack>
                          <Badge
                            colorScheme={eligibility.gates.coverage.passed ? "green" : "red"}
                            fontSize="3xs"
                            px={2}
                            py={0.5}
                            borderRadius="full"
                          >
                            {eligibility.gates.coverage.passed
                              ? `${approvedDistricts.length} Active`
                              : "Missing"}
                          </Badge>
                        </Flex>

                        {approvedDistricts.length > 0 && (
                          <Flex wrap="wrap" gap={1.5} mb={2.5}>
                            {approvedDistricts.map((district) => (
                              <Badge
                                key={district.id || district.name}
                                colorScheme="teal"
                                variant="subtle"
                                px={2}
                                py={0.5}
                                borderRadius="md"
                                display="inline-flex"
                                alignItems="center"
                                gap={1}
                                fontSize="2xs"
                              >
                                <Text as="span">{district.name}</Text>
                                {allowManageDistrictCoverage && district.id && (
                                  <IconButton
                                    size="2xs"
                                    minW="14px"
                                    h="14px"
                                    variant="ghost"
                                    colorScheme="red"
                                    icon={<FaTimes size="8px" />}
                                    aria-label={`Remove ${district.name} district access`}
                                    isDisabled={districtActionLoading}
                                    onClick={() => handleRevokeDistrictAction(district.id)}
                                  />
                                )}
                              </Badge>
                            ))}
                          </Flex>
                        )}

                        {blockedDistricts.length > 0 && (
                          <VStack align="stretch" spacing={1.5} mb={2.5}>
                            {blockedDistricts.map((district) => (
                              <Flex
                                key={`blocked-${district.id}`}
                                align="center"
                                justify="space-between"
                                bg="orange.50"
                                border="1px solid"
                                borderColor="orange.200"
                                borderRadius="8px"
                                px={2.5}
                                py={1.5}
                                fontSize="2xs"
                                gap={2}
                              >
                                <Text color="orange.900">
                                  <strong>{district.name}</strong>{" "}
                                  {!district.isActive
                                    ? "(District Inactive)"
                                    : !district.isJobEnabled
                                    ? "(Jobs Disabled)"
                                    : "(0 Active Zones in Zone Management — not dispatch ready)"}
                                </Text>
                                {allowManageDistrictCoverage && district.id && (
                                  <IconButton
                                    size="2xs"
                                    minW="16px"
                                    h="16px"
                                    variant="ghost"
                                    colorScheme="red"
                                    icon={<FaTimes size="8px" />}
                                    aria-label={`Remove ${district.name}`}
                                    isDisabled={districtActionLoading}
                                    onClick={() => handleRevokeDistrictAction(district.id)}
                                  />
                                )}
                              </Flex>
                            ))}
                          </VStack>
                        )}

                        {allowManageDistrictCoverage ? (
                          availableDistricts.length > 0 ? (
                            <Box pt={1}>
                              <HStack spacing={2}>
                                <Select
                                  size="xs"
                                  borderRadius="8px"
                                  value={selectedDistrictId}
                                  onChange={(e) => setSelectedDistrictId(e.target.value)}
                                  aria-label="Select operational district"
                                  flex="1"
                                >
                                  {assignableDistricts.length === 0 && (
                                    <option value="">No active districts with active zones available</option>
                                  )}
                                  {availableDistricts.map((d) => {
                                    const dId = String(d._id || d.id);
                                    const dName = d.name || d.districtName || d.city || dId;
                                    const statusSuffix = !d.isActive
                                      ? " (Inactive)"
                                      : !d.isJobEnabled
                                      ? " (Jobs Disabled)"
                                      : !d.hasActiveZone
                                      ? " (0 Active Zones)"
                                      : typeof d.activeZonesCount === "number"
                                      ? ` (${d.activeZonesCount} zone${d.activeZonesCount === 1 ? "" : "s"})`
                                      : "";
                                    return (
                                      <option key={dId} value={dId} disabled={!d.isOperational}>
                                        {dName}
                                        {statusSuffix}
                                      </option>
                                    );
                                  })}
                                </Select>
                                <Button
                                  size="xs"
                                  colorScheme="teal"
                                  leftIcon={<FaPlus fontSize="9px" />}
                                  isDisabled={!selectedDistrictId}
                                  isLoading={districtActionLoading}
                                  onClick={() => handleGrantDistrictAction(selectedDistrictId)}
                                >
                                  Grant District
                                </Button>
                              </HStack>
                              {assignableDistricts.length === 0 && (
                                <Text fontSize="3xs" color="orange.600" mt={1.5}>
                                  Only districts with Jobs Enabled and at least 1 active zone in Zone Management can unlock Gate 4.
                                </Text>
                              )}
                            </Box>
                          ) : (
                            <Text fontSize="2xs" color="gray.500" fontStyle="italic">
                              {approvedDistricts.length > 0
                                ? "All available operational districts are already granted."
                                : "No operational districts available to assign."}
                            </Text>
                          )
                        ) : (
                          <Text fontSize="2xs" color="gray.500" fontStyle="italic">
                            District coverage permission required
                          </Text>
                        )}
                      </Box>
                    </SimpleGrid>

                    {/* Final Work Status Controls Card */}
                    <Box
                      p={4}
                      borderRadius="12px"
                      bg="white"
                      border="1px solid"
                      borderColor="gray.200"
                      boxShadow="xs"
                    >
                      <Flex justify="space-between" align="center" flexWrap="wrap" gap={3}>
                        <Box>
                          <Text fontSize="xs" fontWeight="800" color="gray.800" textTransform="uppercase">
                            Work Status Decision
                          </Text>
                          <Text fontSize="2xs" color="gray.500" mt={0.5}>
                            {allowWorkStatus
                              ? "Approve for field dispatch once all 4 gates pass, or set Pending / Suspend."
                              : "Work status permission is required to modify dispatch status."}
                          </Text>
                        </Box>

                        {allowWorkStatus && (
                          <HStack spacing={2} flexWrap="wrap">
                            {workStatus !== "pending" && (
                              <Button
                                size="sm"
                                variant="outline"
                                colorScheme="orange"
                                leftIcon={<MdOutlinePending />}
                                isLoading={actionLoading}
                                onClick={() => handleSetWorkStatusAction("pending")}
                              >
                                Set Pending
                              </Button>
                            )}

                            {workStatus !== "suspended" && (
                              <Button
                                size="sm"
                                variant="outline"
                                colorScheme="red"
                                leftIcon={<FaUserSlash />}
                                isDisabled={actionLoading}
                                onClick={() => setShowSuspendBox((prev) => !prev)}
                              >
                                Suspend
                              </Button>
                            )}

                            <Tooltip
                              label={
                                !eligibility.isEligible && workStatus !== "approved"
                                  ? "Complete all 4 verification gates above before approving"
                                  : ""
                              }
                              hasArrow
                              isDisabled={eligibility.isEligible || workStatus === "approved"}
                            >
                              <Button
                                size="sm"
                                colorScheme="green"
                                leftIcon={<FaCheckCircle />}
                                isLoading={actionLoading}
                                isDisabled={workStatus === "approved" || !eligibility.isEligible}
                                onClick={() => handleSetWorkStatusAction("approved")}
                              >
                                {workStatus === "approved"
                                  ? "Approved (Field Active)"
                                  : "Approve for Field Dispatch"}
                              </Button>
                            </Tooltip>
                          </HStack>
                        )}
                      </Flex>

                      {showSuspendBox && allowWorkStatus && workStatus !== "suspended" && (
                        <Box mt={3} p={3} bg="red.50" borderRadius="10px" border="1px solid" borderColor="red.200">
                          <Text fontSize="xs" fontWeight="bold" color="red.800" mb={1.5}>
                            Suspension Reason (Required)
                          </Text>
                          <Textarea
                            size="sm"
                            bg="white"
                            rows={2}
                            placeholder="e.g. Repeated customer complaints or expired documents..."
                            value={suspendReason}
                            onChange={(e) => setSuspendReason(e.target.value)}
                            mb={2}
                          />
                          <HStack justify="flex-end" spacing={2}>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => {
                                setShowSuspendBox(false);
                                setSuspendReason("");
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="xs"
                              colorScheme="red"
                              isDisabled={!suspendReason.trim()}
                              isLoading={actionLoading}
                              onClick={() =>
                                handleSetWorkStatusAction("suspended", { reason: suspendReason })
                              }
                            >
                              Confirm Suspension
                            </Button>
                          </HStack>
                        </Box>
                      )}
                    </Box>
                  </VStack>
                </TabPanel>

                {/* ==================== TAB 5: JOBS ==================== */}
                <TabPanel px={0} pt={3}>
                  <JobsTab technicianId={selectedTechnician._id} />
                </TabPanel>

                {/* ==================== TAB 5: REVIEWS ==================== */}
                <TabPanel px={0} pt={3}>
                  <ReviewsTab technicianId={selectedTechnician._id} />
                </TabPanel>

                {/* ==================== TAB 6: COMPLAINTS ==================== */}
                <TabPanel px={0} pt={3}>
                  <ComplaintsTab technicianId={selectedTechnician._id} />
                </TabPanel>

                {/* ==================== TAB 7: PENALTIES ==================== */}
                <TabPanel px={0} pt={3}>
                  <PenaltiesTab technicianId={selectedTechnician._id} />
                </TabPanel>

                {/* ==================== TAB 8: WALLET & PAYOUTS ==================== */}
                <TabPanel px={0} pt={3}>
                  <WalletPayoutsTab technicianId={selectedTechnician._id} />
                </TabPanel>

                {/* ==================== TAB 9: REQUESTS ==================== */}
                <TabPanel px={0} pt={3}>
                  <RequestsTab
                    technicianId={selectedTechnician._id}
                    onDataChanged={onDataChanged}
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </VStack>
        </DrawerBody>

        {/* STICKY FOOTER */}
        <DrawerFooter borderTopWidth="1px" borderColor="gray.200" bg="gray.50" py={3} px={{ base: 4, md: 6 }}>
          <Flex w="100%" justify="space-between" align="center" flexWrap="wrap" gap={2}>
            <HStack spacing={2}>
              <Text fontSize="xs" color="gray.500" fontWeight="medium">
                Work Status:{" "}
                <Badge
                  colorScheme={workStatus === "approved" ? "green" : workStatus === "suspended" ? "red" : "orange"}
                  textTransform="capitalize"
                  px={2}
                  py={0.5}
                  borderRadius="md"
                >
                  {workStatus}
                </Badge>
              </Text>
              <Badge
                colorScheme={eligibility.isEligible ? "teal" : "gray"}
                variant="subtle"
                fontSize="2xs"
                px={2}
                py={0.5}
                borderRadius="full"
              >
                {eligibility.completedCount}/4 Gates Verified
              </Badge>
            </HStack>
            <HStack spacing={2}>
              {activeTab !== DRAWER_TABS.WORK_STATUS && workStatus !== "approved" && (
                <Button
                  size="sm"
                  colorScheme={eligibility.isEligible ? "green" : "teal"}
                  variant={eligibility.isEligible ? "solid" : "outline"}
                  onClick={() => setActiveTab(DRAWER_TABS.WORK_STATUS)}
                >
                  {eligibility.isEligible ? "Ready to Approve →" : "Work Status & Approval"}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={onClose}>
                Close
              </Button>
            </HStack>
          </Flex>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>

    <WorkStatusPrerequisitesModal
      isOpen={isPrereqModalOpen}
      onClose={() => setIsPrereqModalOpen(false)}
      technician={selectedTechnician}
      technicianName={techName}
      technicianPhone={techPhone}
      technicianImage={techImage}
      technicianSpecialization={techSpecialization}
      evaluation={prereqEvaluation}
      masterDistricts={masterDistricts}
      canManageTraining={allowManageTraining}
      canVerifyKyc={allowVerifyKyc}
      canReviewBank={canReviewBank}
      canManageDistrictCoverage={allowManageDistrictCoverage}
      onCompleteTraining={() => handleToggleTrainingAction(true)}
      onAssignDistrict={(districtId) => handleGrantDistrictAction(districtId)}
      isCompletingTraining={actionLoading}
      isAssigningDistrict={districtActionLoading}
      isApproving={actionLoading}
      onOpenDrawerTab={(tabKey) => {
        setIsPrereqModalOpen(false);
        const tabMap = {
          training: DRAWER_TABS.SKILLS_OPERATIONS,
          kyc: DRAWER_TABS.KYC,
          bank: DRAWER_TABS.BANK,
          coverage: DRAWER_TABS.WORK_STATUS,
          work_status: DRAWER_TABS.WORK_STATUS,
        };
        setActiveTab(tabMap[tabKey] ?? DRAWER_TABS.SKILLS_OPERATIONS);
      }}
      onApproveWorkStatus={() => handleSetWorkStatusAction("approved")}
    />
  </>
  );
}

export default React.memo(TechnicianDetailsDrawer);
