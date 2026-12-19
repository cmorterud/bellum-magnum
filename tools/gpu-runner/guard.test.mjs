import assert from "node:assert/strict";
import test from "node:test";
import { gpuRunAllowed, hasHardwareGpu, missingSetup } from "./guard.mjs";

const repository = "cmorterud/sector-control";
const label = "gpu-profile";
const pr = (action, { head = repository, labels = [label], added } = {}) => ({
  action,
  label: added ? { name: added } : undefined,
  pull_request: { head: { repo: { full_name: head } }, labels: labels.map((name) => ({ name })) },
});
const check = (eventName, event = {}, extra = {}) => gpuRunAllowed({ eventName, event, repository, label, ...extra });

test("the runner turns on by itself once setup is done, and GPU_RUNNER=off turns it off", () => {
  assert.equal(check("schedule").allowed, true);
  for (const switchedOff of [undefined, "", "on"]) assert.equal(check("schedule", {}, { switchedOff }).allowed, true);
  for (const switchedOff of ["off", "OFF", " off "]) assert.equal(check("schedule", {}, { switchedOff }).allowed, false);
  assert.equal(check("pull_request", pr("labeled", { added: label }), { switchedOff: "off" }).allowed, false);
});

test("nothing starts until every setup value is in the gpu environment", () => {
  const all = { AZURE_CLIENT_ID: "a", AZURE_TENANT_ID: "t", AZURE_SUBSCRIPTION_ID: "s", GPU_APP_CLIENT_ID: "Iv1", GPU_APP_KEY: "pem" };
  assert.deepEqual(missingSetup(all), []);
  assert.deepEqual(missingSetup({ ...all, GPU_APP_KEY: "", AZURE_TENANT_ID: " " }), ["AZURE_TENANT_ID", "GPU_APP_KEY"]);
  assert.equal(missingSetup({}).length, 5);
  const result = check("schedule", {}, { missing: missingSetup({ ...all, GPU_APP_KEY: "" }) });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /GPU_APP_KEY/);
});

test("the nightly run, manual runs and published releases start a VM", () => {
  assert.equal(check("schedule").allowed, true);
  assert.equal(check("workflow_dispatch").allowed, true);
  assert.equal(check("release").allowed, true);
});

test("a same-repository pull request starts a VM when the label is added or it gets new commits", () => {
  assert.equal(check("pull_request", pr("labeled", { added: label })).allowed, true);
  assert.equal(check("pull_request", pr("synchronize")).allowed, true);
  assert.equal(check("pull_request", pr("reopened")).allowed, true);
});

test("fork pull requests never start a VM, labelled or not", () => {
  assert.equal(check("pull_request", pr("labeled", { head: "stranger/sector-control", added: label })).allowed, false);
  assert.equal(check("pull_request", pr("synchronize", { head: "stranger/sector-control" })).allowed, false);
  // A deleted fork has no head repository at all.
  assert.equal(
    check("pull_request", { action: "synchronize", pull_request: { head: { repo: null }, labels: [{ name: label }] } }).allowed,
    false,
  );
});

test("pull requests without the label, or with another label added, do not start a VM", () => {
  assert.equal(check("pull_request", pr("synchronize", { labels: [] })).allowed, false);
  assert.equal(check("pull_request", pr("labeled", { labels: [label, "render-maps"], added: "render-maps" })).allowed, false);
  assert.equal(check("pull_request", pr("closed")).allowed, false);
});

test("other events never start a VM", () => {
  for (const name of ["pull_request_target", "issue_comment", "workflow_run", "push"])
    assert.equal(check(name, pr("labeled")).allowed, false);
});

test("a real graphics card passes the GPU check; software renderers do not", () => {
  assert.equal(hasHardwareGpu([{ vendorId: 0x10de, deviceId: 0x1eb8, vendorString: "", deviceString: "" }]), true);
  assert.equal(hasHardwareGpu([{ vendorId: 0x1ae0, deviceId: 0xc0de, deviceString: "Google SwiftShader" }]), false);
  assert.equal(hasHardwareGpu([{ vendorId: 0x10005, deviceString: "llvmpipe (LLVM 17.0.6, 256 bits)" }]), false);
  assert.equal(hasHardwareGpu([{ vendorId: 0, deviceId: 0 }]), false);
  assert.equal(hasHardwareGpu([]), false);
  assert.equal(hasHardwareGpu(undefined), false);
});
