export interface RegistryAdapter {
  prepare(id: string): Record<string, string>;
  submit(
    payload: Record<string, string>,
    scenario?: string,
  ): Promise<Record<string, string>>;
}
export class MockRegistryAdapter implements RegistryAdapter {
  prepare(id: string) {
    return { passportId: id, mode: "rehearsal", schemaVersion: "1" };
  }
  async submit(
    p: Record<string, string>,
    scenario = "success",
  ): Promise<Record<string, string>> {
    const errors: Record<string, string> = {
      missing: "MISSING_DATA",
      invalid: "INVALID_ID",
      duplicate: "DUPLICATE",
      auth: "AUTH_FAILURE",
      unavailable: "UNAVAILABLE",
      rate: "RATE_LIMIT",
    };
    if (scenario === "delayed") await new Promise((r) => setTimeout(r, 500));
    return errors[scenario]
      ? { status: "simulated-error", code: errors[scenario] }
      : { status: "simulated-success", receipt: "MOCK-" + p.passportId };
  }
}
