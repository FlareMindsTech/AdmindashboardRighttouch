// WCAG AA contrast for coloured badges, solid buttons and name avatars.
// Chakra's defaults put white text on the .500 shade (3.2–4.1:1 for red, orange,
// green, teal, blue). Shifting one shade darker brings white text to >= 4.5:1.
import { mode, transparentize } from "@chakra-ui/theme-tools";
import { theme as chakraTheme } from "@chakra-ui/react";

const defaultSolidButton = chakraTheme.components.Button.variants.solid;

// Schemes Chakra already renders with dark text, or that are neutral.
const KEEP_DEFAULT_BUTTON = new Set(["gray", "yellow", "cyan", "whiteAlpha", "blackAlpha"]);

// Shade with white text >= 4.5:1 (measured against Chakra's palette).
// "brand" is custom: its 600 (#0D9488) is lighter than its 500 (#0F766E), so keep 500.
const solidShade = (c) => (c === "yellow" ? "700" : c === "cyan" ? "800" : c === "brand" ? "500" : "600");
// Shade for coloured text on white or near-white backgrounds.
const textShade = (c) => (["orange", "green", "yellow", "cyan", "brand"].includes(c) ? "700" : "600");

const AVATAR_BG = ["teal.700", "blue.700", "purple.700", "pink.700", "orange.700", "green.700", "cyan.800", "red.700"];
const hash = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

export const contrastStyles = {
  components: {
    Badge: {
      variants: {
        solid: (props) => {
          const { colorScheme: c, theme } = props;
          return {
            bg: mode(`${c}.${solidShade(c)}`, transparentize(`${c}.500`, 0.6)(theme))(props),
            color: mode("white", "whiteAlpha.900")(props),
          };
        },
        outline: (props) => {
          const { colorScheme: c, theme } = props;
          const color = mode(`${c}.${textShade(c)}`, transparentize(`${c}.200`, 0.8)(theme))(props);
          const ring = theme.colors?.[c]?.[textShade(c)] || "currentColor";
          return { color, boxShadow: `inset 0 0 0px 1px ${ring}` };
        },
      },
    },
    Button: {
      variants: {
        solid: (props) => {
          const c = props.colorScheme;
          const base = defaultSolidButton(props);
          if (KEEP_DEFAULT_BUTTON.has(c)) return base;
          const shade = solidShade(c);
          const bg = mode(`${c}.${shade}`, `${c}.200`)(props);
          return {
            ...base,
            bg,
            _hover: { bg: mode(`${c}.700`, `${c}.300`)(props), _disabled: { bg } },
            _active: { bg: mode(`${c}.800`, `${c}.400`)(props) },
          };
        },
        ghost: (props) => {
          const c = props.colorScheme;
          const base = chakraTheme.components.Button.variants.ghost(props);
          if (!["green", "orange", "yellow", "cyan", "teal"].includes(c)) return base;
          return { ...base, color: mode(`${c}.700`, base.color)(props) };
        },
        outline: (props) => {
          const c = props.colorScheme;
          const base = chakraTheme.components.Button.variants.outline(props);
          if (!["green", "orange", "yellow", "cyan", "teal"].includes(c)) return base;
          return { ...base, color: mode(`${c}.700`, base.color)(props) };
        },
      },
    },
    Avatar: {
      baseStyle: (props) => {
        const base = chakraTheme.components.Avatar.baseStyle(props);
        if (!props.name) return base;
        return {
          ...base,
          container: {
            ...base.container,
            bg: AVATAR_BG[hash(props.name) % AVATAR_BG.length],
            color: "white",
          },
        };
      },
    },
  },
};
