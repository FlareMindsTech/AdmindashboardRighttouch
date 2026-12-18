import React from "react";
import PropTypes from "prop-types";
import { Badge, Box, Flex, HStack, Icon, Text } from "@chakra-ui/react";
import { Link } from "react-router-dom";

function ItemFace({ item, isActive, isCollapsed, badgeCount, queueCount }) {
  const hasAnyBadge = badgeCount > 0 || queueCount > 0;
  return (
    <>
      <Flex
        className="rt-side-item__icon"
        boxSize="28px"
        borderRadius="8px"
        bg={isActive ? "whiteAlpha.250" : "teal.50"}
        color={isActive ? "white" : "#008080"}
        align="center"
        justify="center"
        flexShrink={0}
        position="relative"
      >
        <Icon as={item.icon} boxSize={4} />

        {isCollapsed && hasAnyBadge && (
          <Box
            position="absolute"
            top="-2px"
            right="-2px"
            boxSize="8px"
            borderRadius="full"
            bg="#EF4444"
            border="1.5px solid"
            borderColor={isActive ? "#007A78" : "white"}
          />
        )}
      </Flex>

      <Box
        flex={isCollapsed ? "0 0 auto" : "1"}
        ml={isCollapsed ? 0 : 2.5}
        mr={isCollapsed ? 0 : 1.5}
        w={isCollapsed ? "0px" : undefined}
        minW="0"
        maxW={isCollapsed ? "0px" : "100%"}
        opacity={isCollapsed ? 0 : 1}
        transform={isCollapsed ? "translateX(-10px)" : "translateX(0)"}
        overflow="hidden"
        whiteSpace="nowrap"
        pointerEvents={isCollapsed ? "none" : "auto"}
        transition="opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1), transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), max-width 0.28s cubic-bezier(0.16, 1, 0.3, 1), margin 0.28s cubic-bezier(0.16, 1, 0.3, 1)"
        willChange="opacity, transform"
      >
        <Text noOfLines={1} fontSize="13px" fontWeight={isActive ? "700" : "600"}>
          {item.name}
        </Text>
      </Box>

      <Box
        maxW={isCollapsed ? "0px" : "92px"}
        opacity={isCollapsed ? 0 : 1}
        transform={isCollapsed ? "translateX(-6px)" : "translateX(0)"}
        overflow="hidden"
        transition="opacity 0.2s ease, transform 0.24s ease, max-width 0.24s ease"
        pointerEvents={isCollapsed ? "none" : "auto"}
        willChange="opacity, transform"
        flexShrink={0}
      >
        {hasAnyBadge && (
          <HStack spacing={1}>
            {badgeCount > 0 && (
              <Badge
                bg={isActive ? "whiteAlpha.300" : "teal.500"}
                color="white"
                borderRadius="full"
                px={1.5}
                fontSize="2xs"
                fontWeight="700"
                title="Unread notifications"
              >
                {badgeCount}
              </Badge>
            )}
            {queueCount > 0 && (
              <Badge
                bg={isActive ? "whiteAlpha.400" : "orange.100"}
                color={isActive ? "white" : "orange.800"}
                borderRadius="full"
                px={1.5}
                fontSize="2xs"
                fontWeight="700"
                title="Open queue count"
              >
                {queueCount}
              </Badge>
            )}
          </HStack>
        )}
      </Box>
    </>
  );
}

const SidebarItem = React.forwardRef(function SidebarItem(
  {
    item,
    isActive = false,
    isCollapsed = false,
    badgeCount = 0,
    queueCount = 0,
    onClick,
    ...rest
  },
  forwardedRef
) {
  const justify = isCollapsed ? "center" : "flex-start";

  return (
    <Flex
      ref={forwardedRef}
      as={Link}
      to={item.path}
      className="rt-side-item"
      w="100%"
      maxW="100%"
      overflow="hidden"
      align="center"
      justify={justify}
      px={isCollapsed ? 2 : 3}
      py={2}
      borderRadius="10px"
      bg={isActive ? "linear-gradient(135deg, #028A86 0%, #007A78 100%)" : "transparent"}
      color={isActive ? "white" : "gray.700"}
      data-active={isActive ? "" : undefined}
      aria-current={isActive ? "page" : undefined}
      onClick={onClick}
      {...rest}
    >
      <ItemFace
        item={item}
        isActive={isActive}
        isCollapsed={isCollapsed}
        badgeCount={badgeCount}
        queueCount={queueCount}
      />
    </Flex>
  );
});

SidebarItem.displayName = "SidebarItem";

export default SidebarItem;

SidebarItem.propTypes = {
  item: PropTypes.shape({
    name: PropTypes.string.isRequired,
    path: PropTypes.string.isRequired,
    icon: PropTypes.elementType.isRequired,
    badgeKey: PropTypes.string,
    queueKey: PropTypes.string,
  }).isRequired,
  isActive: PropTypes.bool,
  isCollapsed: PropTypes.bool,
  badgeCount: PropTypes.number,
  queueCount: PropTypes.number,
  onClick: PropTypes.func,
};
