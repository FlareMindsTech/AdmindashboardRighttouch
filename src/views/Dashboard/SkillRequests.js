// src/views/Dashboard/SkillRequests.js — Technician Skill Requests (Admin)
// Covers Postman folder 8: GET /admin/technician-skill-requests,
// PUT /admin/technician-skill-requests/:requestId/review
import React, { useState, useEffect, useCallback, useRef } from "react";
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
  Spinner,
  Center,
  HStack,
  Select,
  Textarea,
  FormControl,
  FormLabel,
  Switch,
} from "@chakra-ui/react";
import Card from "components/Card/Card.js";
import CardBody from "components/Card/CardBody.js";
import CardHeader from "components/Card/CardHeader.js";
import { MobileCard, MobileCardActions } from "components/common/MobileCard";
import StatusBadge from "components/common/StatusBadge";
import { ExportCsvButton, TableSkeleton } from "components/common";
import useCsvExport from "hooks/useCsvExport";
import { fetchAllPages } from "utils/exportCsv";
import { listSkillRequests, reviewSkillRequest } from "api/skillRequests";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { hasActionPermission, isOwnerRole } from "config/accessPolicy";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import { ADMIN_TECH_REQUEST_EVENT } from "hooks/useAdminSocket";

const BRAND = "#008080";

const statusColor = (s) => {
  const v = String(s || "").toLowerCase();
  if (["approved", "accepted", "resolved"].includes(v)) return "green";
  if (["rejected"].includes(v)) return "red";
  return "yellow";
};

export default function SkillRequests({ embedded = false }) {
  const toast = useAppToast();
  const { exporting: exportingSkills, runExport: exportSkills } = useCsvExport();
  const authUser = useAppSelector(selectUser);
  const userRole = useAppSelector(selectRole);
  const canReview =
    isOwnerRole(userRole) ||
    hasActionPermission(authUser || { role: userRole }, "technicians", "manage_skills");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const listReqRef = useRef(0);
  const perPage = 10;

  const [reviewTarget, setReviewTarget] = useState(null);
  const [action, setAction] = useState("accept");
  const [remarks, setRemarks] = useState("");
  const [autoEnable, setAutoEnable] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // `silent` = background live refresh: no spinner and no error toast, and a
  // failed refresh keeps the rows already on screen.
  const fetchList = useCallback(async ({ silent = false } = {}) => {
    const reqId = ++listReqRef.current;
    if (!silent) setLoading(true);
    // The server pages the list (it returns at most 50 rows unasked), so ask
    // for the page on screen and use its total for the pager.
    const params = { page, limit: perPage };
    if (statusFilter) params.status = statusFilter;
    const { data, error } = await listSkillRequests(params);
    // A newer request (page or filter changed) owns the table now.
    if (reqId !== listReqRef.current) return;
    setLoading(false);
    if (error) {
      if (silent) return;
      setLoadError(error);
      toast.error(error, { id: "skill-requests-load-error", title: "Failed to load skill requests", duration: 3000, isClosable: true });
      return;
    }
    setLoadError(null);
    const list = data?.result ?? data?.data ?? data ?? [];
    const nextRows = Array.isArray(list) ? list : list?.requests ?? [];
    setRows(nextRows);
    const rawTotal = data?.total ?? data?.result?.total ?? data?.pagination?.total;
    setTotal(Number.isFinite(Number(rawTotal)) ? Number(rawTotal) : nextRows.length);
  }, [statusFilter, page, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // New or reviewed skill requests (from the app or another admin) appear without a manual refresh.
  useAdminLiveSync([ADMIN_TECH_REQUEST_EVENT], () => fetchList({ silent: true }), {
    debounceMs: 600,
    shouldSync: ({ detail }) => String(detail?.event || "").startsWith("skill_request:"),
  });

  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const pageRows = rows;

  // Reviewing the last request on the last page leaves that page empty.
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const openReview = (row) => {
    setReviewTarget(row);
    setAction("accept");
    setRemarks("");
    setAutoEnable(true);
  };

  const submitReview = async () => {
    if (!reviewTarget) return;
    if (action === "reject" && !remarks.trim()) {
      toast.error("Add a reason when rejecting", { title: "Remarks required", duration: 3000, isClosable: true });
      return;
    }
    const id = reviewTarget._id || reviewTarget.requestId || reviewTarget.id;
    if (!id) return;
    setSubmitting(true);
    const { error } = await reviewSkillRequest(id, {
      action,
      adminRemarks: remarks,
      autoEnableInZone: autoEnable,
    });
    setSubmitting(false);
    if (error) {
      toast.error(error, { title: "Review failed", duration: 3000, isClosable: true });
      return;
    }
    toast({ title: `Request ${action}ed`, status: "success", duration: 2500, isClosable: true });
    setReviewTarget(null);
    fetchList();
  };

  const idOf = (r) => r?._id || r?.requestId || r?.id || "—";
  const techOf = (r) =>
    r?.technicianName || r?.technician?.name || r?.technicianId || "—";
  const skillOf = (r) => r?.skill || r?.serviceName || r?.serviceId || "—";
  const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "—");
  const isReadOnlyTarget = Boolean(reviewTarget && reviewTarget.status !== "pending");

  const handleExportSkills = () =>
    exportSkills({
      fileBase: "skill_requests",
      sheetName: "Skill Requests",
      load: () =>
        fetchAllPages(async (p, limit) => {
          const params = { page: p, limit };
          if (statusFilter) params.status = statusFilter;
          const { data, error } = await listSkillRequests(params);
          if (error) throw new Error(error);
          const list = data?.result ?? data?.data ?? data ?? [];
          const pageList = Array.isArray(list) ? list : list?.requests ?? [];
          const rawTotal = data?.total ?? data?.result?.total ?? data?.pagination?.total;
          return { rows: pageList, total: rawTotal };
        }),
      columns: [
        { label: "Request ID", value: (r) => idOf(r) },
        { label: "Technician", value: (r) => techOf(r) },
        { label: "Skill / Service", value: (r) => skillOf(r) },
        { label: "Status", value: (r) => r?.status || "pending" },
        { label: "Admin Remarks", value: (r) => r?.adminRemarks || r?.remarks || "" },
        { label: "Requested At", value: (r) => r?.createdAt || r?.requestedAt, type: "date" },
      ],
    });

  const headerControls = (
    <HStack spacing={2} flexWrap="wrap">
      <Select aria-label="Status filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} maxW="200px" size="sm" placeholder="All statuses">
        <option value="pending">Pending</option>
        <option value="approved">Approved</option>
        <option value="rejected">Rejected</option>
      </Select>
      <ExportCsvButton
        onClick={handleExportSkills}
        isLoading={exportingSkills}
        isDisabled={loading || rows.length === 0}
        aria-label="Export skill requests to Excel"
      />
      <RefreshButton
        isLoading={loading}
        onClick={fetchList}
        aria-label="Refresh skill requests"
      />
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
                <Heading size="md">Skill Requests</Heading>
              </Box>
              {headerControls}
            </Flex>
          </CardHeader>
        )}
        <CardBody>
          {loadError ? (
            <ErrorState
              compact
              error={loadError}
              title="Could not load skill requests"
              onRetry={fetchList}
            />
          ) : loading ? (
            <Box py={4}>
              <TableSkeleton rows={6} columns={5} />
            </Box>
          ) : pageRows.length === 0 ? (
            <Center py={10}><Text color="gray.500">No skill requests found.</Text></Center>
          ) : (
            <>
              <Box overflowX="auto" display={{ base: "none", md: "block" }}>
                <Table variant="simple" size="sm">
                  <Thead>
                    <Tr>
                      <Th>Request</Th>
                      <Th>Requester (Technician)</Th>
                      <Th>Skill / Service</Th>
                      <Th>Submitted</Th>
                      <Th>Reviewed By</Th>
                      <Th>Status</Th>
                      <Th>Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {pageRows.map((r) => (
                      <Tr key={idOf(r)}>
                        <Td fontSize="xs" fontFamily="mono">{String(idOf(r)).slice(-8)}</Td>
                        <Td>
                          <Text fontSize="sm" fontWeight="600">{techOf(r)}</Text>
                          <Text fontSize="xs" color="gray.500">
                            {[r.technicianMobile, r.technicianEmail].filter(Boolean).join(" • ") || "—"}
                          </Text>
                        </Td>
                        <Td>
                          <Text fontSize="sm" fontWeight="600">{skillOf(r)}</Text>
                          <Text fontSize="xs" color="gray.500">{r.experienceYears ?? 0} yrs exp</Text>
                        </Td>
                        <Td fontSize="xs">{fmtDate(r.createdAt || r.requestedAt)}</Td>
                        <Td>
                          {r.status === "pending" ? (
                            <Text fontSize="xs" color="gray.400">Pending review</Text>
                          ) : (
                            <Box>
                              <Text fontSize="xs" fontWeight="600">{r.reviewedByName || r.reviewedBy || "Admin"}</Text>
                              <Text fontSize="2xs" color="gray.500">{fmtDate(r.reviewedAt)}</Text>
                            </Box>
                          )}
                        </Td>
                        <Td>
                          <StatusBadge
                            colorScheme={statusColor(r.status)}
                            label={r.status || "pending"}
                            variant="subtle"
                          />
                        </Td>
                        <Td>
                          {r.status === "pending" ? (
                            <Button size="xs" variant="brand" isDisabled={!canReview} onClick={() => openReview(r)}>Review</Button>
                          ) : (
                            <Button size="xs" variant="outline" colorScheme="teal" onClick={() => openReview(r)}>View</Button>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
              <Box display={{ base: "block", md: "none" }}>
                {pageRows.map((r) => (
                  <MobileCard key={idOf(r)} title={skillOf(r)} subtitle={techOf(r)}>
                    <StatusBadge
                      colorScheme={statusColor(r.status)}
                      label={r.status || "pending"}
                      variant="subtle"
                    />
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
              <Flex justify="space-between" align="center" mt={4}>
                <Text fontSize="sm" color="gray.500">Page {page} of {totalPages} ({total})</Text>
                <HStack>
                  <Button size="sm" isDisabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                  <Button size="sm" isDisabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </HStack>
              </Flex>
            </>
          )}
        </CardBody>
      </Card>

      <AppModal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={isReadOnlyTarget ? "Skill request details" : "Review skill request"}
        size="md"
        primaryAction={
          isReadOnlyTarget
            ? undefined
            : {
                label: "Submit",
                onClick: submitReview,
                isLoading: submitting,
                colorScheme: "teal",
              }
        }
        secondaryAction={{ label: isReadOnlyTarget ? "Close" : "Cancel", onClick: () => setReviewTarget(null) }}
      >
        {reviewTarget && (
          <Box mb={4} fontSize="sm">
            <Text><b>Requester:</b> {techOf(reviewTarget)}{reviewTarget.technicianMobile ? ` (${reviewTarget.technicianMobile})` : ""}</Text>
            {reviewTarget.technicianEmail && <Text><b>Email:</b> {reviewTarget.technicianEmail}</Text>}
            <Text><b>Skill:</b> {skillOf(reviewTarget)}</Text>
            <Text><b>Experience:</b> {reviewTarget.experienceYears ?? 0} yrs</Text>
            <Text><b>Reason:</b> {reviewTarget.reason || "—"}</Text>
            <Text><b>Submitted At:</b> {fmtDate(reviewTarget.createdAt || reviewTarget.requestedAt)}</Text>
            {isReadOnlyTarget && (
              <>
                <Text><b>Status:</b> {reviewTarget.status}</Text>
                <Text><b>Reviewed By:</b> {reviewTarget.reviewedByName || reviewTarget.reviewedBy || "Admin"}{reviewTarget.reviewedByEmail ? ` (${reviewTarget.reviewedByEmail})` : ""}</Text>
                <Text><b>Reviewed At:</b> {fmtDate(reviewTarget.reviewedAt)}</Text>
                <Text><b>Admin Remarks:</b> {reviewTarget.adminRemarks || reviewTarget.remarks || "—"}</Text>
              </>
            )}
            {Array.isArray(reviewTarget.documentUrls) && reviewTarget.documentUrls.length > 0 && (
              <Text><b>Documents:</b> {reviewTarget.documentUrls.length} attached</Text>
            )}
          </Box>
        )}
        {!isReadOnlyTarget && (
          <>
            <FormControl mb={3}>
              <FormLabel>Decision</FormLabel>
              <Select value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="accept">Accept</option>
                <option value="reject">Reject</option>
              </Select>
            </FormControl>
            <FormControl mb={3}>
              <FormLabel>Admin remarks</FormLabel>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Reason / notes" />
            </FormControl>
            <FormControl display="flex" alignItems="center" gap={2}>
              <FormLabel mb={0}>Auto-enable in zone</FormLabel>
              <Switch isChecked={autoEnable} onChange={(e) => setAutoEnable(e.target.checked)} colorScheme="teal" />
            </FormControl>
          </>
        )}
      </AppModal>
    </Box>
  );
}
