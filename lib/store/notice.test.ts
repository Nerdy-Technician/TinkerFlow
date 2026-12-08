import { describe, expect, it } from "vitest";
import { installNotice } from "./notice";

describe("installNotice", () => {
  it("warns when the server didn't answer", () => {
    expect(installNotice({ warnings: [], credentialSaved: false, host: { reachable: false, detail: "Connection refused. Check the port." } })).toBe(
      "Installed. Your server didn't answer (Connection refused. Check the port.); actions will fail until it does. Add the credential below to start calling it.",
    );
  });

  it("stays short when everything worked", () => {
    expect(installNotice({ warnings: [], credentialSaved: true, host: { reachable: true, detail: "HTTP 200" } })).toBe("Installed. The credential is saved.");
  });
});
