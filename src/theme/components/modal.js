export const modalStyles = {
  components: {
    Modal: {
      baseStyle: {
        overlay: {
          bg: "blackAlpha.600",
          backdropFilter: "none",
        },
        dialog: {
          borderRadius: "10px",
          boxShadow: "2xl",
          bg: "white",
          willChange: "transform, opacity",
        },
        header: {
          fontWeight: "800",
          fontSize: "md",
          px: 6,
          py: 4,
          borderBottom: "1px solid",
          borderColor: "gray.100",
          bg: "white",
        },
        body: {
          px: 6,
          py: 5,
        },
        footer: {
          px: 6,
          py: 3.5,
          borderTop: "1px solid",
          borderColor: "gray.100",
          bg: "gray.50",
        },
        closeButton: {
          top: 3,
          right: 3,
          borderRadius: "full",
          _hover: { bg: "blackAlpha.50" },
        },
      },
    },
    Drawer: {
      baseStyle: {
        overlay: {
          bg: "blackAlpha.500",
          backdropFilter: "none",
          willChange: "opacity",
        },
        dialogContainer: {
          overscrollBehavior: "contain",
        },
        dialog: {
          willChange: "transform",
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          contain: "layout style",
          boxShadow: "-8px 0 32px rgba(15, 23, 42, 0.14)",
          transitionProperty: "transform",
          transitionDuration: "0.22s",
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          overscrollBehavior: "contain",
          "@media (prefers-reduced-motion: reduce)": {
            transitionDuration: "0.01ms",
          },
        },
        body: {
          overscrollBehavior: "contain",
          sx: {
            WebkitOverflowScrolling: "touch",
          },
        },
      },
    },
  },
};
