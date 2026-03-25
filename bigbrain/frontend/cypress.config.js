import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:3000",
    setupNodeEvents(on, config) {
      // implement node event listeners here
    },
    // Don't fail tests when the server returns a non-2xx status code
    experimentalSourceRewriting: true,
  },

  // Run in headless mode
  video: false,

  screenshotOnRunFailure: false,

  component: {
    devServer: {
      framework: "react",
      bundler: "webpack",
    },
  },
});
