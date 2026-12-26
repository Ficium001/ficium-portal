import { describe, expect, it } from "vitest"
import { apiUrlFor } from "./config"

const c = { apiUrl: "https://portal-api.ficium.net", banksOwnApi: ["absa"], bankApiUrl: "https://{bank}-api.ficium.net", bankHostSuffix: ".portal.ficium.net" }

describe("which API a page calls", () => {
  it.each([
    ["absa.portal.ficium.net", "https://absa-api.ficium.net"],          // has its own copy
    ["ABSA.portal.ficium.net", "https://absa-api.ficium.net"],
    ["mcb.portal.ficium.net", "https://portal-api.ficium.net"],         // its own address, the shared API
    ["portal.ficium.net", "https://portal-api.ficium.net"],             // the shared address
    ["absa.portal.ficium.net.evil.example", "https://portal-api.ficium.net"],
    ["x.absa.portal.ficium.net", "https://portal-api.ficium.net"],
  ])("%s -> %s", (host, api) => expect(apiUrlFor(host, c)).toBe(api))

  it("nobody has a copy: always the shared API", () => {
    expect(apiUrlFor("absa.portal.ficium.net", { apiUrl: c.apiUrl })).toBe(c.apiUrl)
    expect(apiUrlFor("absa.portal.ficium.net", { ...c, banksOwnApi: [] })).toBe(c.apiUrl)
  })
})
