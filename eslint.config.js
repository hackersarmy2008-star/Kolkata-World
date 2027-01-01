export default [
  { ignores: ["dist/**"] },
  {
    rules: {
      "no-unused-vars": "error",
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-constant-condition": "error",
      "no-fallthrough": "error",
      "no-undef": "error",
    },
    languageOptions: {
      globals: Object.fromEntries(
        "navigator document localStorage Option setTimeout game window setInterval clearInterval performance process console URL URLSearchParams WebSocket location matchMedia devicePixelRatio innerWidth innerHeight requestAnimationFrame AudioContext prompt"
          .split(" ")
          .map((k) => [k, "readonly"]),
      ),
    },
  },
];
