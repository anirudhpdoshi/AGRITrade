const M=require('../market-hours.js'),A=require('assert');
const at=(s)=>Date.parse(s); // ISO with offset
// NYSE: Thanksgiving closed, day after early 1pm
A.strictEqual(M.us(at('2026-11-26T11:00:00-05:00')),false);
A.strictEqual(M.us(at('2026-11-27T12:30:00-05:00')),true);A.strictEqual(M.us(at('2026-11-27T13:30:00-05:00')),false);
A.strictEqual(M.us(at('2026-12-01T10:00:00-05:00')),true);
// grains: normal day + overnight
A.strictEqual(M.grain(at('2026-12-01T10:00:00-05:00')),true);A.strictEqual(M.grain(at('2026-12-01T15:00:00-05:00')),false);
A.strictEqual(M.grain(at('2026-12-01T21:00:00-05:00')),true);A.strictEqual(M.grain(at('2026-12-02T08:00:00-05:00')),true);A.strictEqual(M.grain(at('2026-12-02T09:00:00-05:00')),false);
// Christmas Eve early 1:05pm ET, no overnight before; Christmas closed; reopens Sun 8pm
A.strictEqual(M.grain(at('2026-12-23T21:00:00-05:00')),false);A.strictEqual(M.grain(at('2026-12-24T13:00:00-05:00')),true);A.strictEqual(M.grain(at('2026-12-24T13:10:00-05:00')),false);
A.strictEqual(M.grain(at('2026-12-25T10:00:00-05:00')),false);A.strictEqual(M.grain(at('2026-12-27T20:30:00-05:00')),true);
// MLK: no day session, evening reopens 8pm ET Monday; no Sunday evening
A.strictEqual(M.grain(at('2027-01-17T21:00:00-05:00')),false);A.strictEqual(M.grain(at('2027-01-18T10:00:00-05:00')),false);A.strictEqual(M.grain(at('2027-01-18T20:30:00-05:00')),true);
// Globex: MLK halt 2:30pm ET, reopen 6pm; Christmas Eve 1:45pm close
A.strictEqual(M.fut(at('2027-01-18T14:00:00-05:00')),true);A.strictEqual(M.fut(at('2027-01-18T15:00:00-05:00')),false);A.strictEqual(M.fut(at('2027-01-18T18:30:00-05:00')),true);
A.strictEqual(M.fut(at('2026-12-24T13:30:00-05:00')),true);A.strictEqual(M.fut(at('2026-12-24T14:00:00-05:00')),false);A.strictEqual(M.fut(at('2026-12-24T19:00:00-05:00')),false);
A.strictEqual(M.fut(at('2026-12-27T18:30:00-05:00')),true);
// FX: Christmas shut, Sunday reopen
A.strictEqual(M.fx(at('2026-12-25T10:00:00-05:00')),false);A.strictEqual(M.fx(at('2026-12-24T18:00:00-05:00')),false);A.strictEqual(M.fx(at('2026-12-27T17:30:00-05:00')),true);
// bonds: Columbus Day closed, NYSE open
A.strictEqual(M.bond(at('2027-10-11T10:00:00-04:00')),false);A.strictEqual(M.us(at('2027-10-11T10:00:00-04:00')),true);
// holiday label
A.strictEqual(M.holiday('grain',at('2026-12-25T10:00:00-05:00'),at('2026-12-27T20:00:00-05:00')).n,'Christmas Day');
A.strictEqual(M.holiday('us',at('2027-01-16T10:00:00-05:00'),at('2027-01-19T09:30:00-05:00')).n,'Martin Luther King Jr. Day');
console.log('market-hours ok');
// NSE (IST clock) + 2026 holiday
A.strictEqual(M.nse(at('2026-12-02T10:00:00+05:30')),true);A.strictEqual(M.nse(at('2026-12-02T15:31:00+05:30')),false);A.strictEqual(M.nse(at('2026-12-25T10:00:00+05:30')),false);
console.log('nse ok');
