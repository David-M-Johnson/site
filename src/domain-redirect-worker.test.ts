import assert from "node:assert/strict";
import test from "node:test";
import { redirectResponseFor } from "./domain-redirect-worker.ts";

test("dmj68.org redirects permanently and preserves path and query", () => {
  const response = redirectResponseFor(
    new Request("https://dmj68.org/writing/poetry?source=old-domain")
  );

  assert.equal(response?.status, 301);
  assert.equal(
    response?.headers.get("location"),
    "https://davidmcqueston.com/writing/poetry?source=old-domain"
  );
});

test("mcqueston.com redirects temporarily so it can be repurposed later", () => {
  const response = redirectResponseFor(new Request("https://www.mcqueston.com/projects"));

  assert.equal(response?.status, 302);
  assert.equal(response?.headers.get("location"), "https://davidmcqueston.com/projects");
  assert.equal(response?.headers.get("cache-control"), "no-store");
});

test("www canonicalizes permanently and unrelated hosts are rejected", () => {
  const wwwResponse = redirectResponseFor(new Request("https://www.davidmcqueston.com/now"));

  assert.equal(wwwResponse?.status, 301);
  assert.equal(wwwResponse?.headers.get("location"), "https://davidmcqueston.com/now");
  assert.equal(redirectResponseFor(new Request("https://example.com/")), null);
});
