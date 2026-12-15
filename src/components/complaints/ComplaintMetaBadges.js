import React from "react";
import PropTypes from "prop-types";
import { Badge, Text } from "@chakra-ui/react";
import { getComplaintAgeMeta } from "utils/complaintAge";

const SEVERITY_COLORS = {
  critical: "red",
  high: "orange",
  medium: "yellow",
  low: "gray",
};

export function ComplaintAgeBadge({ createdAt }) {
  const meta = getComplaintAgeMeta(createdAt);
  return (
    <Badge
      colorScheme={meta.colorScheme}
      variant={meta.tier === "normal" ? "subtle" : "solid"}
      fontSize="2xs"
      borderRadius="md"
      px={2}
      py={0.5}
    >
      {meta.label}
    </Badge>
  );
}

ComplaintAgeBadge.propTypes = {
  createdAt: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
};

export function ComplaintSeverityBadge({ severity }) {
  const key = String(severity || "medium").toLowerCase();
  const colorScheme = SEVERITY_COLORS[key] || "gray";
  return (
    <Badge
      colorScheme={colorScheme}
      variant="subtle"
      fontSize="2xs"
      borderRadius="full"
      px={2}
      py={0.5}
      textTransform="capitalize"
    >
      {key}
    </Badge>
  );
}

ComplaintSeverityBadge.propTypes = {
  severity: PropTypes.string,
};

export function formatComplaintAssignee(assignedAdmin) {
  if (!assignedAdmin) return "Unassigned";
  if (typeof assignedAdmin === "string") return assignedAdmin;
  const full = `${assignedAdmin.fname || ""} ${assignedAdmin.lname || ""}`.trim();
  return full || assignedAdmin.email || "Assigned";
}

export function ComplaintAssigneeCell({ assignedAdmin }) {
  const label = formatComplaintAssignee(assignedAdmin);
  const isUnassigned = label === "Unassigned";
  return (
    <Text
      fontSize="xs"
      fontWeight={isUnassigned ? "normal" : "600"}
      color={isUnassigned ? "gray.500" : undefined}
      noOfLines={1}
    >
      {label}
    </Text>
  );
}

ComplaintAssigneeCell.propTypes = {
  assignedAdmin: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
};
