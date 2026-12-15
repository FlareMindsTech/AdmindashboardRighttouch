import React, { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useNavigate } from "react-router-dom";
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
import { FaBriefcase, FaCalendarAlt } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink, StatusBadge } from "components/common";
import { getAllBookings } from "api/bookingsReports";
import { bookingUrl } from "utils/recordLinks";

export default function JobsTab({ technicianId }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [bookings, setBookings] = useState([]);

  const loadData = useCallback(async () => {
    if (!technicianId) return;
    setLoading(true);
    setError("");
    const { data, error: apiErr } = await getAllBookings({
      technicianId,
      includeArchived: true,
      page: 1,
      limit: 50,
    });
    if (apiErr) {
      setError(apiErr);
      setBookings([]);
    } else {
      const list =
        data?.result?.bookings ||
        data?.bookings ||
        data?.result ||
        data?.data ||
        [];
      setBookings(Array.isArray(list) ? list : []);
    }
    setLoading(false);
  }, [technicianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return <LoadingState type="list" rows={4} columns={3} />;
  }

  if (error) {
    return (
      <Alert status="error" borderRadius="xl" flexDirection="column" alignItems="flex-start" gap={2}>
        <HStack>
          <AlertIcon />
          <Text fontSize="sm" fontWeight="bold">Failed to load jobs</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={FaBriefcase}
        title="No jobs assigned"
        description="This technician has no service bookings yet."
      />
    );
  }

  return (
    <VStack spacing={2.5} align="stretch">
      {bookings.map((b) => {
        const bId = b._id || b.id;
        const serviceName =
          b.serviceName ||
          b.serviceId?.serviceName ||
          b.serviceId?.name ||
          "Service";
        const custObj = b.customerId;
        const custId = custObj?._id || (typeof custObj === "string" ? custObj : "");
        const custName = custObj
          ? `${custObj.fname || ""} ${custObj.lname || ""}`.trim() || custObj.mobileNumber || "Customer"
          : b.customerName || "Customer";
        const status = String(b.status || "pending");
        const amount =
          b.financialSnapshot?.totalAmountPaise != null
            ? b.financialSnapshot.totalAmountPaise / 100
            : b.paidAmount || b.totalAmount || 0;

        return (
          <Box
            key={bId}
            p={3.5}
            bg="white"
            borderRadius="xl"
            border="1px solid"
            borderColor="gray.200"
            shadow="xs"
            cursor="pointer"
            _hover={{ borderColor: "teal.400", shadow: "sm" }}
            onClick={() => navigate(bookingUrl(bId))}
          >
            <Flex justify="space-between" align="flex-start" gap={2} flexWrap="wrap">
              <Box minW={0} flex="1">
                <HStack spacing={2} flexWrap="wrap">
                  <RecordLink
                    type="booking"
                    id={bId}
                    label={serviceName}
                    fontSize="sm"
                    fontWeight="bold"
                  />
                  <Badge fontFamily="mono" fontSize="2xs" colorScheme="gray">
                    #{String(bId).slice(-6).toUpperCase()}
                  </Badge>
                </HStack>
                <HStack spacing={2} mt={1} fontSize="xs" color="gray.600" flexWrap="wrap">
                  <Text>Customer:</Text>
                  <RecordLink
                    type="customer"
                    id={custId}
                    label={custName}
                    fontSize="xs"
                  />
                </HStack>
                <HStack spacing={1.5} mt={1} fontSize="2xs" color="gray.500">
                  <FaCalendarAlt size="10px" />
                  <Text>
                    {b.scheduledAt || b.createdAt
                      ? new Date(b.scheduledAt || b.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "—"}
                  </Text>
                </HStack>
              </Box>
              <VStack align="flex-end" spacing={1}>
                <StatusBadge
                  colorScheme={
                    status === "completed"
                      ? "green"
                      : status === "cancelled" || status === "canceled"
                      ? "red"
                      : "blue"
                  }
                  label={status.replace(/_/g, " ")}
                  variant="subtle"
                />
                <Text fontSize="xs" fontWeight="bold" color="teal.700">
                  ₹{Number(amount || 0).toLocaleString("en-IN")}
                </Text>
              </VStack>
            </Flex>
          </Box>
        );
      })}
    </VStack>
  );
}

JobsTab.propTypes = {
  technicianId: PropTypes.string,
};
