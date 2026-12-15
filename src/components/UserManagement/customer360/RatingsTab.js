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
import { FaStar } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink } from "components/common";
import { getAllRatingsAdmin } from "api/bookingsReports";

export default function RatingsTab({ customerId }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ratings, setRatings] = useState([]);

  const loadData = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError("");
    const res = await getAllRatingsAdmin({ userId: customerId, page: 1, limit: 50 });
    if (res?.error) {
      if (res.status === 404 || /no ratings/i.test(res.error)) {
        setRatings([]);
      } else {
        setError(res.error);
      }
    } else {
      const data = res?.data?.result || res?.data || {};
      const list = Array.isArray(data?.ratings)
        ? data.ratings
        : Array.isArray(data)
        ? data
        : [];
      setRatings(list);
    }
    setLoading(false);
  }, [customerId]);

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
          <Text fontSize="sm" fontWeight="bold">Failed to load ratings</Text>
        </HStack>
        <Text fontSize="xs">{error}</Text>
        <Button size="xs" colorScheme="red" variant="outline" onClick={loadData}>
          Retry
        </Button>
      </Alert>
    );
  }

  if (ratings.length === 0) {
    return (
      <EmptyState
        icon={FaStar}
        title="No ratings submitted"
        description="This customer has not submitted any service or product ratings yet."
      />
    );
  }

  const avg =
    ratings.reduce((sum, r) => sum + (Number(r.rates) || 0), 0) / ratings.length;

  return (
    <VStack spacing={3} align="stretch">
      <Flex
        p={3.5}
        bg="white"
        borderRadius="xl"
        border="1px solid"
        borderColor="gray.200"
        justify="space-between"
        align="center"
      >
        <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase">
          Average Rating Given
        </Text>
        <HStack spacing={2}>
          <Badge colorScheme="yellow" fontSize="sm" px={2.5} py={0.5} borderRadius="full">
            ★ {avg.toFixed(1)}
          </Badge>
          <Text fontSize="xs" color="gray.500">
            ({ratings.length} {ratings.length === 1 ? "review" : "reviews"})
          </Text>
        </HStack>
      </Flex>

      {ratings.map((r) => {
        const rid = r._id || r.id;
        const bId = r.bookingId?._id || r.bookingId;
        const techObj = r.technicianId;
        const techId = techObj?._id || (typeof techObj === "string" ? techObj : "");
        const techName = techObj?.userId
          ? `${techObj.userId.fname || ""} ${techObj.userId.lname || ""}`.trim()
          : "";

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
            <Flex justify="space-between" align="center" mb={1.5} flexWrap="wrap" gap={2}>
              <HStack spacing={2}>
                <Badge colorScheme={Number(r.rates) >= 4 ? "green" : Number(r.rates) >= 3 ? "yellow" : "red"}>
                  ★ {r.rates}/5
                </Badge>
                {r.content && (
                  <Badge variant="subtle" colorScheme="gray" fontSize="2xs">
                    {r.content}
                  </Badge>
                )}
                <Badge variant="subtle" colorScheme="blue" fontSize="2xs">
                  {r.bookingType || "service"}
                </Badge>
              </HStack>
              <Text fontSize="2xs" color="gray.500">
                {r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN") : "—"}
              </Text>
            </Flex>

            {r.comment && (
              <Text fontSize="xs" color="gray.700" mt={1}>
                {r.comment}
              </Text>
            )}

            <HStack spacing={3} mt={2} fontSize="2xs" color="gray.500" flexWrap="wrap">
              {bId && (
                <RecordLink
                  type="booking"
                  id={bId}
                  label={`Booking #${String(bId).slice(-6).toUpperCase()}`}
                  fontFamily="mono"
                  fontSize="2xs"
                />
              )}
              {techId && (
                <RecordLink
                  type="technician"
                  id={techId}
                  label={techName || "Technician"}
                  fontSize="2xs"
                />
              )}
            </HStack>
          </Box>
        );
      })}
    </VStack>
  );
}

RatingsTab.propTypes = {
  customerId: PropTypes.string,
};
