// src/views/Dashboard/BankChangeRequests.js — Technician bank change approvals (P17 #10).
// A technician's edit of verified bank details waits here. Payouts keep going
// to the current verified account until the Owner approves the new one.
import React, { useState, useEffect, useCallback } from "react";
import { useAppToast } from "components/feedback";
import AppModal from "components/common/AppModal";
import RefreshButton from "components/common/RefreshButton";
import ErrorState from "components/feedback/ErrorState";
import {
  Box,
  Button,
  Flex,
  Heading,
  Text,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  Center,
  HStack,
  Select,
  Textarea,
  FormControl,
  FormLabel,
  SimpleGrid,
} from "@chakra-ui/react";
import Card from "components/Card/Card.js";
import CardBody from "components/Card/CardBody.js";
import CardHeader from "components/Card/CardHeader.js";
import { MobileCard, MobileCardActions } from "components/common/MobileCard";
import StatusBadge from "components/common/StatusBadge";
import { ExportCsvButton, TableSkeleton } from "components/common";
import useCsvExport from "hooks/useCsvExport";
import { listBankChangeRequests, reviewBankChangeRequest } from "api/bankChangeRequests";
import { useAppSelector } from "store/hooks";
import { selectRole } from "store/slices/authSlice";
import { isOwnerRole } from "config/accessPolicy";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import { ADMIN_TECH_REQUEST_EVENT, ADMIN_TECHNICIAN_EVENT } from "hooks/useAdminSocket";

const statusColor = (s) => {
  const v = String(s || "").toLowerCase();
  if (v === "approved") return "green";
  if (v === "rejected") return "red";
  return "yellow";
};

const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "—");

function BankBox({ title, bank }) {
  const b = bank || {};
  return (
    <Box borderWidth="1px" borderRadius="md" p={3}>
      <Text fontWeight="bold" mb={2}>{title}</Text>
      <Text fontSize="sm"><b>Holder:</b> {b.accountHolderName || "—"}</Text>
      <Text fontSize="sm"><b>Bank:</b> {b.bankName || "—"}</Text>
      <Text fontSize="sm"><b>Account:</b> {b.accountNumberMasked || "—"}</Text>
      <Text fontSize="sm"><b>IFSC:</b> {b.ifscCode || "—"}</Text>
      <Text fontSize="sm"><b>Branch:</b> {b.branchName || "—"}</Text>
      <Text fontSize="sm"><b>UPI:</b> {b.upiId || "—"}</Text>
    </Box>
  );
}

export default function BankChangeRequests({ embedded = false }) {
  const toast = useAppToast();
  const { exporting: exportingBankChanges, runExport: exportBankChanges } = useCsvExport();
  const userRole = useAppSelector(selectRole);
  const canReview = isOwnerRole(userRole);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("pending");

  const [target, setTarget] = useState(null);
  const [decision, setDecision] = useState("approve");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // `silent` = background live refresh: no spinner and no error toast, and a
  // failed refresh keeps the rows already on screen.
  const fetchList = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const { data, error } = await listBankChangeRequests({ status: statusFilter });
    if (!silent) setLoading(false);
    if (error) {
      if (silent) return;
      setLoadError(error);
      toast.error(error, { id: "bank-change-requests-load-error", title: "Failed to load bank change requests", duration: 3000, isClosable: true });
      return;
    }
    setLoadError(null);
    const list = data?.result ?? data?.data ?? data ?? [];
    setRows(Array.isArray(list) ? list : []);
  }, [statusFilter, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // New requests arrive as bank_change:new; approvals/rejections (by any admin)
  // arrive as technician:changed with a bank_change_* action.
  useAdminLiveSync(
    [ADMIN_TECH_REQUEST_EVENT, ADMIN_TECHNICIAN_EVENT],
    () => fetchList({ silent: true }),
    {
      debounceMs: 600,
      shouldSync: ({ detail }) => {
        const name = String(detail?.event || "");
        if (name === "bank_change:new") return true;
        return (
          name === "technician:changed" &&
          String(detail?.payload?.action || "").startsWith("bank_change")
        );
      },
    }
  );

  const openReview = (row) => {
    setTarget(row);
    setDecision("approve");
    setReason("");
  };

  const submitReview = async () => {
    if (!target) return;
    const approve = decision === "approve";
    if (!approve && reason.trim().length < 3) {
      toast.error("Add a reason when rejecting", { title: "Reason required", duration: 3000, isClosable: true });
      return;
    }
    setSubmitting(true);
    const { error } = await reviewBankChangeRequest(target.technicianId, { approve, reason: reason.trim() });
    setSubmitting(false);
    if (error) {
      toast.error(error, { title: "Review failed", duration: 3000, isClosable: true });
      return;
    }
    toast({ title: approve ? "Bank change approved" : "Bank change rejected", status: "success", duration: 2500, isClosable: true });
    setTarget(null);
    fetchList();
  };

  const techOf = (r) => r?.technicianName || r?.technicianId || "—";
  const isReadOnlyTarget = Boolean(target && target.status !== "pending");

  const handleExportBankChanges = () =>
    exportBankChanges({
      fileBase: "bank_change_requests",
      sheetName: "Bank Change Requests",
      load: () => ({ rows }),
      columns: [
        { label: "Technician ID", value: (r) => r?.technicianId || "" },
        { label: "Technician", value: (r) => techOf(r) },
        { label: "Mobile", value: (r) => r?.technicianMobile || "", type: "phone" },
        {
          label: "Current Account",
          value: (r) => `${r?.current?.bankName || ""} ${r?.current?.accountNumberMasked || ""}`.trim() || "—",
        },
        {
          label: "Requested Account",
          value: (r) => `${r?.requested?.bankName || ""} ${r?.requested?.accountNumberMasked || ""}`.trim() || "—",
        },
        { label: "Requested IFSC", value: (r) => r?.requested?.ifscCode || "" },
        { label: "Status", value: (r) => r?.status || "pending" },
        { label: "Requested At", value: (r) => r?.requestedAt, type: "date" },
      ],
    });

  const headerControls = (
    <HStack spacing={2} flexWrap="wrap">
      <Select aria-label="Status filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} maxW="200px" size="sm">
        <option value="pending">Pending</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
      </Select>
      <ExportCsvButton
        onClick={handleExportBankChanges}
        isLoading={exportingBankChanges}
        isDisabled={loading || rows.length === 0}
        aria-label="Export bank change requests to Excel"
      />
      <RefreshButton isLoading={loading} onClick={fetchList} aria-label="Refresh bank change requests" />
    </HStack>
  );

  return (
    <Box pt={0}>
      <Card>
        {embedded ? (
          <Flex justify="flex-end" px={4} pt={4}>
            {headerControls}
          </Flex>
        ) : (
          <CardHeader>
            <Flex justify="space-between" align="center" w="100%" wrap="wrap" gap={3}>
              <Box>
                <Heading size="md">Bank Change Requests</Heading>
                <Text fontSize="sm" color="gray.500">
                  Payouts stay on the current verified account until a change is approved.
                </Text>
              </Box>
              {headerControls}
            </Flex>
          </CardHeader>
        )}
        <CardBody>
          {loadError ? (
            <ErrorState compact error={loadError} title="Could not load bank change requests" onRetry={fetchList} />
          ) : loading ? (
            <Box py={4}><TableSkeleton rows={6} columns={5} /></Box>
          ) : rows.length === 0 ? (
            <Center py={10}><Text color="gray.500">No bank change requests.</Text></Center>
          ) : (
            <>
              <Box overflowX="auto" display={{ base: "none", md: "block" }}>
                <Table variant="simple" size="sm">
                  <Thead>
                    <Tr>
                      <Th>Requester (Technician)</Th>
                      <Th>Current account</Th>
                      <Th>Requested account</Th>
                      <Th>Requested</Th>
                      <Th>Reviewed By</Th>
                      <Th>Status</Th>
                      <Th>Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {rows.map((r) => (
                      <Tr key={r.technicianId}>
                        <Td>
                          <Text fontSize="sm" fontWeight="600">{techOf(r)}</Text>
                          <Text fontSize="xs" color="gray.500">
                            {[r.technicianMobile, r.technicianEmail].filter(Boolean).join(" • ") || "—"}
                          </Text>
                        </Td>
                        <Td fontSize="sm">{r.current?.bankName || "—"} {r.current?.accountNumberMasked || ""}</Td>
                        <Td fontSize="sm">{r.requested?.bankName || "—"} {r.requested?.accountNumberMasked || ""}</Td>
                        <Td fontSize="xs">{fmtDate(r.requestedAt)}</Td>
                        <Td>
                          {r.status === "pending" ? (
                            <Text fontSize="xs" color="gray.400">Pending review</Text>
                          ) : (
                            <Box>
                              <Text fontSize="xs" fontWeight="600">{r.reviewedByName || r.reviewedBy || "Owner"}</Text>
                              <Text fontSize="2xs" color="gray.500">{fmtDate(r.reviewedAt)}</Text>
                            </Box>
                          )}
                        </Td>
                        <Td><StatusBadge colorScheme={statusColor(r.status)} label={r.status} variant="subtle" /></Td>
                        <Td>
                          {r.status === "pending" ? (
                            <Button size="xs" variant="brand" isDisabled={!canReview} onClick={() => openReview(r)}>
                              Review
                            </Button>
                          ) : (
                            <Button size="xs" variant="outline" colorScheme="teal" onClick={() => openReview(r)}>
                              View
                            </Button>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
              <Box display={{ base: "block", md: "none" }}>
                {rows.map((r) => (
                  <MobileCard key={r.technicianId} title={techOf(r)} subtitle={`${r.requested?.bankName || ""} ${r.requested?.accountNumberMasked || ""}`}>
                    <StatusBadge colorScheme={statusColor(r.status)} label={r.status} variant="subtle" />
                    <MobileCardActions
                      actions={[
                        r.status === "pending" && canReview
                          ? { label: "Review", colorScheme: "teal", onClick: () => openReview(r) }
                          : { label: "View Details", colorScheme: "gray", onClick: () => openReview(r) },
                      ]}
                    />
                  </MobileCard>
                ))}
              </Box>
            </>
          )}
        </CardBody>
      </Card>

      <AppModal
        isOpen={Boolean(target)}
        onClose={() => setTarget(null)}
        title={isReadOnlyTarget ? "Bank change request details" : "Review bank change"}
        size="lg"
        primaryAction={
          isReadOnlyTarget
            ? undefined
            : { label: "Submit", onClick: submitReview, isLoading: submitting, colorScheme: "teal" }
        }
        secondaryAction={{ label: isReadOnlyTarget ? "Close" : "Cancel", onClick: () => setTarget(null) }}
      >
        {target && (
          <>
            <Box mb={3} fontSize="sm">
              <Text><b>Requester:</b> {techOf(target)}{target.technicianMobile ? ` (${target.technicianMobile})` : ""}</Text>
              {target.technicianEmail && <Text><b>Email:</b> {target.technicianEmail}</Text>}
              <Text><b>Requested At:</b> {fmtDate(target.requestedAt)}</Text>
              {isReadOnlyTarget && (
                <>
                  <Text><b>Status:</b> {target.status}</Text>
                  <Text><b>Reviewed By:</b> {target.reviewedByName || target.reviewedBy || "Owner"}{target.reviewedByEmail ? ` (${target.reviewedByEmail})` : ""}</Text>
                  <Text><b>Reviewed At:</b> {fmtDate(target.reviewedAt)}</Text>
                  {target.rejectionReason && <Text><b>Rejection Reason:</b> {target.rejectionReason}</Text>}
                </>
              )}
            </Box>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3} mb={4}>
              <BankBox title={target.status === "approved" ? "Previous verified account" : "Current (verified)"} bank={target.current} />
              <BankBox title="Requested" bank={target.requested} />
            </SimpleGrid>
          </>
        )}
        {!isReadOnlyTarget && (
          <>
            <FormControl mb={3}>
              <FormLabel>Decision</FormLabel>
              <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
                <option value="approve">Approve: payouts move to the new account</option>
                <option value="reject">Reject: keep the current account</option>
              </Select>
            </FormControl>
            <FormControl>
              <FormLabel>Reason {decision === "reject" ? "(required)" : "(optional)"}</FormLabel>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Shown to the technician when rejected" />
            </FormControl>
          </>
        )}
      </AppModal>
    </Box>
  );
}
