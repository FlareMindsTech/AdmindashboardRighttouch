import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  SimpleGrid,
  Switch,
  Table,
  Tbody,
  Td,
  Text,
  Textarea,
  Th,
  Thead,
  Tr,
  VStack,
} from "@chakra-ui/react";
import {
  FaCheckCircle,
  FaExclamationTriangle,
  FaGavel,
  FaPlus,
  FaSearch,
  FaShieldAlt,
  FaUndoAlt,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import AppModal from "components/common/AppModal";
import Card from "components/Card/Card";
import CardBody from "components/Card/CardBody";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  RecordLink,
  RefreshButton,
  StatusBadge,
  TableSkeleton,
} from "components/common";
import { useAppToast } from "components/feedback";
import {
  createPenalty,
  listPenalties,
  reversePenalty,
  reviewPenaltyDispute,
} from "api/penalties";
import { useAppDispatch, useAppSelector } from "store/hooks";
import { isOwnerRole, selectRole } from "store/slices/authSlice";
import { fetchTechnicians, selectTechnicians } from "store/slices/techniciansSlice";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import { ADMIN_BOOKING_EVENT, ADMIN_FINANCE_EVENT } from "hooks/useAdminSocket";

const CATEGORY_OPTIONS = [
  { value: "CANCELLATION", label: "Cancellation" },
  { value: "LATE_ARRIVAL", label: "Late Arrival" },
  { value: "NO_SHOW", label: "No-Show" },
  { value: "DAMAGE_CLAIM", label: "Damage Claim" },
  { value: "UNIFORM_KIT", label: "Uniform / Kit" },
  { value: "ADVANCE_RECOVERY", label: "Advance Recovery" },
  { value: "OTHER", label: "Other" },
];

const formatInr = (paise = 0) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDateTime = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const techInfo = (row) => {
  const tech = row?.technicianId;
  if (!tech || typeof tech !== "object") {
    return { id: tech || "", name: "Technician", mobile: "", duesPaise: 0 };
  }
  const user = tech.userId || {};
  const name =
    [user.fname, user.lname].filter(Boolean).join(" ") ||
    tech.name ||
    "Technician";
  return {
    id: tech._id || tech.id || "",
    name,
    mobile: user.mobileNumber || tech.mobileNumber || "",
    duesPaise: Number(row?.technicianOutstandingDuesPaise ?? tech.outstandingDuesPaise ?? 0),
  };
};

const recoveryMeta = (row) => {
  const r = String(row?.recoveryStatus || "").toLowerCase();
  const status = String(row?.status || "applied").toLowerCase();
  if (status === "reversed" || r === "reversed") {
    return { label: "Reversed", colorScheme: "purple" };
  }
  if (status === "waived" || r === "waived") {
    return { label: "Waived", colorScheme: "gray" };
  }
  if (r === "pending_dues_recovery" || techInfo(row).duesPaise > 0) {
    return { label: "Pending Dues Recovery", colorScheme: "orange" };
  }
  return { label: "Recovered from Wallet", colorScheme: "green" };
};

export default function PenaltyManagement() {
  const toast = useAppToast();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const role = useAppSelector(selectRole);
  const isOwner = isOwnerRole(role);
  const technicians = useAppSelector(selectTechnicians);

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [disputeFilter, setDisputeFilter] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    technicianId: "",
    bookingId: "",
    category: "LATE_ARRIVAL",
    amount: "",
    gstApplicable: false,
    description: "",
  });
  const [creating, setCreating] = useState(false);

  // Reverse / Dispute modal
  const [actionTarget, setActionTarget] = useState(null);
  const [actionMode, setActionMode] = useState("reverse"); // reverse | dispute | view
  const [disputeDecision, setDisputeDecision] = useState("approve");
  const [actionNote, setActionNote] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    dispatch(fetchTechnicians({}));
  }, [dispatch]);

  const loadPenalties = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      setErrorMsg("");
      const params = { page, limit: 20 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;
      if (disputeFilter) params.disputeStatus = disputeFilter;

      const { data, error } = await listPenalties(params);
      if (!silent) setLoading(false);
      if (error) {
        if (!silent) setErrorMsg(error);
        return;
      }
      const list = data?.result ?? data?.rows ?? [];
      setRows(Array.isArray(list) ? list : []);
      setTotal(Number(data?.total ?? list?.length ?? 0));
      setTotalPages(Math.max(1, Number(data?.totalPages ?? 1)));
    },
    [page, debouncedSearch, categoryFilter, statusFilter, disputeFilter]
  );

  useEffect(() => {
    loadPenalties();
  }, [loadPenalties]);

  useAdminLiveSync(
    [ADMIN_FINANCE_EVENT, ADMIN_BOOKING_EVENT],
    () => loadPenalties({ silent: true }),
    { debounceMs: 600 }
  );

  const stats = useMemo(() => {
    let totalAmountPaise = 0;
    let pendingDuesCount = 0;
    let openDisputesCount = 0;
    rows.forEach((r) => {
      if (r.status !== "reversed" && r.status !== "waived") {
        totalAmountPaise += Number(r.totalAmountPaise ?? r.baseAmountPaise ?? 0);
      }
      if (r.recoveryStatus === "pending_dues_recovery") pendingDuesCount += 1;
      if (r.disputeStatus === "open") openDisputesCount += 1;
    });
    return { totalAmountPaise, pendingDuesCount, openDisputesCount };
  }, [rows]);

  const handleCreatePenalty = async () => {
    const amountNum = Number(createForm.amount);
    if (!createForm.technicianId) {
      toast.error("Select a technician");
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      toast.error("Enter a valid penalty amount > ₹0");
      return;
    }
    if (createForm.description.trim().length < 5) {
      toast.error("Enter a reason/description (at least 5 characters)");
      return;
    }
    setCreating(true);
    const { error } = await createPenalty({
      technicianId: createForm.technicianId,
      bookingId: createForm.bookingId.trim() || undefined,
      category: createForm.category,
      amount: amountNum,
      gstApplicable: createForm.gstApplicable,
      description: createForm.description.trim(),
    });
    setCreating(false);
    if (error) {
      toast.error(error, { title: "Failed to record penalty" });
      return;
    }
    toast.success("Technician penalty recorded");
    setCreateOpen(false);
    setCreateForm({
      technicianId: "",
      bookingId: "",
      category: "LATE_ARRIVAL",
      amount: "",
      gstApplicable: false,
      description: "",
    });
    loadPenalties();
  };

  const handleExecuteAction = async () => {
    if (!actionTarget) return;
    if (actionNote.trim().length < 5) {
      toast.error("Enter a reason/note of at least 5 characters");
      return;
    }
    const id = actionTarget._id || actionTarget.id;
    setSubmittingAction(true);
    const { error } =
      actionMode === "reverse"
        ? await reversePenalty(id, { reason: actionNote.trim() })
        : await reviewPenaltyDispute(id, {
            decision: disputeDecision,
            note: actionNote.trim(),
          });
    setSubmittingAction(false);
    if (error) {
      toast.error(error, { title: "Penalty action failed" });
      return;
    }
    toast.success(
      actionMode === "reverse" ? "Penalty reversed & credited" : "Penalty dispute reviewed"
    );
    setActionTarget(null);
    setActionNote("");
    loadPenalties();
  };

  return (
    <Box pt={0} pb={8}>
      <VStack spacing={5} align="stretch">
        <PageHeader
          title="Penalty Management"
          subtitle="Track technician penalties, reasons, linked bookings, amounts, disputes, and wallet recovery status."
          actions={
            <HStack spacing={2} flexWrap="wrap">
              <Button
                size="sm"
                variant="outline"
                colorScheme="teal"
                onClick={() => navigate("/owner/cancellation-management")}
              >
                Cancellation &amp; Penalty Policy
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/owner/technician-payouts")}
              >
                Pay to Technician
              </Button>
              <Button
                size="sm"
                colorScheme="teal"
                leftIcon={<FaPlus />}
                onClick={() => setCreateOpen(true)}
              >
                Add Penalty
              </Button>
              <RefreshButton isLoading={loading} onClick={() => loadPenalties()} />
            </HStack>
          }
        />

        <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4}>
          <KpiCard
            title="Total Penalty Cases"
            value={total.toLocaleString("en-IN")}
            footnote="Structured + cancellation penalties"
            icon={FaShieldAlt}
            iconBg="purple.50"
            iconColor="purple.600"
          />
          <KpiCard
            title="Page Penalty Value"
            value={formatInr(stats.totalAmountPaise)}
            footnote="Active applied penalties on current view"
            icon={FaGavel}
            iconBg="red.50"
            iconColor="red.600"
          />
          <KpiCard
            title="Pending Dues Recovery"
            value={String(stats.pendingDuesCount)}
            footnote="Technicians with unrecovered dues"
            icon={FaExclamationTriangle}
            iconBg="orange.50"
            iconColor="orange.600"
          />
          <KpiCard
            title="Open Disputes"
            value={String(stats.openDisputesCount)}
            footnote="Awaiting Owner review"
            icon={FaCheckCircle}
            iconBg="teal.50"
            iconColor="teal.600"
          />
        </SimpleGrid>

        <Card>
          <CardBody>
            <Flex gap={3} mb={4} flexWrap="wrap" align="center">
              <InputGroup size="sm" maxW={{ base: "100%", md: "260px" }}>
                <InputLeftElement pointerEvents="none">
                  <Icon as={FaSearch} color="gray.400" />
                </InputLeftElement>
                <Input
                  placeholder="Search tech, ref code, reason..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  borderRadius="8px"
                />
              </InputGroup>
              <Select
                size="sm"
                maxW="180px"
                borderRadius="8px"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="All Categories"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
              <Select
                size="sm"
                maxW="160px"
                borderRadius="8px"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="All Statuses"
              >
                <option value="applied">Applied</option>
                <option value="reversed">Reversed</option>
                <option value="waived">Waived</option>
              </Select>
              <Select
                size="sm"
                maxW="170px"
                borderRadius="8px"
                value={disputeFilter}
                onChange={(e) => {
                  setDisputeFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="All Disputes"
              >
                <option value="open">Dispute Open</option>
                <option value="approved">Dispute Approved</option>
                <option value="rejected">Dispute Rejected</option>
              </Select>
            </Flex>

            {errorMsg ? (
              <Alert status="error" borderRadius="10px" mb={4}>
                <AlertIcon />
                <AlertDescription fontSize="sm">{errorMsg}</AlertDescription>
              </Alert>
            ) : loading ? (
              <TableSkeleton rows={6} columns={7} />
            ) : rows.length === 0 ? (
              <EmptyState
                icon={FaShieldAlt}
                title="No technician penalties found"
                description="Cancellation, complaint, and manual technician penalties will appear here."
              />
            ) : (
              <Box overflowX="auto">
                <Table size="sm" variant="simple">
                  <Thead bg="gray.50">
                    <Tr>
                      <Th>Reference &amp; Date</Th>
                      <Th>Technician</Th>
                      <Th>Category &amp; Reason</Th>
                      <Th>Booking Details</Th>
                      <Th isNumeric>Penalty Amount</Th>
                      <Th>Recovery Status</Th>
                      <Th textAlign="right">Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {rows.map((row) => {
                      const tech = techInfo(row);
                      const rec = recoveryMeta(row);
                      const booking = row.bookingId && typeof row.bookingId === "object" ? row.bookingId : null;
                      const bookingId = booking?._id || row.bookingId;
                      const bookingCode =
                        booking?.bookingCode ||
                        (bookingId ? `#${String(bookingId).slice(-6).toUpperCase()}` : null);
                      return (
                        <Tr key={row._id || row.id} _hover={{ bg: "gray.50" }}>
                          <Td>
                            <Text fontSize="xs" fontWeight="700" fontFamily="mono">
                              {row.referenceCode || `#${String(row._id || "").slice(-8)}`}
                            </Text>
                            <Text fontSize="2xs" color="gray.500">
                              {formatDateTime(row.createdAt)}
                            </Text>
                          </Td>
                          <Td>
                            <RecordLink
                              type="technician"
                              id={tech.id}
                              label={tech.name}
                              fontSize="sm"
                              fontWeight="700"
                            />
                            {tech.mobile && (
                              <Text fontSize="2xs" color="gray.500" fontFamily="mono">
                                {tech.mobile}
                              </Text>
                            )}
                          </Td>
                          <Td maxW="280px">
                            <Badge colorScheme="purple" fontSize="2xs" mb={1}>
                              {String(row.category || "OTHER").replace(/_/g, " ")}
                            </Badge>
                            <Text fontSize="xs" color="gray.700" noOfLines={2}>
                              {row.description || row.reason || "—"}
                            </Text>
                          </Td>
                          <Td>
                            {bookingId ? (
                              <Box>
                                <RecordLink
                                  type="booking"
                                  id={bookingId}
                                  label={bookingCode}
                                  fontSize="xs"
                                  fontWeight="700"
                                  fontFamily="mono"
                                />
                                <Text fontSize="2xs" color="gray.500">
                                  {booking?.bookingType ? `${booking.bookingType} · ` : ""}
                                  {booking?.status || ""}
                                </Text>
                              </Box>
                            ) : (
                              <Text fontSize="xs" color="gray.400">
                                Direct / Non-booking
                              </Text>
                            )}
                          </Td>
                          <Td isNumeric>
                            <Text fontSize="sm" fontWeight="800" color="red.600">
                              {formatInr(row.totalAmountPaise ?? row.baseAmountPaise ?? 0)}
                            </Text>
                            {row.gstApplicable && row.gstAmountPaise > 0 && (
                              <Text fontSize="2xs" color="gray.500">
                                Incl. GST {formatInr(row.gstAmountPaise)}
                              </Text>
                            )}
                          </Td>
                          <Td>
                            <VStack align="start" spacing={1}>
                              <StatusBadge
                                colorScheme={rec.colorScheme}
                                label={rec.label}
                                variant="subtle"
                              />
                              {tech.duesPaise > 0 && row.status === "applied" && (
                                <Text fontSize="2xs" color="orange.700" fontWeight="600">
                                  Tech Dues: {formatInr(tech.duesPaise)}
                                </Text>
                              )}
                              {row.disputeStatus && row.disputeStatus !== "none" && (
                                <Badge colorScheme={row.disputeStatus === "open" ? "red" : "teal"} fontSize="2xs">
                                  Dispute: {row.disputeStatus}
                                </Badge>
                              )}
                            </VStack>
                          </Td>
                          <Td textAlign="right">
                            <HStack spacing={1} justify="flex-end">
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  setActionTarget(row);
                                  setActionMode("view");
                                  setActionNote("");
                                }}
                              >
                                View
                              </Button>
                              {isOwner && row.status === "applied" && row.disputeStatus === "open" && (
                                <Button
                                  size="xs"
                                  colorScheme="orange"
                                  onClick={() => {
                                    setActionTarget(row);
                                    setActionMode("dispute");
                                    setDisputeDecision("approve");
                                    setActionNote("");
                                  }}
                                >
                                  Review Dispute
                                </Button>
                              )}
                              {isOwner && row.status === "applied" && (
                                <Button
                                  size="xs"
                                  variant="outline"
                                  colorScheme="purple"
                                  leftIcon={<FaUndoAlt size={10} />}
                                  onClick={() => {
                                    setActionTarget(row);
                                    setActionMode("reverse");
                                    setActionNote("");
                                  }}
                                >
                                  Reverse
                                </Button>
                              )}
                            </HStack>
                          </Td>
                        </Tr>
                      );
                    })}
                  </Tbody>
                </Table>
              </Box>
            )}

            <Flex justify="space-between" align="center" mt={4}>
              <Text fontSize="xs" color="gray.500">
                Page {page} of {totalPages} ({total} total penalties)
              </Text>
              <HStack spacing={2}>
                <Button size="xs" isDisabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Prev
                </Button>
                <Button
                  size="xs"
                  isDisabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </HStack>
            </Flex>
          </CardBody>
        </Card>
      </VStack>

      {/* Add Penalty Modal */}
      <AppModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Technician Penalty"
        size="md"
        primaryAction={{
          label: "Record Penalty",
          onClick: handleCreatePenalty,
          isLoading: creating,
          colorScheme: "red",
        }}
        secondaryAction={{ label: "Cancel", onClick: () => setCreateOpen(false) }}
      >
        <VStack spacing={3} align="stretch">
          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Technician</FormLabel>
            <Select
              size="sm"
              placeholder="Select technician..."
              value={createForm.technicianId}
              onChange={(e) => setCreateForm((p) => ({ ...p, technicianId: e.target.value }))}
            >
              {(technicians || []).map((t) => {
                const name =
                  t.name ||
                  [t.userId?.fname, t.userId?.lname].filter(Boolean).join(" ") ||
                  t.mobileNumber ||
                  t._id;
                return (
                  <option key={t._id} value={t._id}>
                    {name} {t.userId?.mobileNumber ? `(${t.userId.mobileNumber})` : ""}
                  </option>
                );
              })}
            </Select>
          </FormControl>
          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Category</FormLabel>
            <Select
              size="sm"
              value={createForm.category}
              onChange={(e) => setCreateForm((p) => ({ ...p, category: e.target.value }))}
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </FormControl>
          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Base Amount (₹)</FormLabel>
            <Input
              size="sm"
              type="number"
              min={1}
              placeholder="e.g. 250"
              value={createForm.amount}
              onChange={(e) => setCreateForm((p) => ({ ...p, amount: e.target.value }))}
            />
          </FormControl>
          <FormControl>
            <FormLabel fontSize="xs" fontWeight="700">Linked Booking ID (optional)</FormLabel>
            <Input
              size="sm"
              placeholder="24-char Booking ID"
              value={createForm.bookingId}
              onChange={(e) => setCreateForm((p) => ({ ...p, bookingId: e.target.value }))}
            />
          </FormControl>
          <FormControl display="flex" alignItems="center" gap={2}>
            <FormLabel fontSize="xs" fontWeight="700" mb={0}>Apply 18% GST</FormLabel>
            <Switch
              colorScheme="teal"
              isChecked={createForm.gstApplicable}
              onChange={(e) => setCreateForm((p) => ({ ...p, gstApplicable: e.target.checked }))}
            />
          </FormControl>
          <FormControl isRequired>
            <FormLabel fontSize="xs" fontWeight="700">Reason / Passbook Description</FormLabel>
            <Textarea
              size="sm"
              rows={3}
              placeholder="Explain why this penalty is applied..."
              value={createForm.description}
              onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
            />
          </FormControl>
        </VStack>
      </AppModal>

      {/* Detail / Reverse / Dispute Modal */}
      <AppModal
        isOpen={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={
          actionMode === "reverse"
            ? "Reverse Technician Penalty"
            : actionMode === "dispute"
            ? "Review Penalty Dispute"
            : "Penalty Details"
        }
        size="md"
        primaryAction={
          actionMode === "view"
            ? undefined
            : {
                label: actionMode === "reverse" ? "Reverse Penalty" : "Submit Decision",
                onClick: handleExecuteAction,
                isLoading: submittingAction,
                colorScheme: "purple",
              }
        }
        secondaryAction={{
          label: actionMode === "view" ? "Close" : "Cancel",
          onClick: () => setActionTarget(null),
        }}
      >
        {actionTarget && (
          <VStack align="stretch" spacing={3} fontSize="sm">
            <Box p={3} bg="gray.50" borderRadius="10px">
              <Text><b>Reference:</b> {actionTarget.referenceCode || actionTarget._id}</Text>
              <Text><b>Technician:</b> {techInfo(actionTarget).name}</Text>
              <Text><b>Amount:</b> {formatInr(actionTarget.totalAmountPaise ?? actionTarget.baseAmountPaise ?? 0)}</Text>
              <Text><b>Reason:</b> {actionTarget.description || actionTarget.reason || "—"}</Text>
              <Text><b>Recovery:</b> {recoveryMeta(actionTarget).label}</Text>
              {actionTarget.disputeReason && (
                <Text><b>Technician Dispute:</b> {actionTarget.disputeReason}</Text>
              )}
            </Box>
            {actionMode === "dispute" && (
              <FormControl>
                <FormLabel fontSize="xs" fontWeight="700">Dispute Decision</FormLabel>
                <Select
                  size="sm"
                  value={disputeDecision}
                  onChange={(e) => setDisputeDecision(e.target.value)}
                >
                  <option value="approve">Approve Dispute (Reverse &amp; Credit Technician)</option>
                  <option value="reject">Reject Dispute (Keep Penalty Applied)</option>
                </Select>
              </FormControl>
            )}
            {actionMode !== "view" && (
              <FormControl isRequired>
                <FormLabel fontSize="xs" fontWeight="700">Audit Reason / Note</FormLabel>
                <Textarea
                  size="sm"
                  rows={3}
                  placeholder="Enter at least 5 characters explaining this decision..."
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                />
              </FormControl>
            )}
          </VStack>
        )}
      </AppModal>
    </Box>
  );
}
