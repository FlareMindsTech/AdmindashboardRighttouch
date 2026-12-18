import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Select,
  SimpleGrid,
  Switch,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { FaClipboardList } from "react-icons/fa";
import { AppModal, EmptyState, LoadingState } from "components/common";
import { useAppToast } from "components/feedback";
import { hasActionPermission, isOwnerRole } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { listSkillRequests, reviewSkillRequest } from "api/skillRequests";
import {
  listBankChangeRequests,
  reviewBankChangeRequest,
} from "api/bankChangeRequests";

export default function RequestsTab({ technicianId, onDataChanged }) {
  const toast = useAppToast();
  const authUser = useAppSelector(selectUser);
  const userRole = useAppSelector(selectRole);
  const authSubject = authUser || { role: userRole };

  // Match SkillRequests.js:54-56 & BankChangeRequests.js:67 permission checks
  const canReviewSkills =
    isOwnerRole(userRole) ||
    hasActionPermission(authSubject, "technicians", "manage_skills");
  const canViewBankChanges =
    isOwnerRole(userRole) ||
    hasActionPermission(authSubject, "technicians", "verify_kyc");
  const canReviewBankChange = isOwnerRole(userRole);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [skillRequests, setSkillRequests] = useState([]);
  const [bankChange, setBankChange] = useState(null);

  // Skill review modal state
  const [skillTarget, setSkillTarget] = useState(null);
  const [skillAction, setSkillAction] = useState("accept");
  const [skillRemarks, setSkillRemarks] = useState("");
  const [autoEnableInZone, setAutoEnableInZone] = useState(true);
  const [skillSubmitting, setSkillSubmitting] = useState(false);

  // Bank review modal state
  const [bankTarget, setBankTarget] = useState(null);
  const [bankDecision, setBankDecision] = useState("approve");
  const [bankReason, setBankReason] = useState("");
  const [bankSubmitting, setBankSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!technicianId) return;
    setLoading(true);
    setError("");
    try {
      const [skillRes, bankPendingRes, bankApprovedRes, bankRejectedRes] = await Promise.all([
        listSkillRequests({ technicianId, page: 1, limit: 50 }),
        canViewBankChanges
          ? listBankChangeRequests({ status: "pending" })
          : Promise.resolve({ data: null, error: null }),
        canViewBankChanges
          ? listBankChangeRequests({ status: "approved" })
          : Promise.resolve({ data: null, error: null }),
        canViewBankChanges
          ? listBankChangeRequests({ status: "rejected" })
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (skillRes?.error && (!canViewBankChanges || bankPendingRes?.error)) {
        setError(skillRes.error || bankPendingRes.error);
      }

      const sList = skillRes?.data?.result ?? skillRes?.data?.data ?? skillRes?.data ?? [];
      setSkillRequests(Array.isArray(sList) ? sList : sList?.requests ?? []);

      const extractList = (res) => {
        const raw = res?.data?.result ?? res?.data?.data ?? res?.data ?? [];
        return Array.isArray(raw) ? raw : [];
      };
      const allBankRows = [
        ...extractList(bankPendingRes),
        ...extractList(bankApprovedRes),
        ...extractList(bankRejectedRes),
      ];
      const matchedBank =
        allBankRows.find((r) => String(r.technicianId) === String(technicianId)) || null;
      setBankChange(matchedBank);
    } catch (err) {
      setError(err?.message || "Failed to load pending requests");
    } finally {
      setLoading(false);
    }
  }, [technicianId, canViewBankChanges]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openSkillReview = (row, preset = "accept") => {
    setSkillTarget(row);
    setSkillAction(preset);
    setSkillRemarks("");
    setAutoEnableInZone(true);
  };

  const submitSkillReview = async () => {
    if (!skillTarget) return;
    if (skillAction === "reject" && !skillRemarks.trim()) {
      toast.error("Add a reason when rejecting", { title: "Remarks required" });
      return;
    }
    const id = skillTarget._id || skillTarget.requestId || skillTarget.id;
    if (!id) return;
    setSkillSubmitting(true);
    const { error: apiErr } = await reviewSkillRequest(id, {
      action: skillAction,
      adminRemarks: skillRemarks,
      autoEnableInZone,
    });
    setSkillSubmitting(false);
    if (apiErr) {
      toast.error(apiErr, { title: "Skill review failed" });
      return;
    }
    toast({ title: `Skill request ${skillAction}ed`, status: "success", duration: 2500 });
    setSkillTarget(null);
    await loadData();
    onDataChanged?.();
  };

  const openBankReview = (row, preset = "approve") => {
    setBankTarget(row);
    setBankDecision(preset);
    setBankReason("");
  };

  const submitBankReview = async () => {
    if (!bankTarget) return;
    const approve = bankDecision === "approve";
    if (!approve && bankReason.trim().length < 3) {
      toast.error("Add a reason when rejecting", { title: "Reason required" });
      return;
    }
    setBankSubmitting(true);
    const { error: apiErr } = await reviewBankChangeRequest(bankTarget.technicianId, {
      approve,
      reason: bankReason.trim(),
    });
    setBankSubmitting(false);
    if (apiErr) {
      toast.error(apiErr, { title: "Bank change review failed" });
      return;
    }
    toast({
      title: approve ? "Bank change approved" : "Bank change rejected",
      status: "success",
      duration: 2500,
    });
    setBankTarget(null);
    await loadData();
    onDataChanged?.();
  };

  if (loading) {
    return <LoadingState type="list" rows={4} columns={3} />;
  }

  if (error) {
    return (
      <Alert status="error" borderRadius="xl" flexDirection="column" alignItems="flex-start" gap={2}>
        <HStack>
          <AlertIcon />
          <Text fontSize="sm" fontWeight="bold">Failed to load requests</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (skillRequests.length === 0 && !bankChange) {
    return (
      <EmptyState
        icon={FaClipboardList}
        title="No pending requests"
        description="This technician has no pending skill or bank change requests."
      />
    );
  }

  return (
    <VStack spacing={4} align="stretch">
      <Box>
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase" mb={2}>
          Skill Requests ({skillRequests.length})
        </Text>
        {skillRequests.length === 0 ? (
          <Box p={3.5} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
            <Text fontSize="xs" color="gray.500">No skill requests.</Text>
          </Box>
        ) : (
          <VStack spacing={2.5} align="stretch">
            {skillRequests.map((r) => {
              const id = r._id || r.requestId || r.id;
              const status = String(r.status || "pending").toLowerCase();
              const badgeColor = status === "approved" ? "green" : status === "rejected" ? "red" : "yellow";
              return (
                <Box
                  key={id}
                  p={3.5}
                  bg="white"
                  borderRadius="xl"
                  border="1px solid"
                  borderColor="gray.200"
                  shadow="xs"
                >
                  <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                    <Box>
                      <HStack spacing={2}>
                        <Text fontSize="sm" fontWeight="bold" color="gray.800">
                          {r.skill || r.serviceName || "Skill Request"}
                        </Text>
                        <Badge colorScheme={badgeColor} fontSize="2xs" textTransform="capitalize">
                          {status}
                        </Badge>
                      </HStack>
                      <Text fontSize="2xs" color="gray.500" mt={0.5}>
                        Requester: {r.technicianName || "Technician"} · Experience: {r.experienceYears ?? 0} yrs · {r.reason || "No notes"}
                      </Text>
                      {status !== "pending" && (
                        <Text fontSize="2xs" color="gray.500" mt={0.5}>
                          Reviewed by {r.reviewedByName || "Admin"}
                          {r.reviewedAt ? ` on ${new Date(r.reviewedAt).toLocaleString()}` : ""}
                          {r.adminRemarks ? ` — "${r.adminRemarks}"` : ""}
                        </Text>
                      )}
                    </Box>

                    {canReviewSkills && status === "pending" && (
                      <HStack spacing={2}>
                        <Button
                          size="xs"
                          colorScheme="teal"
                          onClick={() => openSkillReview(r, "accept")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="xs"
                          colorScheme="red"
                          variant="outline"
                          onClick={() => openSkillReview(r, "reject")}
                        >
                          Reject
                        </Button>
                      </HStack>
                    )}
                  </Flex>
                </Box>
              );
            })}
          </VStack>
        )}
      </Box>

      <Box>
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase" mb={2}>
          Bank Change Request
        </Text>
        {!bankChange ? (
          <Box p={3.5} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
            <Text fontSize="xs" color="gray.500">No bank change request.</Text>
          </Box>
        ) : (
          <Box p={3.5} bg="white" borderRadius="xl" border="1px solid" borderColor={bankChange.status === "approved" ? "green.200" : bankChange.status === "rejected" ? "red.200" : "orange.200"} shadow="xs">
            <Flex justify="space-between" align="flex-start" gap={2} flexWrap="wrap" mb={2}>
              <Box>
                <Badge colorScheme={bankChange.status === "approved" ? "green" : bankChange.status === "rejected" ? "red" : "orange"} fontSize="2xs" textTransform="capitalize">
                  Bank Change: {bankChange.status || "pending"}
                </Badge>
                <Text fontSize="xs" color="gray.600" mt={1}>
                  Requester: {bankChange.technicianName || "Technician"} · Requested: {bankChange.requestedAt ? new Date(bankChange.requestedAt).toLocaleString() : "—"}
                </Text>
                {bankChange.status !== "pending" && (
                  <Text fontSize="2xs" color="gray.500" mt={0.5}>
                    Reviewed by {bankChange.reviewedByName || "Owner"}
                    {bankChange.reviewedAt ? ` on ${new Date(bankChange.reviewedAt).toLocaleString()}` : ""}
                    {bankChange.rejectionReason ? ` — "${bankChange.rejectionReason}"` : ""}
                  </Text>
                )}
              </Box>
              {canReviewBankChange && bankChange.status === "pending" && (
                <HStack spacing={2}>
                  <Button
                    size="xs"
                    colorScheme="teal"
                    onClick={() => openBankReview(bankChange, "approve")}
                  >
                    Approve
                  </Button>
                  <Button
                    size="xs"
                    colorScheme="red"
                    variant="outline"
                    onClick={() => openBankReview(bankChange, "reject")}
                  >
                    Reject
                  </Button>
                </HStack>
              )}
            </Flex>
            <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={2} fontSize="xs">
              <Box p={2.5} bg="gray.50" borderRadius="lg">
                <Text fontWeight="bold" color="gray.600">Current</Text>
                <Text>{bankChange.current?.bankName || "—"} ({bankChange.current?.accountNumberMasked || "—"})</Text>
                <Text color="gray.500">IFSC: {bankChange.current?.ifscCode || "—"}</Text>
              </Box>
              <Box p={2.5} bg="orange.50" borderRadius="lg">
                <Text fontWeight="bold" color="orange.800">Requested</Text>
                <Text>{bankChange.requested?.bankName || "—"} ({bankChange.requested?.accountNumberMasked || "—"})</Text>
                <Text color="gray.600">IFSC: {bankChange.requested?.ifscCode || "—"}</Text>
              </Box>
            </SimpleGrid>
          </Box>
        )}
      </Box>

      {/* Skill Request Confirmation Modal */}
      <AppModal
        isOpen={Boolean(skillTarget)}
        onClose={() => setSkillTarget(null)}
        title="Review skill request"
        size="md"
        primaryAction={{
          label: "Submit",
          onClick: submitSkillReview,
          isLoading: skillSubmitting,
          colorScheme: skillAction === "reject" ? "red" : "teal",
        }}
        secondaryAction={{ label: "Cancel", onClick: () => setSkillTarget(null) }}
      >
        {skillTarget && (
          <Box mb={3} fontSize="sm">
            <Text><b>Skill:</b> {skillTarget.skill || skillTarget.serviceName || "—"}</Text>
            <Text><b>Experience:</b> {skillTarget.experienceYears ?? 0} yrs</Text>
            <Text><b>Reason:</b> {skillTarget.reason || "—"}</Text>
          </Box>
        )}
        <FormControl mb={3}>
          <FormLabel>Decision</FormLabel>
          <Select value={skillAction} onChange={(e) => setSkillAction(e.target.value)}>
            <option value="accept">Accept</option>
            <option value="reject">Reject</option>
          </Select>
        </FormControl>
        <FormControl mb={3}>
          <FormLabel>Admin remarks</FormLabel>
          <Textarea
            value={skillRemarks}
            onChange={(e) => setSkillRemarks(e.target.value)}
            placeholder="Reason / notes"
          />
        </FormControl>
        <FormControl display="flex" alignItems="center" gap={2}>
          <FormLabel mb={0}>Auto-enable in zone</FormLabel>
          <Switch
            isChecked={autoEnableInZone}
            onChange={(e) => setAutoEnableInZone(e.target.checked)}
            colorScheme="teal"
          />
        </FormControl>
      </AppModal>

      {/* Bank Change Confirmation Modal */}
      <AppModal
        isOpen={Boolean(bankTarget)}
        onClose={() => setBankTarget(null)}
        title="Review bank change"
        size="lg"
        primaryAction={{
          label: "Submit",
          onClick: submitBankReview,
          isLoading: bankSubmitting,
          colorScheme: bankDecision === "reject" ? "red" : "teal",
        }}
        secondaryAction={{ label: "Cancel", onClick: () => setBankTarget(null) }}
      >
        <FormControl mb={3}>
          <FormLabel>Decision</FormLabel>
          <Select value={bankDecision} onChange={(e) => setBankDecision(e.target.value)}>
            <option value="approve">Approve: payouts move to the new account</option>
            <option value="reject">Reject: keep the current account</option>
          </Select>
        </FormControl>
        <FormControl>
          <FormLabel>Reason {bankDecision === "reject" ? "(required)" : "(optional)"}</FormLabel>
          <Textarea
            value={bankReason}
            onChange={(e) => setBankReason(e.target.value)}
            placeholder="Shown to the technician when rejected"
          />
        </FormControl>
      </AppModal>
    </VStack>
  );
}

RequestsTab.propTypes = {
  technicianId: PropTypes.string,
  onDataChanged: PropTypes.func,
};
