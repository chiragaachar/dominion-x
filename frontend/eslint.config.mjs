import next from "eslint-config-next/core-web-vitals";
export default [
  ...next,
  {
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/immutability": "off",
      "react-hooks/purity": "off",
      "@next/next/no-img-element": "off",
    },
  },
];
