import https from "https";
import { insertServiceConfigSchema, type ServiceConfig } from "@shared/schema";

const MASK = "••••••";

/** A config as it may leave the server: stored secrets are never echoed. */
export function redactConfig<T extends Pick<ServiceConfig, "apiKey" | "password">>(config: T): T {
  return {
    ...config,
    apiKey: config.apiKey ? MASK : null,
    password: config.password ? MASK : null,
  };
}

const updateSchema = insertServiceConfigSchema.partial();

function normaliseUrl(url: string): string {
  return url.trim().replace(/\/$/, "");
}

/**
 * Validates an update to an existing config. Moving a service to a new URL
 * drops the stored API key and password unless the update supplies new ones,
 * so saved credentials are never sent to a server they weren't entered for.
 */
export function prepareConfigUpdate(
  existing: ServiceConfig,
  body: unknown,
):
  | { ok: true; update: Partial<Omit<ServiceConfig, "id">> }
  | { ok: false; error: unknown } {
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.flatten() };
  const update: Partial<Omit<ServiceConfig, "id">> = { ...parsed.data };
  // The masked placeholder is never a real secret.
  if (update.apiKey === MASK) delete update.apiKey;
  if (update.password === MASK) delete update.password;
  if (update.url !== undefined) {
    update.url = normaliseUrl(update.url);
    if (update.url !== normaliseUrl(existing.url)) {
      if (update.apiKey === undefined) update.apiKey = null;
      if (update.password === undefined) update.password = null;
    }
  }
  return { ok: true, update };
}

// UniFi consoles usually present a self-signed certificate. Accept that for
// UniFi requests only, instead of switching TLS checks off for the process.
const unifiAgent = new https.Agent({ rejectUnauthorized: false });

/** GETs JSON from a UniFi console, tolerating a self-signed certificate. */
export function fetchUnifiJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const target = new URL(url);
  if (target.protocol !== "https:") {
    return fetch(url, { headers, signal: AbortSignal.timeout(10_000) }).then((r) => r.json());
  }
  return new Promise((resolve, reject) => {
    const req = https.get(target, { headers, agent: unifiAgent, timeout: 10_000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch (e) {
          reject(new Error(`UniFi responded ${res.statusCode} with invalid JSON`));
        }
      });
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("UniFi request timed out")));
    req.on("error", reject);
  });
}
