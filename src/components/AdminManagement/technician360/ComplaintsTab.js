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
import { listComplaints } from "api/refundsComplaints";
import { getComplaintAgeMeta } from "utils/complaintAge";

export default function ComplaintsTab({ technicianId }) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;
  const canViewComplaints = canAccessPath(authSubject, "/owner/complaints");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [complaints, setComplaints] = useState([]);

  const loadData = useCallback(async () => {
    if (!technicianId || !canViewComplaints) return;
    setLoading(true);
    setError("");
    const { data, error: apiErr } = await listComplaints({
      technicianId,
      status: "all",
      page: 1,
      limit: 50,
    });
    if (apiErr) {
      setError(apiErr);
      setComplaints([]);
    } else {
      const list = data?.result?.reports || data?.reports || [];
      setComplaints(Array.isArray(list) ? list : []);
    }
    setLoading(false);
  }, [technicianId, canViewComplaints]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canViewComplaints) {
    return (
      <EmptyState
        icon={FaExclamationTriangle}
        title="Permission required"
        description="Your account does not have access to Complaints."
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
          <Text fontSize="sm" fontWeight="bold">Failed to load complaints</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (complaints.length === 0) {
    return (
      <EmptyState
        icon={FaExclamationTriangle}
        title="No complaints"
        description="No complaints are linked to this technician."
      />
    );
  }

  return (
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
        const cust = c.customerId;
        const custId = cust?._id || (typeof cust === "string" ? cust : "");
        const custName = cust
          ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || cust.mobileNumber || "Customer"
          : "Customer";
        const bId = c.bookingId?._id || (typeof c.bookingId === "string" ? c.bookingId : "");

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
                <HStack spacing={3} mt={1.5} fontSize="2xs" color="gray.600" flexWrap="wrap">
                  <RecordLink type="customer" id={custId} label={custName} fontSize="2xs" />
                  {bId && (
                    <RecordLink
                      type="booking"
                      id={bId}
                      label={`Booking #${String(bId).slice(-6).toUpperCase()}`}
                      fontFamily="mono"
                      fontSize="2xs"
                    />
                  )}
                </HStack>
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
  );
}

ComplaintsTab.propTypes = {
  technicianId: PropTypes.string,
};
