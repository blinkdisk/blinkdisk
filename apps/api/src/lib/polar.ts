import { Polar } from "@polar-sh/sdk";
import { HTTPClient } from "@polar-sh/sdk/lib/http.js";

// Requests without this header use Polar's "Current" version, which changes with every quarterly release.
export const POLAR_API_VERSION = "2026-10";

const httpClient = new HTTPClient().addHook("beforeRequest", (request) => {
  const nextRequest = new Request(request);
  nextRequest.headers.set("Polar-Version", POLAR_API_VERSION);
  return nextRequest;
});

export const getPolar = (environment: string, token: string | undefined) => {
  return new Polar({
    server: environment as "production" | "sandbox",
    accessToken: token || "",
    httpClient,
  });
};
