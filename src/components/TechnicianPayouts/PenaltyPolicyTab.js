import React, { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
  useColorMode,
} from "@chakra-ui/react";
import {
  FaExclamationTriangle,
  FaRupeeSign,
  FaSearch,
  FaShieldAlt,
  FaSyncAlt,
  FaUserShield,
} from "react-icons/fa";
import { useAppToast } from "components/feedback";
import {
  getPenaltyPolicy,
  updatePenaltyPolicy,
} from "api/refundsComplaints";
import {
  getReacceptPenalty,
  getTechnicianCancelPolicy,
  listPenalties,
} from "api/penalties";
import { Link as RouterLink } from "react-router-dom";
import { parseRupeesToPaise } from "utils/money";
import { formatInr } from "./FinancialBreakdown";
import TechnicianSearchCombobox from "./TechnicianSearchCombobox";

import { getErrorMessage } from "errors/normalizeError";
const STATUS_FILTERS = [
  { value: "all", label: "All penalty cases" },
  { value: "pending", label: "Pending approval" },
  { value: "applied", label: "Applied" },
  { value: "reversed", label: "Reversed" },
  { value: "rejected", label: "Rejected" },
  { value: "waived", label: "Waived" },
];

const STATUS_META = {
  pending_investigation: { label: "Pending investigation", color: "orange" },
  pending_owner_approval: { label: "Pending owner approval", color: "orange" },
  applying: { label: "Applying", color: "blue" },
  applied: { label: "Applied", color: "green" },
  reversal_recommended: { label: "Reversal recommended", color: "purple" },
  reversed: { label: "Reversed", color: "purple" },
  partially_reversed: { label: "Partially reversed", color: "purple" },
  rejected: { label: "Rejected", color: "red" },
  waived: { label: "Waived", color: "gray" },
};

const resolveTechnician = (row) => {
  const technician = row?.technicianId;
  if (!technician || typeof technician !== "object") {
    return { technicianId: technician || "", name: "Technician", mobile: "" };
  }
  const user = technician.userId || {};
  const name =
    technician.name ||
    (user.fname ? `${user.fname} ${user.lname || ""}`.trim() : "") ||
    "Technician";
  return {
    technicianId: technician._id || technician.id || "",
    name,
    mobile: user.mobileNumber || technician.mobileNumber || "",
  };
};

const matchesStatus = (penaltyStatus, filter) => {
  if (filter === "all") return true;
  if (filter === "pending") {
    return String(penaltyStatus || "").startsWith("pending");
  }
  if (filter === "reversed") {
    return String(penaltyStatus || "").includes("reversed");
  }
  return penaltyStatus === filter;
};

const formatCaseDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function Metric({ label, value, tone }) {
  return (
    <Box bg="whiteAlpha.700" p={2.5} borderRadius="10px">
      <Text fontSize="3xs" color="gray.500" textTransform="uppercase" fontWeight="700">
        {label}
      </Text>
      <Text fontSize="sm" fontWeight="800" color={tone || "gray.800"}>
        {value}
      </Text>
    </Box>
  );
}

export default function PenaltyPolicyTab({
  technicians = [],
  isOwner = false,
  onRecordManualPenalty,
  onChanged,
}) {
  const toast = useAppToast();
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [policyPaise, setPolicyPaise] = useState(0);
  const [policyDraft, setPolicyDraft] = useState("");
  const [policySource, setPolicySource] = useState("");
  const [cancelPolicy, setCancelPolicy] = useState(null);
  const [reacceptPercent, setReacceptPercent] = useState(null);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTechId, setSelectedTechId] = useState("");

  const loadCases = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await listPenalties({ page: 1, limit: 100 });
      if (error) {
        setErrorMsg(error);
        setCases([]);
        return;
      }
      const list = data?.result ?? data?.rows ?? [];
      setCases(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to load penalty cases.");
      setCases([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPolicy = useCallback(async () => {
    setPolicyLoading(true);
    try {
      const [policyRes, cancelPolicyRes, reacceptRes] = await Promise.all([
        getPenaltyPolicy(),
        getTechnicianCancelPolicy().catch(() => ({ data: null })),
        getReacceptPenalty().catch(() => ({ data: null })),
      ]);
      if (policyRes.error) {
        toast.error(policyRes.error, { title: "Penalty policy", duration: 4000 });
        return;
      }
      const policy = policyRes.data?.result?.policy || policyRes.data?.policy || null;
      const amount = Number(policy?.amountPaise || 0);
      setPolicyPaise(Number.isFinite(amount) ? amount : 0);
      setPolicyDraft(String(Number.isFinite(amount) ? amount / 100 : 0));
      setPolicySource(policy?.source || "");
      setCancelPolicy(cancelPolicyRes?.data?.result?.policy || cancelPolicyRes?.data?.result || null);
      const reaccept = reacceptRes?.data?.result?.percent ?? reacceptRes?.data?.result?.reacceptPenaltyPercent;
      if (reaccept != null) setReacceptPercent(Number(reaccept));
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load penalty policy."), {
        title: "Penalty policy",
        duration: 4000,
      });
    } finally {
      setPolicyLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadCases();
    loadPolicy();
  }, [loadCases, loadPolicy]);

  const handleRefresh = () => {
    loadCases();
    loadPolicy();
  };

  const draftPaise = parseRupeesToPaise(policyDraft);
  const policyDirty = draftPaise !== null && draftPaise !== policyPaise;

  const handleSavePolicy = async () => {
    if (!isOwner) {
      toast.error("Owner access is required to change the penalty policy.", {
        title: "Access denied",
        duration: 4000,
      });
      return;
    }
    if (!draftPaise) {
      toast.error("Enter a valid penalty amount greater than ₹0 (up to two decimals).", {
        title: "Invalid policy amount",
        duration: 4000,
      });
      return;
    }

    setSavingPolicy(true);
    try {
      const { data, error } = await updatePenaltyPolicy({ amountPaise: draftPaise });
      if (error) {
        toast.error(error, { title: "Penalty policy", duration: 4000 });
        return;
      }
      const saved = Number(data?.result?.policy?.amountPaise ?? draftPaise);
      setPolicyPaise(Number.isFinite(saved) ? saved : draftPaise);
      setPolicyDraft(String((Number.isFinite(saved) ? saved : draftPaise) / 100));
      setPolicySource("global_setting");
      toast({
        title: "Penalty policy updated",
        description: "New penalty recommendations will use this amount.",
        status: "success",
        duration: 3000,
      });
      onChanged && onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update penalty policy."), {
        title: "Penalty policy",
        duration: 4000,
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const stats = useMemo(() => {
    return cases.reduce(
      (acc, item) => {
        const status = String(item.status || item.penaltyStatus || "applied").toLowerCase();
        const totalPaise = Number(item.totalAmountPaise ?? item.baseAmountPaise ?? item.approvedPenaltyPaise ?? 0);
        const duesPaise = Number(item.technicianOutstandingDuesPaise ?? item.penaltyDuesPaise ?? 0);
        acc.total += 1;
        if (status !== "reversed" && status !== "waived") {
          acc.appliedPaise += totalPaise;
        }
        if (item.recoveryStatus === "pending_dues_recovery" || duesPaise > 0) {
          acc.duesPaise += duesPaise;
        }
        if (status.startsWith("pending") || item.disputeStatus === "open") {
          acc.pending += 1;
        }
        return acc;
      },
      { total: 0, pending: 0, duesPaise: 0, recoveredPaise: 0, appliedPaise: 0 }
    );
  }, [cases]);

  const filteredCases = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return cases.filter((item) => {
      const status = item.status || item.penaltyStatus || "applied";
      if (!matchesStatus(status, statusFilter)) return false;
      const tech = resolveTechnician(item);
      if (
        selectedTechId &&
        String(tech.technicianId) !== String(selectedTechId)
      ) {
        return false;
      }
      if (!query) return true;
      return [
        tech.name,
        tech.mobile,
        item.description,
        item.reason,
        item.category,
        item.referenceCode,
        item._id,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [cases, searchTerm, selectedTechId, statusFilter]);

  const cardBg = isDark ? "gray.800" : "white";
  const borderedBg = isDark ? "gray.850" : "gray.50";
  const borderColor = isDark ? "gray.700" : "gray.200";

  return (
    <VStack spacing={5} align="stretch">
      <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={5}>
        <Box
          p={5}
          borderRadius="18px"
          bg={cardBg}
          border="1px solid"
          borderColor={borderColor}
          boxShadow="sm"
        >
          <HStack spacing={2.5} mb={3}>
            <Icon as={FaShieldAlt} color="teal.600" />
            <Text fontSize="sm" fontWeight="800">
              Global penalty policy
            </Text>
            {policySource && (
              <Badge colorScheme="teal" variant="subtle" fontSize="3xs">
                {policySource === "global_setting" ? "CUSTOM" : "DEFAULT"}
              </Badge>
            )}
          </HStack>

          <Text fontSize="xs" color="gray.500" mb={4}>
            Default amount for post-completion cancellation penalties. Owner
            approval is still required before any case is applied.
          </Text>

          {policyLoading ? (
            <HStack py={4} justify="center">
              <Spinner size="sm" />
            </HStack>
          ) : (
            <VStack align="stretch" spacing={3}>
              <FormControl isRequired>
                <FormLabel fontSize="xs" fontWeight="700">
                  Post-completion cancellation penalty (₹)
                </FormLabel>
                <InputGroup size="md" maxW="260px">
                  <InputLeftElement pointerEvents="none">
                    <Icon as={FaRupeeSign} color="gray.500" />
                  </InputLeftElement>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    borderRadius="10px"
                    value={policyDraft}
                    onChange={(event) => setPolicyDraft(event.target.value)}
                    fontWeight="700"
                    isDisabled={savingPolicy}
                  />
                </InputGroup>
                <FormHelperText fontSize="2xs">
                  Current saved amount: {formatInr(policyPaise)}
                </FormHelperText>
              </FormControl>

              <HStack spacing={3} flexWrap="wrap">
                <Button
                  size="sm"
                  colorScheme="teal"
                  borderRadius="10px"
                  fontWeight="700"
                  onClick={handleSavePolicy}
                  isLoading={savingPolicy}
                  isDisabled={!isOwner || !policyDirty || !draftPaise}
                >
                  Save policy
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  borderRadius="10px"
                  leftIcon={<FaSyncAlt />}
                  onClick={loadPolicy}
                  isDisabled={savingPolicy}
                >
                  Reload
                </Button>
                <Button
                  as={RouterLink}
                  to="/owner/cancellation-management"
                  size="sm"
                  variant="outline"
                  colorScheme="teal"
                  borderRadius="10px"
                >
                  Edit Cancellation Penalty Rules
                </Button>
                <Button
                  as={RouterLink}
                  to="/owner/penalty-management"
                  size="sm"
                  variant="outline"
                  colorScheme="purple"
                  borderRadius="10px"
                >
                  Open Penalty Management
                </Button>
              </HStack>

              {(cancelPolicy || reacceptPercent != null) && (
                <Box p={3} bg={borderedBg} borderRadius="12px" border="1px solid" borderColor={borderColor} fontSize="xs">
                  <Text fontWeight="800" color="teal.700" mb={1}>
                    Synced Technician Cancellation &amp; Re-accept Policy
                  </Text>
                  <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={1.5} color="gray.600">
                    {cancelPolicy && (
                      <>
                        <Text>Instant Accepted Penalty: <b>{formatInr(cancelPolicy.instantAcceptedPenaltyPaise || 0)}</b></Text>
                        <Text>Instant Travelling Penalty: <b>{formatInr(cancelPolicy.instantTravellingPenaltyPaise || 0)}</b></Text>
                        <Text>Scheduled Standard Penalty: <b>{formatInr(cancelPolicy.scheduledStandardPenaltyPaise || 0)}</b></Text>
                        <Text>Scheduled Late Penalty: <b>{formatInr(cancelPolicy.scheduledLatePenaltyPaise || 0)}</b></Text>
                      </>
                    )}
                    {reacceptPercent != null && (
                      <Text>Re-accept Job Penalty: <b>{reacceptPercent}%</b> of booking total</Text>
                    )}
                  </SimpleGrid>
                </Box>
              )}

              {!isOwner && (
                <Alert status="warning" borderRadius="10px">
                  <AlertIcon />
                  <AlertDescription fontSize="xs">
                    Owner access is required to change the penalty policy.
                  </AlertDescription>
                </Alert>
              )}
            </VStack>
          )}
        </Box>

        <Box
          p={5}
          borderRadius="18px"
          bg={cardBg}
          border="1px solid"
          borderColor={borderColor}
          boxShadow="sm"
        >
          <HStack spacing={2.5} mb={3}>
            <Icon as={FaUserShield} color="teal.600" />
            <Text fontSize="sm" fontWeight="800">
              Penalty recovery overview
            </Text>
          </HStack>

          <SimpleGrid columns={{ base: 2, md: 3 }} spacing={3}>
            <Metric label="Open cases" value={String(stats.pending)} />
            <Metric
              label="Wallet applied"
              value={formatInr(stats.appliedPaise)}
              tone="green.600"
            />
            <Metric
              label="Recovered from payouts"
              value={formatInr(stats.recoveredPaise)}
              tone="purple.600"
            />
            <Metric
              label="Outstanding dues"
              value={formatInr(stats.duesPaise)}
              tone="red.500"
            />
            <Metric label="Total cases" value={String(stats.total)} />
          </SimpleGrid>

          <Alert status="info" borderRadius="10px" mt={4}>
            <AlertIcon />
            <AlertDescription fontSize="xs">
              Penalties debit the wallet first; any remainder becomes
              outstanding dues and is recovered from future payouts or manual
              collections.
            </AlertDescription>
          </Alert>
        </Box>
      </SimpleGrid>

      <Box
        p={{ base: 4, md: 5 }}
        borderRadius="18px"
        bg={cardBg}
        border="1px solid"
        borderColor={borderColor}
        boxShadow="sm"
      >
        <Flex
          justify="space-between"
          align={{ base: "flex-start", md: "center" }}
          direction={{ base: "column", md: "row" }}
          gap={3}
          mb={4}
        >
          <HStack spacing={2.5}>
            <Icon as={FaExclamationTriangle} color="orange.700" />
            <Box>
              <Text fontSize="sm" fontWeight="800">
                Penalty cases & dues
              </Text>
              <Text fontSize="2xs" color="gray.500">
                {filteredCases.length} of {cases.length} case(s)
              </Text>
            </Box>
          </HStack>

          <Button
            size="xs"
            variant="outline"
            borderRadius="8px"
            leftIcon={<FaSyncAlt />}
            onClick={handleRefresh}
            isLoading={loading}
          >
            Refresh
          </Button>
        </Flex>

        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3} mb={4}>
          <InputGroup size="sm">
            <InputLeftElement pointerEvents="none">
              <Icon as={FaSearch} color="gray.500" />
            </InputLeftElement>
            <Input
              borderRadius="10px"
              placeholder="Search technician, case or complaint..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              bg={isDark ? "gray.900" : "white"}
              fontWeight="600"
              fontSize="xs"
            />
          </InputGroup>

          <TechnicianSearchCombobox
            technicians={technicians}
            selectedTechId={selectedTechId}
            onSelect={setSelectedTechId}
            allowAll
            allLabel="All technicians"
            placeholder="All technicians"
            isDark={isDark}
            width="full"
          />

          <Select aria-label="Status filter"
            size="sm"
            borderRadius="10px"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            bg={isDark ? "gray.900" : "white"}
            fontWeight="600"
            fontSize="xs"
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </SimpleGrid>

        {loading ? (
          <HStack py={10} justify="center">
            <Spinner />
          </HStack>
        ) : errorMsg ? (
          <Alert status="error" borderRadius="12px">
            <AlertIcon />
            <AlertDescription fontSize="sm">{errorMsg}</AlertDescription>
          </Alert>
        ) : filteredCases.length === 0 ? (
          <Box py={8} textAlign="center">
            <Text fontSize="sm" fontWeight="700" color="gray.500">
              No penalty cases match these filters.
            </Text>
          </Box>
        ) : (
          <VStack spacing={3} align="stretch">
            {filteredCases.map((item) => {
              const tech = resolveTechnician(item);
              const statusKey = item.status || item.penaltyStatus || "applied";
              const meta =
                STATUS_META[statusKey] || {
                  label: statusKey,
                  color: "gray",
                };
              const totalPaise = Number(
                item.totalAmountPaise ??
                  item.baseAmountPaise ??
                  item.approvedPenaltyPaise ??
                  item.penaltyAmountPaise ??
                  0
              );
              const duesPaise = Number(
                item.technicianOutstandingDuesPaise ?? item.penaltyDuesPaise ?? 0
              );
              const recoveryLabel =
                statusKey === "reversed"
                  ? "Reversed"
                  : statusKey === "waived"
                  ? "Waived"
                  : item.recoveryStatus === "pending_dues_recovery" || duesPaise > 0
                  ? "Pending Dues Recovery"
                  : "Recovered from Wallet";

              return (
                <Box
                  key={item._id || item.id}
                  p={4}
                  borderRadius="14px"
                  bg={borderedBg}
                  border="1px solid"
                  borderColor={borderColor}
                >
                  <Flex
                    justify="space-between"
                    align="flex-start"
                    gap={3}
                    flexWrap="wrap"
                  >
                    <VStack align="flex-start" spacing={1} flex="1">
                      <HStack spacing={2} flexWrap="wrap">
                        <Text fontSize="sm" fontWeight="800">
                          {tech.name}
                        </Text>
                        <Badge colorScheme={meta.color} fontSize="3xs">
                          {meta.label}
                        </Badge>
                        {item.origin && (
                          <Badge colorScheme="purple" variant="outline" fontSize="3xs">
                            {item.origin === "ledger" ? "Auto Cancellation" : "Structured"}
                          </Badge>
                        )}
                        {tech.mobile && (
                          <Text fontSize="2xs" color="gray.500">
                            {tech.mobile}
                          </Text>
                        )}
                      </HStack>
                      <Text fontSize="2xs" color="gray.500">
                        {item.referenceCode || `Ref #${String(item._id || "").slice(-8).toUpperCase()}`} •{" "}
                        {String(item.category || "OTHER").replace(/_/g, " ")} •{" "}
                        {formatCaseDate(item.createdAt)}
                      </Text>
                      <Text fontSize="xs" color="gray.600" noOfLines={2}>
                        {item.description || item.reason || "No reason provided."}
                      </Text>
                    </VStack>

                    <VStack align="flex-end" spacing={0}>
                      <Text fontSize="3xs" color="gray.500" textTransform="uppercase" fontWeight="700">
                        Recovery Status
                      </Text>
                      <Text
                        fontSize="xs"
                        fontWeight="800"
                        color={duesPaise > 0 && statusKey === "applied" ? "orange.600" : "green.600"}
                      >
                        {recoveryLabel}
                      </Text>
                    </VStack>
                  </Flex>

                  <SimpleGrid
                    columns={{ base: 2, md: 3 }}
                    spacing={2.5}
                    mt={3}
                  >
                    <Metric
                      label="Penalty Amount"
                      value={formatInr(totalPaise)}
                      tone="red.600"
                    />
                    <Metric
                      label="Tech Dues Remaining"
                      value={formatInr(duesPaise)}
                      tone={duesPaise > 0 ? "orange.600" : "green.600"}
                    />
                    <Metric
                      label="Dispute Status"
                      value={String(item.disputeStatus || "none").toUpperCase()}
                      tone={item.disputeStatus === "open" ? "red.500" : "gray.700"}
                    />
                  </SimpleGrid>

                  <HStack justify="flex-end" mt={3}>
                    <Button
                      as={RouterLink}
                      to="/owner/penalty-management"
                      size="xs"
                      variant="outline"
                      colorScheme="purple"
                      borderRadius="8px"
                    >
                      Manage in Penalty Console
                    </Button>
                  </HStack>
                </Box>
              );
            })}
          </VStack>
        )}
      </Box>
    </VStack>
  );
}

PenaltyPolicyTab.propTypes = {
  technicians: PropTypes.array,
  isOwner: PropTypes.bool,
  onRecordManualPenalty: PropTypes.func,
  onChanged: PropTypes.func,
};
