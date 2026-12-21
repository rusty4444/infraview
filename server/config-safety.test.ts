import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { fetchUnifiJson, prepareConfigUpdate, redactConfig } from "./config-safety";
import type { ServiceConfig } from "@shared/schema";

const backrest: ServiceConfig = {
  id: 1,
  serviceType: "backrest",
  url: "http://192.168.1.100:9898",
  apiKey: null,
  username: "admin",
  password: "s3cret",
  enabled: true,
};

test("redactConfig hides stored secrets", () => {
  const out = redactConfig({ ...backrest, apiKey: "k" });
  assert.equal(out.password, "••••••");
  assert.equal(out.apiKey, "••••••");
  assert.equal(out.username, "admin");
  assert.equal(redactConfig(backrest).apiKey, null);
});

test("moving a service to a new URL drops its stored secrets", () => {
  const r = prepareConfigUpdate(backrest, { url: "http://attacker.example:9898/" });
  assert.ok(r.ok);
  assert.deepEqual(r.update, { url: "http://attacker.example:9898", apiKey: null, password: null });
});

test("a new URL with new credentials keeps the new credentials", () => {
  const r = prepareConfigUpdate(backrest, { url: "http://nas:9898", password: "new" });
  assert.ok(r.ok);
  assert.equal(r.update.password, "new");
  assert.equal(r.update.apiKey, null);
});

test("same URL (trailing slash) and masked placeholders keep stored secrets", () => {
  const r = prepareConfigUpdate(backrest, {
    url: "http://192.168.1.100:9898/",
    password: "••••••",
    enabled: false,
  });
  assert.ok(r.ok);
  assert.deepEqual(r.update, { url: "http://192.168.1.100:9898", enabled: false });
});

test("invalid updates are refused", () => {
  assert.equal(prepareConfigUpdate(backrest, { enabled: "yes" }).ok, false);
  assert.equal(prepareConfigUpdate(backrest, { url: 42 }).ok, false);
});

test("fetchUnifiJson accepts a self-signed certificate", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "infraview-tls-"));
  try {
    execFileSync("openssl", [
      "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
      "-subj", "/CN=localhost",
      "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem"),
    ], { stdio: "ignore" });
  } catch {
    t.skip("openssl not available");
    return;
  }
  const server = https.createServer(
    { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) },
    (req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ key: req.headers["x-api-key"] }));
    },
  );
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const { port } = server.address() as AddressInfo;
    const data = await fetchUnifiJson(`https://127.0.0.1:${port}/stat`, { "X-API-KEY": "abc" });
    assert.deepEqual(data, { key: "abc" });
    // The process-wide TLS check is left on for every other service.
    assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, "0");
    await assert.rejects(fetch(`https://127.0.0.1:${port}/stat`));
  } finally {
    server.close();
  }
});
