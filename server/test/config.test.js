import { test } from "node:test";
import assert from "node:assert/strict";

test("COD is enabled by default with live Razorpay keys and can be disabled", async () => {
  process.env.RAZORPAY_KEY_ID = "test_key";
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
  delete process.env.MAGIC_COD;
  const enabled = await import("../src/config.js?cod-default");
  assert.equal(enabled.magicCod, true);

  process.env.MAGIC_COD = "false";
  const disabled = await import("../src/config.js?cod-disabled");
  assert.equal(disabled.magicCod, false);

  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  process.env.MAGIC_COD = "true";
  const noPayments = await import("../src/config.js?cod-without-payments");
  assert.equal(noPayments.magicCod, false);
});
