export interface SmtpPublicConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  sendMode: "separate" | "combined";
}

export interface PublicConfig {
  smtp: SmtpPublicConfig;
  server: { host: string; port: number };
  configured: boolean;
}

export interface HistoryItem {
  id: number;
  createdAt: string;
  fromAddr: string;
  toAddrs: string;
  subject: string;
  bodySize: number;
  attachmentCount: number;
  attachmentNames: string;
  success: number;
  errorMessage: string | null;
}

export interface HistoryResult {
  total: number;
  page: number;
  pageSize: number;
  items: HistoryItem[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = (data && typeof data === "object" && "error" in data)
      ? (data as { error: string }).error
      : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  getConfig: () => request<PublicConfig>("/api/config"),
  putConfig: (smtp: Partial<SmtpPublicConfig>) =>
    request<PublicConfig>("/api/config", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ smtp }),
    }),
  test: () => request<{ success: boolean; message: string }>("/api/test", { method: "POST" }),
  send: (form: FormData) =>
    request<{ success: boolean; id?: number; message?: string; error?: string }>(
      "/api/send",
      { method: "POST", body: form },
    ),
  history: (q: { page?: number; pageSize?: number; success?: "0" | "1" | "all"; q?: string }) => {
    const params = new URLSearchParams();
    params.set("page", String(q.page ?? 1));
    params.set("pageSize", String(q.pageSize ?? 20));
    params.set("success", q.success ?? "all");
    if (q.q) params.set("q", q.q);
    return request<HistoryResult>(`/api/history?${params}`);
  },
  deleteHistory: (id: number) => request<{ success: boolean }>(`/api/history/${id}`, { method: "DELETE" }),
  clearHistory: () => request<{ success: boolean }>("/api/history", { method: "DELETE" }),
};
