import React from "react";
import PropTypes from "prop-types";
import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Icon,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Select,
} from "@chakra-ui/react";
import { FaSearch, FaTimes } from "react-icons/fa";

export default function ComplaintFiltersBar({
  isDark,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  categoryOptions,
  districtFilter,
  onDistrictChange,
  districts,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  overdueOnly,
  onToggleOverdue,
  assignedFilter,
  onToggleAssignedFilter,
  canUseMine,
  activeTab,
  refundsCount,
  complaintsTotal,
}) {
  return (
    <Box
      p={3.5}
      mb={4}
      borderRadius="12px"
      bg={isDark ? "gray.800" : "gray.50"}
      border="1px solid"
      borderColor={isDark ? "gray.700" : "gray.200"}
    >
      <Flex direction="column" gap={2.5}>
        <Flex
          direction={{ base: "column", md: "row" }}
          gap={2.5}
          align={{ base: "stretch", md: "center" }}
          justify="space-between"
        >
          <HStack spacing={2.5} flex="1" flexWrap="wrap">
            <InputGroup size="sm" minW={{ base: "100%", md: "260px" }} flex="1">
              <InputLeftElement pointerEvents="none">
                <Icon as={FaSearch} color="gray.500" />
              </InputLeftElement>
              <Input
                placeholder="Search text, #ID, booking, customer or technician..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                borderRadius="8px"
                bg={isDark ? "gray.900" : "white"}
              />
              {searchTerm && (
                <InputRightElement>
                  <IconButton
                    size="xs"
                    icon={<FaTimes size={10} />}
                    variant="ghost"
                    onClick={() => onSearchChange("")}
                    aria-label="Clear search"
                  />
                </InputRightElement>
              )}
            </InputGroup>

            <Select
              aria-label="Status"
              size="sm"
              w={{ base: "100%", sm: "auto" }}
              minW="160px"
              value={statusFilter}
              onChange={(e) => onStatusChange(e.target.value)}
              borderRadius="8px"
              bg={isDark ? "gray.900" : "white"}
            >
              <option value="all">All Statuses</option>
              <option value="active">Open &amp; Under Review (Active)</option>
              <option value="open">Open (Action Needed)</option>
              <option value="under_review">Under Review</option>
              <option value="resolved_refunded">Resolved (Refunded)</option>
              <option value="resolved_no_refund">Resolved (No Refund)</option>
              <option value="withdrawn">Withdrawn</option>
            </Select>

            <Select
              aria-label="Category"
              size="sm"
              w={{ base: "100%", sm: "auto" }}
              minW="165px"
              value={categoryFilter}
              onChange={(e) => onCategoryChange(e.target.value)}
              borderRadius="8px"
              bg={isDark ? "gray.900" : "white"}
            >
              <option value="">All Categories</option>
              {categoryOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="City"
              size="sm"
              w={{ base: "100%", sm: "auto" }}
              minW="150px"
              value={districtFilter}
              onChange={(e) => onDistrictChange(e.target.value)}
              borderRadius="8px"
              bg={isDark ? "gray.900" : "white"}
            >
              <option value="">All Cities</option>
              {districts.map((d) => {
                const id = String(d._id || d.id || "");
                const label = d.name || d.districtName || d.city || id;
                return (
                  <option key={id} value={id}>
                    {label}
                  </option>
                );
              })}
            </Select>
          </HStack>

          <HStack spacing={2}>
            <Badge colorScheme="teal" variant="subtle" borderRadius="full" px={2.5} py={1} fontSize="xs">
              {activeTab === 5
                ? `${refundsCount} Total Refunds`
                : `${complaintsTotal} Total Complaints`}
            </Badge>
          </HStack>
        </Flex>

        <HStack spacing={2.5} flexWrap="wrap">
          <Input
            aria-label="From date"
            type="date"
            size="sm"
            w={{ base: "100%", sm: "155px" }}
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            borderRadius="8px"
            bg={isDark ? "gray.900" : "white"}
          />
          <Input
            aria-label="To date"
            type="date"
            size="sm"
            w={{ base: "100%", sm: "155px" }}
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            borderRadius="8px"
            bg={isDark ? "gray.900" : "white"}
          />

          <Button
            size="sm"
            borderRadius="8px"
            variant={overdueOnly ? "solid" : "outline"}
            colorScheme={overdueOnly ? "red" : "gray"}
            aria-pressed={overdueOnly}
            onClick={onToggleOverdue}
          >
            Overdue only
          </Button>

          {canUseMine && (
            <Button
              size="sm"
              borderRadius="8px"
              variant={assignedFilter === "mine" ? "solid" : "outline"}
              colorScheme={assignedFilter === "mine" ? "teal" : "gray"}
              aria-pressed={assignedFilter === "mine"}
              onClick={() => onToggleAssignedFilter("mine")}
            >
              My complaints
            </Button>
          )}

          <Button
            size="sm"
            borderRadius="8px"
            variant={assignedFilter === "unassigned" ? "solid" : "outline"}
            colorScheme={assignedFilter === "unassigned" ? "orange" : "gray"}
            aria-pressed={assignedFilter === "unassigned"}
            onClick={() => onToggleAssignedFilter("unassigned")}
          >
            Unassigned
          </Button>
        </HStack>
      </Flex>
    </Box>
  );
}

ComplaintFiltersBar.propTypes = {
  isDark: PropTypes.bool,
  searchTerm: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  statusFilter: PropTypes.string.isRequired,
  onStatusChange: PropTypes.func.isRequired,
  categoryFilter: PropTypes.string.isRequired,
  onCategoryChange: PropTypes.func.isRequired,
  categoryOptions: PropTypes.array.isRequired,
  districtFilter: PropTypes.string.isRequired,
  onDistrictChange: PropTypes.func.isRequired,
  districts: PropTypes.array.isRequired,
  fromDate: PropTypes.string.isRequired,
  onFromDateChange: PropTypes.func.isRequired,
  toDate: PropTypes.string.isRequired,
  onToDateChange: PropTypes.func.isRequired,
  overdueOnly: PropTypes.bool.isRequired,
  onToggleOverdue: PropTypes.func.isRequired,
  assignedFilter: PropTypes.string.isRequired,
  onToggleAssignedFilter: PropTypes.func.isRequired,
  canUseMine: PropTypes.bool,
  activeTab: PropTypes.number.isRequired,
  refundsCount: PropTypes.number.isRequired,
  complaintsTotal: PropTypes.number.isRequired,
};
