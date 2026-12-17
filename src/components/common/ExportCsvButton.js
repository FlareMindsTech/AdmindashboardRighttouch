import React from "react";
import PropTypes from "prop-types";
import { Button } from "@chakra-ui/react";
import { MdFileDownload } from "react-icons/md";

/** "Export Excel" button used on the admin lists. */
export default function ExportCsvButton({ onClick, isLoading = false, isDisabled = false, label = "Export Excel", ...rest }) {
  return (
    <Button
      size="sm"
      h="32px"
      variant="outline"
      borderRadius="8px"
      leftIcon={<MdFileDownload size={16} />}
      onClick={onClick}
      isLoading={isLoading}
      loadingText="Exporting"
      isDisabled={isDisabled}
      {...rest}
    >
      {label}
    </Button>
  );
}

ExportCsvButton.propTypes = {
  onClick: PropTypes.func.isRequired,
  isLoading: PropTypes.bool,
  isDisabled: PropTypes.bool,
  label: PropTypes.string,
};
