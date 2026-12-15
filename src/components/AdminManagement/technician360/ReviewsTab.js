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
  Progress,
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaStar } from "react-icons/fa";
import { EmptyState, LoadingState, RecordLink } from "components/common";
import { getAllRatingsAdmin } from "api/bookingsReports";

export default function ReviewsTab({ technicianId }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ratings, setRatings] = useState([]);

  const loadData = useCallback(async () => {
    if (!technicianId) return;
    setLoading(true);
    setError("");
    const res = await getAllRatingsAdmin({ technicianId, page: 1, limit: 100 });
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
          <Text fontSize="sm" fontWeight="bold">Failed to load reviews</Text>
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
        title="No reviews yet"
        description="This technician has not received any customer ratings yet."
      />
    );
  }

  const total = ratings.length;
  const avg = ratings.reduce((sum, r) => sum + (Number(r.rates) || 0), 0) / total;
  const starCounts = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: ratings.filter((r) => Math.round(Number(r.rates) || 0) === stars).length,
  }));

  return (
    <VStack spacing={4} align="stretch">
      <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
        <Box p={4} bg="teal.50" borderRadius="xl" border="1px solid" borderColor="teal.200">
          <Text fontSize="2xs" fontWeight="bold" color="teal.700" textTransform="uppercase">
            Average Rating
          </Text>
          <HStack spacing={2} mt={1} align="baseline">
            <Text fontSize="2xl" fontWeight="black" color="teal.800">
              {avg.toFixed(2)}
            </Text>
            <Text fontSize="xs" color="teal.700">
              / 5 ({total} {total === 1 ? "review" : "reviews"})
            </Text>
          </HStack>
        </Box>

        <Box p={3.5} bg="white" borderRadius="xl" border="1px solid" borderColor="gray.200">
          <VStack spacing={1} align="stretch">
            {starCounts.map(({ stars, count }) => (
              <HStack key={stars} spacing={2} fontSize="2xs">
                <Text w="26px" fontWeight="bold" color="gray.700">{stars}★</Text>
                <Progress
                  value={total ? (count / total) * 100 : 0}
                  size="xs"
                  colorScheme={stars >= 4 ? "green" : stars === 3 ? "yellow" : "red"}
                  flex="1"
                  borderRadius="full"
                />
                <Text w="24px" textAlign="right" color="gray.600">{count}</Text>
              </HStack>
            ))}
          </VStack>
        </Box>
      </SimpleGrid>

      <VStack spacing={2.5} align="stretch">
        {ratings.map((r) => {
          const rid = r._id || r.id;
          const bId = r.bookingId?._id || r.bookingId;
          const cust = r.userId;
          const custId = cust?._id || (typeof cust === "string" ? cust : "");
          const custName = cust
            ? `${cust.fname || ""} ${cust.lname || ""}`.trim() || cust.mobileNumber || "Customer"
            : "Customer";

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
              <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                <HStack spacing={2}>
                  <Badge colorScheme={Number(r.rates) >= 4 ? "green" : Number(r.rates) >= 3 ? "yellow" : "red"}>
                    ★ {r.rates}/5
                  </Badge>
                  <RecordLink type="customer" id={custId} label={custName} fontSize="xs" />
                </HStack>
                <Text fontSize="2xs" color="gray.500">
                  {r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN") : "—"}
                </Text>
              </Flex>
              {r.comment && (
                <Text fontSize="xs" color="gray.700" mt={1.5}>
                  {r.comment}
                </Text>
              )}
              {bId && (
                <Box mt={1.5}>
                  <RecordLink
                    type="booking"
                    id={bId}
                    label={`Booking #${String(bId).slice(-6).toUpperCase()}`}
                    fontFamily="mono"
                    fontSize="2xs"
                  />
                </Box>
              )}
            </Box>
          );
        })}
      </VStack>
    </VStack>
  );
}

ReviewsTab.propTypes = {
  technicianId: PropTypes.string,
};
