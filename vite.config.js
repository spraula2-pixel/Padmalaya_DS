export default {
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/.local/**",
        "**/.git/**",
        "**/server/**",
        "**/prisma/**",
      ],
    },
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
};
