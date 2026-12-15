import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaExclamationTriangle } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink, StatusBadge } from "components/common";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import { listComplaints, listRefunds } from "api/refundsComplaints";
import { getComplaintAgeMeta } from "utils/complaintAge";

const formatINR = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function ComplaintsRefundsTab({ customerId }) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canViewComplaints = canAccessPath(authSubject, "/owner/complaints");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [complaints, setComplaints] = useState([]);
  const [refunds, setRefunds] = useState([]);

  const loadData = useCallback(async () => {
    if (!customerId || !canViewComplaints) return;
    setLoading(true);
    setError("");
    try {
      const [compRes, refRes] = await Promise.all([
        listComplaints({ customerId, status: "all", page: 1, limit: 50 }),
        listRefunds({ customerId, page: 1, limit: 100 }),
      ]);
      if (compRes?.error && refRes?.error) {
        setError(compRes.error || refRes.error);
      } else {
        const compRows =
          compRes?.data?.result?.reports ||
          compRes?.data?.reports ||
          [];
        const refRows =
          refRes?.data?.result?.refunds ||
          refRes?.data?.refunds ||
          [];
        setComplaints(Array.isArray(compRows) ? compRows : []);
        setRefunds(Array.isArray(refRows) ? refRows : []);
      }
    } catch (err) {
      setError(err?.message || "Failed to load complaints and refunds");
    } finally {
      setLoading(false);
    }
  }, [customerId, canViewComplaints]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canViewComplaints) {
    return (
      <EmptyState
        icon={FaExclamationTriangle}
        title="Permission required"
        description="Your account does not have access to Complaints & Refunds."
      />
    );
  }

  if (loading) {
    return <LoadingState type="list" rows={4} columns={3} />;
  }

  if (error) {
    return (
      <Alert status="error" borderRadius="xl" flexDirection="column" alignItems="flex-start" gap={2}>
        <HStack>
          <AlertIcon />
          <Text fontSize="sm" fontWeight="bold">Failed to load complaints & refunds</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (complaints.length === 0 && refunds.length === 0) {
    return (
      <EmptyState
        icon={FaExclamationTriangle}
        title="No complaints or refunds"
        description="This customer has no filed complaints or refund records."
      />
    );
  }

  return (
    <VStack spacing={4} align="stretch">
      <Box>
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase" mb={2}>
          Complaints ({complaints.length})
        </Text>
        {complaints.length === 0 ? (
          <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
            <Text fontSize="xs" color="gray.500">No complaints recorded.</Text>
          </Box>
        ) : (
          <VStack spacing={2.5} align="stretch">
            {complaints.map((c) => {
              const cid = c._id || c.id;
              const age = getComplaintAgeMeta(c.createdAt);
              const statusStr = String(c.status || "open");
              const statusScheme = statusStr.includes("resolved")
                ? "green"
                : statusStr === "open"
                ? "red"
                : "blue";

              return (
                <Box
                  key={cid}
                  p={3.5}
                  bg="white"
                  borderRadius="xl"
                  border="1px solid"
                  borderColor="gray.200"
                  shadow="xs"
                >
                  <Flex justify="space-between" align="flex-start" gap={2} flexWrap="wrap">
                    <Box minW={0} flex="1">
                      <HStack spacing={2} flexWrap="wrap">
                        <RecordLink
                          type="complaint"
                          id={cid}
                          label={`#${String(cid).slice(-8).toUpperCase()}`}
                          fontFamily="mono"
                          fontSize="xs"
                        />
                        <Badge colorScheme="blue" variant="subtle" fontSize="2xs">
                          {(c.category || "general").replace(/_/g, " ")}
                        </Badge>
                        <Badge colorScheme={age.colorScheme} variant="subtle" fontSize="2xs">
                          Age: {age.label}
                        </Badge>
                      </HStack>
                      <Text fontSize="xs" color="gray.700" mt={1.5} noOfLines={2}>
                        {c.complaint || c.description || "Complaint logged"}
                      </Text>
                    </Box>
                    <StatusBadge
                      colorScheme={statusScheme}
                      label={statusStr.replace(/_/g, " ")}
                      variant="subtle"
                      showDot
                    />
                  </Flex>
                </Box>
              );
            })}
          </VStack>
        )}
      </Box>

      <Box>
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase" mb={2}>
          Refunds ({refunds.length})
        </Text>
        {refunds.length === 0 ? (
          <Box p={4} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
            <Text fontSize="xs" color="gray.500">No refunds recorded.</Text>
          </Box>
        ) : (
          <VStack spacing={2.5} align="stretch">
            {refunds.map((r) => {
              const rid = r._id || r.id;
              const age = getComplaintAgeMeta(r.createdAt);
              const statusStr = String(r.status || "draft");
              const statusScheme =
                statusStr === "processed"
                  ? "green"
                  : ["failed", "rejected", "abandoned"].includes(statusStr)
                  ? "red"
                  : statusStr === "manual_review"
                  ? "orange"
                  : "blue";
              const amountPaise = r.netRefundPaise ?? r.grossPaise ?? (Number(r.amount) || 0) * 100;
              const bookingId = r.bookingId?._id || r.bookingId || r.paymentId?.bookingId || "";

              return (
                <Box
                  key={rid}
                  p={3.5}
                  bg="white"
                  borderRadius="xl"
                  border="1px solid"
                  borderColor="gray.200"
                  shadow="xs"
                >
                  <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                    <Box minW={0}>
                      <HStack spacing={2} flexWrap="wrap">
                        <Text fontSize="sm" fontWeight="extrabold" color="green.700">
                          {formatINR(amountPaise)}
                        </Text>
                        {bookingId && (
                          <RecordLink
                            type="booking"
                            id={bookingId}
                            label={`Booking #${String(bookingId).slice(-6).toUpperCase()}`}
                            fontSize="xs"
                            fontFamily="mono"
                          />
                        )}
                        <Badge colorScheme={age.colorScheme} variant="subtle" fontSize="2xs">
                          Age: {age.label}
                        </Badge>
                      </HStack>
                      <Text fontSize="xs" color="gray.600" mt={1}>
                        {r.reason || "Customer refund"} · {r.rail === "manual_bank" ? "Manual bank" : "Gateway reverse"}
                      </Text>
                    </Box>
                    <StatusBadge
                      colorScheme={statusScheme}
                      label={statusStr.replace(/_/g, " ")}
                      variant="subtle"
                      showDot
                    />
                  </Flex>
                </Box>
              );
            })}
          </VStack>
        )}
      </Box>
    </VStack>
  );
}

ComplaintsRefundsTab.propTypes = {
  customerId: PropTypes.string,
};
