// Run: node --test lib/
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeMask } from "./mask.ts";

test("members' names, honorific names, and round trip", () => {
  const m = makeMask(["Pak Handrik", "Bu Indri", "Rafi"]);
  const text = "Rafi menghubungi Mas Aulia terkait JSON, lalu lapor ke Bu Indri. handrik setuju.";
  const hidden = m.hide(text);
  for (const name of ["Rafi", "Aulia", "Indri", "Handrik", "handrik"]) assert.ok(!hidden.includes(name), `${name} leaked: ${hidden}`);
  assert.match(hidden, /Mas \[ORANG_\d+\]/);
  assert.equal(m.show(hidden), text.replace("handrik", "Handrik"));
});

test("lower-case honorific and name, as people really type", () => {
  const m = makeMask([]);
  const text = "udh hubungin mas aulia soal format json, besok ke bu rina";
  const hidden = m.hide(text);
  assert.ok(!/aulia|rina/i.test(hidden), hidden);
  assert.equal(m.show(hidden), "udh hubungin mas Aulia soal format json, besok ke bu Rina"); // names come back capitalised
});

test("does not mask parts of other words", () => {
  const m = makeMask(["Ana"]);
  assert.equal(m.hide("Analisa data bersama Ana."), "Analisa data bersama [ORANG_1].");
});

test("the model may move placeholders around; show() still restores them", () => {
  const m = makeMask(["Rina Sari"]);
  const hidden = m.hide("Bantu Rina Sari pasang printer");
  assert.equal(m.show(`Ringkasan: ${hidden.match(/\[ORANG_\d+\] \[ORANG_\d+\]/)[0]} dibantu.`), "Ringkasan: Rina Sari dibantu.");
});
