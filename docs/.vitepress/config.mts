import { defineConfig } from "vitepress";

export default defineConfig({
  title: "TinkerFlow",
  description: "Self-hosted workflow automation for homelabs and MSPs.",
  base: "/TinkerFlow/",
  cleanUrls: true,
  lastUpdated: true,
  // Links to a local install are examples, not pages to check.
  ignoreDeadLinks: [/^https?:\/\/localhost/],
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/TinkerFlow/brand/icon.svg" }],
    ["meta", { name: "theme-color", content: "#ef4c14" }],
  ],
  themeConfig: {
    logo: { light: "/brand/wordmark.svg", dark: "/brand/wordmark-white.svg", alt: "TinkerFlow" },
    siteTitle: false,
    nav: [
      { text: "Guide", link: "/guide/introduction" },
      { text: "Apps", link: "/guide/apps" },
      { text: "Roadmap", link: "/roadmap" },
      { text: "Brand", link: "/brand" },
    ],
    sidebar: [
      {
        text: "Getting started",
        items: [
          { text: "Introduction", link: "/guide/introduction" },
          { text: "Install", link: "/guide/getting-started" },
          { text: "Configuration", link: "/guide/configuration" },
          { text: "Monitoring", link: "/guide/monitoring" },
        ],
      },
      {
        text: "Using TinkerFlow",
        items: [
          { text: "Workflows", link: "/guide/workflows" },
          { text: "OpenAPI import", link: "/guide/openapi" },
          { text: "Integrated apps", link: "/guide/apps" },
          { text: "Security", link: "/guide/security" },
        ],
      },
      {
        text: "Project",
        items: [
          { text: "Roadmap", link: "/roadmap" },
          { text: "Brand assets", link: "/brand" },
        ],
      },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/Nerdy-Technician/TinkerFlow" }],
    editLink: {
      pattern: "https://github.com/Nerdy-Technician/TinkerFlow/edit/master/docs/:path",
      text: "Edit this page on GitHub",
    },
    search: { provider: "local" },
    footer: {
      message: "Released under the GNU Affero General Public License v3.0.",
      copyright: "TinkerFlow contributors",
    },
  },
});
