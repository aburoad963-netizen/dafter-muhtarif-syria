/* license-secret.js — سرّ التفعيل (لا يُرفع إلى Git ولا إلى Google Drive). مُولَّد تلقائياً. */
(function (w) {
    var a = [194,161,239,16,104,189,94,59,32,89,31,213,170,189,93,163,6,25,64,22,13,207,176,203,159,216,97,194,154,57,81,33];
    var b = [95,100,182,221,123,4,143,122,75,24,75,70,235,149,189,30,86,122,104,137,214,192,190,185,144,125,236,5,96,97,211,33];
    w.__paLicSecret = function () { return Uint8Array.from(a.map(function (v, i) { return v ^ b[i]; })); };
})(typeof window !== 'undefined' ? window : globalThis);
