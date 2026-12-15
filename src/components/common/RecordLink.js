import React from "react";
import PropTypes from "prop-types";
import { Link as RouterLink } from "react-router-dom";
import { Link, Text } from "@chakra-ui/react";
import { canAccessPath } from "config/accessPolicy";
import { useAppSelector } from "store/hooks";
import { selectRole, selectUser } from "store/slices/authSlice";
import {
  customerUrl,
  technicianUrl,
  complaintUrl,
  bookingUrl,
} from "utils/recordLinks";

const URL_BUILDERS = {
  customer: customerUrl,
  technician: technicianUrl,
  complaint: complaintUrl,
  booking: bookingUrl,
};

export default function RecordLink({
  type,
  id,
  label,
  children,
  fallback = "—",
  stopPropagation = true,
  onClick,
  ...rest
}) {
  const authUser = useAppSelector(selectUser);
  const authRole = useAppSelector(selectRole);
  const authSubject = authUser || authRole;

  const displayLabel =
    label !== undefined && label !== null && String(label).trim() !== ""
      ? label
      : children !== undefined && children !== null
      ? children
      : fallback;

  const buildUrl = URL_BUILDERS[type];
  const normalizedId = id ? String(id).trim() : "";
  const targetUrl = buildUrl && normalizedId ? buildUrl(normalizedId) : "";
  const canNavigate = Boolean(targetUrl) && canAccessPath(authSubject, targetUrl);

  if (!canNavigate) {
    return (
      <Text as="span" {...rest}>
        {displayLabel}
      </Text>
    );
  }

  return (
    <Link
      as={RouterLink}
      to={targetUrl}
      color="teal.600"
      fontWeight="600"
      _hover={{ textDecoration: "underline", color: "teal.700" }}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        if (onClick) onClick(e);
      }}
      {...rest}
    >
      {displayLabel}
    </Link>
  );
}

RecordLink.propTypes = {
  type: PropTypes.oneOf(["customer", "technician", "complaint", "booking"])
    .isRequired,
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  label: PropTypes.node,
  children: PropTypes.node,
  fallback: PropTypes.node,
  stopPropagation: PropTypes.bool,
  onClick: PropTypes.func,
};
