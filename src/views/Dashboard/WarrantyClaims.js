import React, { useEffect, useState, useCallback } from "react";
import {
  Box,
  Badge,
  Button,
  Flex,
  Heading,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  Spinner,
  Table,
  Tbody,
  Td,
  Text,
  Textarea,
  Th,
  Thead,
  Tr,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import axiosInstance from "views/utils/axiosInstance";

const STATUS_COLORS = {
  submitted: "blue",
  under_review: "orange",
  approved: "teal",
  visit_scheduled: "purple",
  resolved: "green",
  rejected: "red",
};

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under Review" },
  { value: "approved", label: "Approved" },
  { value: "visit_scheduled", label: "Visit Scheduled" },
  { value: "resolved", label: "Resolved" },
  { value: "rejected", label: "Rejected" },
];

const formatDate = (d) => {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

export default function WarrantyClaims() {
  const toast = useToast();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [editStatus, setEditStatus] = useState("under_review");
  const [adminNotes, setAdminNotes] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadClaims = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/api/warranty-claims/admin", {
        params: statusFilter !== "all" ? { status: statusFilter } : undefined,
      });
      const list = res.data?.result?.claims || res.data?.claims || [];
      setClaims(Array.isArray(list) ? list : []);
    } catch (err) {
      toast({
        title: "Failed to load warranty claims",
        description: err?.response?.data?.message || err.message,
        status: "error",
        duration: 4000,
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const openClaim = (claim) => {
    setSelected(claim);
    setEditStatus(claim.status || "under_review");
    setAdminNotes(claim.adminNotes || "");
    setResolutionNotes(claim.resolutionNotes || "");
    onOpen();
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await axiosInstance.put(`/api/warranty-claims/admin/${selected._id}`, {
        status: editStatus,
        adminNotes,
        resolutionNotes,
      });
      toast({ title: "Warranty claim updated", status: "success", duration: 3000 });
      onClose();
      loadClaims();
    } catch (err) {
      toast({
        title: "Update failed",
        description: err?.response?.data?.message || err.message,
        status: "error",
        duration: 4000,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box pt={{ base: "100px", md: "80px" }} px={4} pb={10}>
      <Flex justify="space-between" align="center" mb={5} wrap="wrap" gap={3}>
        <Box>
          <Heading size="md" color="gray.800">
            Warranty Claims
          </Heading>
          <Text fontSize="sm" color="gray.500">
            Dedicated warranty queue separate from 72-hour complaints and payout freezes.
          </Text>
        </Box>
        <HStack spacing={3}>
          <Select
            w="200px"
            bg="white"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          <Button colorScheme="teal" variant="outline" onClick={loadClaims}>
            Refresh
          </Button>
        </HStack>
      </Flex>

      <Box bg="white" boxShadow="sm" borderRadius="xl" p={5} overflowX="auto">
          {loading ? (
            <Flex justify="center" py={12}>
              <Spinner color="teal.500" size="lg" />
            </Flex>
          ) : claims.length === 0 ? (
            <Text textAlign="center" color="gray.500" py={10}>
              No warranty claims found.
            </Text>
          ) : (
            <Table variant="simple" size="sm">
              <Thead>
                <Tr>
                  <Th>Claim ID</Th>
                  <Th>Customer</Th>
                  <Th>Item</Th>
                  <Th>Warranty</Th>
                  <Th>Expires</Th>
                  <Th>Issue</Th>
                  <Th>Status</Th>
                  <Th>Action</Th>
                </Tr>
              </Thead>
              <Tbody>
                {claims.map((c) => {
                  const custName = [c.customerId?.fname, c.customerId?.lname]
                    .filter(Boolean)
                    .join(" ") || "Customer";
                  return (
                    <Tr key={c._id}>
                      <Td fontWeight="600">{c.claimCode}</Td>
                      <Td>
                        <Text fontWeight="500">{custName}</Text>
                        <Text fontSize="xs" color="gray.500">
                          {c.customerId?.mobileNumber || "—"}
                        </Text>
                      </Td>
                      <Td>
                        <Text fontWeight="500">{c.itemTitle}</Text>
                        <Badge fontSize="10px" colorScheme="gray">
                          {c.sourceType === "product_booking" ? "Product" : "Service"}
                        </Badge>
                      </Td>
                      <Td>{c.warrantyPeriodLabel}</Td>
                      <Td>{formatDate(c.warrantyExpiresAt)}</Td>
                      <Td maxW="220px" isTruncated>
                        {c.issueTitle}
                      </Td>
                      <Td>
                        <Badge colorScheme={STATUS_COLORS[c.status] || "gray"}>
                          {String(c.status || "").replace(/_/g, " ")}
                        </Badge>
                      </Td>
                      <Td>
                        <Button size="xs" colorScheme="teal" onClick={() => openClaim(c)}>
                          Manage
                        </Button>
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
          )}
      </Box>

      <Modal isOpen={isOpen} onClose={onClose} size="lg">
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>
            Warranty Claim {selected?.claimCode || ""}
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {selected && (
              <Box>
                <Text fontWeight="600" mb={1}>
                  {selected.itemTitle} ({selected.warrantyPeriodLabel})
                </Text>
                <Text fontSize="xs" color="gray.500" mb={3}>
                  Warranty valid from {formatDate(selected.warrantyStartAt)} to{" "}
                  {formatDate(selected.warrantyExpiresAt)}
                </Text>
                <Box bg="gray.50" p={3} borderRadius="md" mb={4}>
                  <Text fontWeight="600" fontSize="sm">
                    {selected.issueTitle}
                  </Text>
                  <Text fontSize="sm" color="gray.700" mt={1}>
                    {selected.issueDescription}
                  </Text>
                </Box>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Status
                </Text>
                <Select
                  mb={3}
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                >
                  {STATUS_OPTIONS.filter((o) => o.value !== "all").map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Admin Notes
                </Text>
                <Textarea
                  mb={3}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Internal review notes..."
                />
                <Text fontSize="sm" fontWeight="600" mb={1}>
                  Resolution Notes (visible to customer)
                </Text>
                <Textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Inspection outcome, repair or replacement details..."
                />
              </Box>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onClose}>
              Cancel
            </Button>
            <Button colorScheme="teal" isLoading={saving} onClick={handleSave}>
              Save Update
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
}
