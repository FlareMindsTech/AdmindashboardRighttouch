import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaExternalLinkAlt, FaInbox, FaUserCheck, FaUserSlash } from "react-icons/fa";
import {
  DataTable,
  PageHeader,
  RecordLink,
  RefreshButton,
  StatusBadge,
} from "components/common";
import Card from "components/Card/Card.js";
import CardBody from "components/Card/CardBody.js";
import { getAdminOverview } from "api/overview";
import { getAllKYC, getAllTechnicians } from "api/technicians";
import { getWithdrawals } from "api/wallet";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { useAdminLiveSync } from "hooks/useAdminLiveSync";
import {
  ADMIN_FINANCE_EVENT,
  ADMIN_TECHNICIAN_EVENT,
  ADMIN_TECH_REQUEST_EVENT,
} from "hooks/useAdminSocket";
import { technicianUrl } from "utils/recordLinks";
import SkillRequests from "./SkillRequests";
import BankChangeRequests from "./BankChangeRequests";

const getTechId = (t) => String(t?._id || t?.id || "");
const getTechName = (t) => {
  const user = t?.userId && typeof t.userId === "object" ? t.userId : null;
  const full = user
    ? `${user.fname || ""} ${user.lname || ""}`.trim()
    : `${t?.fname || ""} ${t?.lname || ""}`.trim();
  return full || t?.technicianName || t?.name || user?.mobileNumber || "Technician";
};
const getTechPhone = (t) =>
  t?.userId?.mobileNumber || t?.mobileNumber || t?.phone || "—";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function TechnicianCare() {
  const navigate = useNavigate();
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;

  const canViewSkillRequests = canAccessPath(authSubject, "/owner/skill-requests");
  const canViewBankChanges = canAccessPath(authSubject, "/owner/bank-change-requests");
  const canViewPayouts = canAccessPath(authSubject, "/owner/technician-payouts");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [attention, setAttention] = useState({});
  const [technicians, setTechnicians] = useState([]);
  const [kycRecords, setKycRecords] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);

  const loadInbox = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      else setRefreshing(true);
      if (!quiet) setError("");

      try {
        const [overviewRes, techRes, kycRes, withdrawalsRes] = await Promise.all([
          getAdminOverview("today"),
          getAllTechnicians(),
          getAllKYC(),
          canViewPayouts
            ? getWithdrawals({ status: "requested,pending", page: 1, limit: 25 })
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (techRes?.error && !quiet) {
          setError(techRes.error);
        }

        const ov = overviewRes?.data?.result || overviewRes?.data || {};
        if (ov?.attention) setAttention(ov.attention);

        const techList =
          techRes?.data?.result ||
          techRes?.data?.admins ||
          techRes?.data?.technicians ||
          techRes?.data?.data ||
          techRes?.data ||
          [];
        setTechnicians(Array.isArray(techList) ? techList : []);

        const kycList =
          kycRes?.data?.result ||
          kycRes?.data?.kyc ||
          kycRes?.data?.data ||
          kycRes?.data ||
          [];
        setKycRecords(Array.isArray(kycList) ? kycList : []);

        if (canViewPayouts) {
          const wList =
            withdrawalsRes?.data?.result ||
            withdrawalsRes?.data?.requests ||
            withdrawalsRes?.data?.data ||
            [];
          setWithdrawals(Array.isArray(wList) ? wList : []);
        }
      } catch (err) {
        if (!quiet) setError(err?.message || "Failed to load Technician Care inbox");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canViewPayouts]
  );

  useEffect(() => {
    loadInbox(false);
  }, [loadInbox]);

  useAdminLiveSync(
    [ADMIN_TECHNICIAN_EVENT, ADMIN_TECH_REQUEST_EVENT, ADMIN_FINANCE_EVENT],
    () => loadInbox(true),
    {
      debounceMs: 600,
      shouldSync: ({ detail }) =>
        String(detail?.event || "") !== "technician:location_update",
    }
  );

  const kycByTechId = useMemo(() => {
    const map = new Map();
    kycRecords.forEach((k) => {
      const tid = String(k?.technicianId?._id || k?.technicianId || "");
      if (tid) map.set(tid, k);
    });
    return map;
  }, [kycRecords]);

  const applicationsRows = useMemo(() => {
    return technicians.filter((t) => {
      const tid = getTechId(t);
      const kyc = kycByTechId.get(tid);
      const status = String(kyc?.verificationStatus || kyc?.status || "").toLowerCase();
      const verified = Boolean(kyc?.kycVerified || t?.kycVerified || status === "approved");
      if (verified || status === "rejected") return false;
      return status === "pending" || String(t?.workStatus || "pending").toLowerCase() === "pending";
    });
  }, [technicians, kycByTechId]);

  const suspendedRows = useMemo(() => {
    return technicians.filter((t) => {
      const ws = String(t?.workStatus || "").toLowerCase();
      return ws === "suspended" || ws === "under_review" || t?.status === "Inactive";
    });
  }, [technicians]);

  const appColumns = useMemo(
    () => [
      {
        key: "name",
        label: "Technician",
        cell: (row) => (
          <VStack align="flex-start" spacing={0}>
            <RecordLink
              type="technician"
              id={getTechId(row)}
              label={getTechName(row)}
              fontSize="xs"
              fontWeight="700"
            />
            <Text fontSize="2xs" color="gray.500" fontFamily="mono">
              {getTechPhone(row)}
            </Text>
          </VStack>
        ),
      },
      {
        key: "kyc",
        label: "KYC Status",
        cell: (row) => {
          const kyc = kycByTechId.get(getTechId(row));
          const st = kyc?.verificationStatus || (kyc ? "pending" : "not_submitted");
          return (
            <StatusBadge
              colorScheme={st === "pending" ? "orange" : "gray"}
              label={st.replace(/_/g, " ")}
              variant="subtle"
            />
          );
        },
      },
      {
        key: "workStatus",
        label: "Work Status",
        cell: (row) => (
          <StatusBadge
            colorScheme={row.workStatus === "approved" ? "green" : "yellow"}
            label={row.workStatus || "pending"}
            variant="subtle"
          />
        ),
      },
      {
        key: "training",
        label: "Training",
        cell: (row) => (
          <Badge colorScheme={row.trainingCompleted ? "green" : "gray"} fontSize="2xs">
            {row.trainingCompleted ? "Completed" : "Pending"}
          </Badge>
        ),
      },
    ],
    [kycByTechId]
  );

  const withdrawalColumns = useMemo(
    () => [
      {
        key: "technician",
        label: "Technician",
        cell: (row) => {
          const tech = row.technicianId || row.technician || {};
          const techId = tech._id || tech.id || (typeof row.technicianId === "string" ? row.technicianId : "");
          const user = tech.userId || {};
          const name =
            row.technicianName ||
            `${user.fname || ""} ${user.lname || ""}`.trim() ||
            user.mobileNumber ||
            "Technician";
          return (
            <RecordLink
              type="technician"
              id={techId}
              label={name}
              fontSize="xs"
              fontWeight="700"
            />
          );
        },
      },
      {
        key: "amount",
        label: "Net Payable",
        cell: (row) => {
          const paise =
            row.netPayoutAmountPaise ??
            row.requestedAmountPaise ??
            row.amountPaise ??
            (Number(row.amount) || 0) * 100;
          return (
            <Text fontSize="xs" fontWeight="bold" color="teal.700">
              {formatINR(paise)}
            </Text>
          );
        },
      },
      {
        key: "status",
        label: "Status",
        cell: (row) => (
          <StatusBadge
            colorScheme="orange"
            label={String(row.status || "pending").replace(/_/g, " ")}
            variant="subtle"
          />
        ),
      },
      {
        key: "createdAt",
        label: "Requested",
        cell: (row) => (
          <Text fontSize="2xs" color="gray.500">
            {row.createdAt ? new Date(row.createdAt).toLocaleDateString("en-IN") : "—"}
          </Text>
        ),
      },
    ],
    []
  );

  const suspendedColumns = useMemo(
    () => [
      {
        key: "name",
        label: "Technician",
        cell: (row) => (
          <VStack align="flex-start" spacing={0}>
            <RecordLink
              type="technician"
              id={getTechId(row)}
              label={getTechName(row)}
              fontSize="xs"
              fontWeight="700"
            />
            <Text fontSize="2xs" color="gray.500" fontFamily="mono">
              {getTechPhone(row)}
            </Text>
          </VStack>
        ),
      },
      {
        key: "workStatus",
        label: "Work Status",
        cell: (row) => (
          <StatusBadge
            colorScheme="red"
            label={row.workStatus || row.status || "suspended"}
            variant="subtle"
          />
        ),
      },
      {
        key: "payoutBlocked",
        label: "Payout Hold",
        cell: (row) => (
          <Badge colorScheme={row.payoutBlocked ? "red" : "gray"} fontSize="2xs">
            {row.payoutBlocked ? "Frozen" : "Normal"}
          </Badge>
        ),
      },
    ],
    []
  );

  const tabs = useMemo(() => {
    const list = [
      {
        key: "applications",
        label: "New applications / KYC",
        count: attention?.pendingKyc ?? applicationsRows.length,
        fullListTo: "/owner/admin-management?kyc=pending",
        render: () => (
          <DataTable
            columns={appColumns}
            rows={applicationsRows.slice(0, 25)}
            keyExtractor={getTechId}
            isLoading={loading}
            onRowClick={(row) => navigate(technicianUrl(getTechId(row)))}
            emptyIcon={FaUserCheck}
            emptyTitle="No pending applications or KYC"
            emptyDescription="All submitted technician KYC applications have been reviewed."
          />
        ),
      },
    ];

    if (canViewSkillRequests) {
      list.push({
        key: "skills",
        label: "Skill requests",
        count: attention?.pendingSkillRequests ?? 0,
        fullListTo: "/owner/skill-requests",
        render: () => <SkillRequests embedded />,
      });
    }

    if (canViewBankChanges) {
      list.push({
        key: "bank",
        label: "Bank changes",
        count: attention?.pendingBankChanges ?? 0,
        fullListTo: "/owner/bank-change-requests",
        render: () => <BankChangeRequests embedded />,
      });
    }

    if (canViewPayouts) {
      list.push({
        key: "withdrawals",
        label: "Withdrawals",
        count: attention?.pendingWithdrawals ?? withdrawals.length,
        fullListTo: "/owner/technician-payouts?status=requested",
        render: () => (
          <DataTable
            columns={withdrawalColumns}
            rows={withdrawals}
            keyExtractor={(w) => String(w._id || w.withdrawalId)}
            isLoading={loading}
            onRowClick={(row) => {
              const tid = row.technicianId?._id || row.technicianId;
              if (tid) navigate(technicianUrl(tid));
            }}
            emptyIcon={FaInbox}
            emptyTitle="No pending withdrawals"
            emptyDescription="No technician withdrawal requests are waiting for review."
          />
        ),
      });
    }

    list.push({
      key: "suspended",
      label: "Suspended / under review",
      count: suspendedRows.length,
      fullListTo: "/owner/admin-management?workStatus=suspended",
      render: () => (
        <DataTable
          columns={suspendedColumns}
          rows={suspendedRows.slice(0, 25)}
          keyExtractor={getTechId}
          isLoading={loading}
          onRowClick={(row) => navigate(technicianUrl(getTechId(row)))}
          emptyIcon={FaUserSlash}
          emptyTitle="No suspended technicians"
          emptyDescription="No technicians are currently suspended or under review."
        />
      ),
    });

    return list;
  }, [
    attention,
    applicationsRows,
    appColumns,
    canViewSkillRequests,
    canViewBankChanges,
    canViewPayouts,
    withdrawals,
    withdrawalColumns,
    suspendedRows,
    suspendedColumns,
    loading,
    navigate,
  ]);

  return (
    <Box pt={0}>
      <PageHeader
        title="Care Inbox"
        subtitle="Review technician onboarding, KYC, skill requests, bank changes, withdrawals, and holds."
        actions={
          <RefreshButton
            isLoading={refreshing || loading}
            onClick={() => loadInbox(false)}
            aria-label="Refresh Care Inbox"
          />
        }
      />

      {error && (
        <Alert status="error" borderRadius="xl" mb={4}>
          <AlertIcon />
          <Text fontSize="sm">{error}</Text>
        </Alert>
      )}

      <Card>
        <CardBody p={{ base: 3, md: 5 }}>
          <Tabs colorScheme="teal" isLazy>
            <TabList overflowX="auto" whiteSpace="nowrap" mb={4}>
              {tabs.map((t) => (
                <Tab key={t.key} fontWeight="600" fontSize="xs" flexShrink={0}>
                  <HStack spacing={2}>
                    <Text>{t.label}</Text>
                    <Badge
                      colorScheme={t.count > 0 ? "teal" : "gray"}
                      borderRadius="full"
                      px={2}
                      fontSize="2xs"
                    >
                      {t.count}
                    </Badge>
                  </HStack>
                </Tab>
              ))}
            </TabList>

            <TabPanels>
              {tabs.map((t) => (
                <TabPanel key={t.key} p={0}>
                  <Flex justify="flex-end" mb={3}>
                    <Button
                      as={RouterLink}
                      to={t.fullListTo}
                      size="xs"
                      variant="outline"
                      colorScheme="teal"
                      rightIcon={<FaExternalLinkAlt size="10px" />}
                    >
                      Open full list
                    </Button>
                  </Flex>
                  {t.render()}
                </TabPanel>
              ))}
            </TabPanels>
          </Tabs>
        </CardBody>
      </Card>
    </Box>
  );
}
