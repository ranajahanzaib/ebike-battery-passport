export type PublicPassport = {
  passportId: string;
  serial: string;
  model: {
    name: string;
    manufacturer: string;
    chemistry: string;
    capacityWh: number;
  };
  productionDate: string;
  ruleset: string;
  schemaVersion: string;
  revision: string;
  hash: string;
  publishedAt: string;
};
export class PackPassportClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
  ) {}
  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (this.token) headers.set("Authorization", "Bearer " + this.token);
    if (init.body) headers.set("Content-Type", "application/json");
    const response = await fetch(new URL("/api/v1/" + path, this.baseUrl), {
      ...init,
      headers,
    });
    if (!response.ok)
      throw Error("PackPassport request failed (" + response.status + ")");
    return response.json() as Promise<T>;
  }
  publicPassport(id: string) {
    return this.request<PublicPassport>(
      "public/passports/" + encodeURIComponent(id),
    );
  }
  createModel(model: {
    name: string;
    manufacturer: string;
    chemistry: string;
    capacityWh: number;
  }) {
    return this.request<{ id: string }>("models", {
      method: "POST",
      body: JSON.stringify(model),
    });
  }
}
