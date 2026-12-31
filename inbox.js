/* REPORTS automatic inbox — shared by the phone app and REPORTS Admin.
   A phone locks each record for the admin laptops that should read it (ECDH P-256, HKDF-SHA-256, AES-GCM),
   then drops it into a private GitHub repository. GitHub only ever holds locked files; the keys that open
   them stay on the admin laptops, sealed with the REPORTS Admin passcode. Free: no API keys, no billing. */
(() => {
const te = new TextEncoder(), td = new TextDecoder(), C = crypto.subtle;
const b64u = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const gz = async u8 => { try { if (window.CompressionStream) return { z: 1, d: new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()) }; } catch {} return { z: 0, d: u8 }; };
const gunz = async (u8, z) => z ? new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : u8;
const EC = { name: "ECDH", namedCurve: "P-256" };
async function kidOf(pub) { return [...new Uint8Array(await C.digest("SHA-256", unb64u(pub)))].slice(0, 6).map(b => b.toString(16).padStart(2, "0")).join(""); }
async function newKeys() { const k = await C.generateKey(EC, true, ["deriveBits"]), pub = b64u(new Uint8Array(await C.exportKey("raw", k.publicKey))); return { pub, kid: await kidOf(pub), jwk: await C.exportKey("jwk", k.privateKey) }; }
async function kek(priv, pubKey, salt, use) {
  const bits = await C.deriveBits({ name: "ECDH", public: pubKey }, priv, 256), hk = await C.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  return C.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: te.encode("reports-inbox/1") }, hk, { name: "AES-GCM", length: 256 }, false, [use]);
}
/* lock: one random content key, wrapped once for every reader */
async function seal(obj, to) {
  const rs = (to || []).filter(r => r && r.pub && r.kid); if (!rs.length) throw new Error("No admin keys to lock for");
  const eph = await C.generateKey(EC, true, ["deriveBits"]), ephRaw = new Uint8Array(await C.exportKey("raw", eph.publicKey));
  const cek = crypto.getRandomValues(new Uint8Array(32)), ck = await C.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = await gz(te.encode(JSON.stringify(obj)));
  const ct = new Uint8Array(await C.encrypt({ name: "AES-GCM", iv }, ck, body.d)), keys = [];
  for (const r of rs) {
    const k = await kek(eph.privateKey, await C.importKey("raw", unb64u(r.pub), EC, false, []), ephRaw, "encrypt"), kiv = crypto.getRandomValues(new Uint8Array(12));
    keys.push({ kid: r.kid, iv: b64u(kiv), k: b64u(new Uint8Array(await C.encrypt({ name: "AES-GCM", iv: kiv }, k, cek))) });
  }
  return { f: "mp-inbox/1", at: new Date().toISOString(), eph: b64u(ephRaw), iv: b64u(iv), z: body.z, ct: b64u(ct), to: keys };
}
/* open: null when the file was not locked for this laptop */
async function open(env, kid, jwk) {
  if (env?.f !== "mp-inbox/1") return null; const me = (env.to || []).find(t => t.kid === kid); if (!me) return null;
  const priv = await C.importKey("jwk", jwk, EC, false, ["deriveBits"]), ephRaw = unb64u(env.eph);
  const k = await kek(priv, await C.importKey("raw", ephRaw, EC, false, []), ephRaw, "decrypt");
  const cek = new Uint8Array(await C.decrypt({ name: "AES-GCM", iv: unb64u(me.iv) }, k, unb64u(me.k))), ck = await C.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const body = new Uint8Array(await C.decrypt({ name: "AES-GCM", iv: unb64u(env.iv) }, ck, unb64u(env.ct)));
  return JSON.parse(td.decode(await gunz(body, env.z)));
}
/* setup codes: MPI1. for phones (scanned from a clinic QR), MPA1. for a clinic admin laptop */
const code = (pre, o) => pre + b64u(te.encode(JSON.stringify(o)));
function uncode(pre, s) { try { const m = String(s || "").replace(/\s+/g, "").match(new RegExp(pre.replace(".", "\\.") + "([A-Za-z0-9_-]{20,6000})")); return m ? JSON.parse(td.decode(unb64u(m[1]))) : null; } catch { return null; } }
/* GitHub REST API, from the browser */
async function gh(repo, tok, method, path, body) {
  let r; try { r = await fetch(`https://api.github.com/repos/${repo}${path}`, { method, headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" }); }
  catch { return { ok: false, status: 0, j: null }; }
  let j = null; try { j = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, j };
}
const words = r => r.status === 0 ? "No internet connection, or GitHub could not be reached." : r.status === 401 ? "GitHub didn't accept the token. It may have expired: make a new one." : r.status === 403 ? (/rate limit/i.test(r.j?.message || "") ? "GitHub is busy. It will try again in a few minutes." : "The token can't write to this repository. Check it has Contents: Read and write for the inbox repository.") : r.status === 404 ? "Repository not found, or the token can't see it." : r.status === 409 ? "GitHub reported a conflict. It will try again." : r.status === 422 ? "GitHub refused the file. It will try again." : `GitHub answered ${r.status}${r.j?.message ? ": " + r.j.message : ""}`;
const CLC = { "MotionPlus Rehab, Shimoga": "S", "UniQuorn Pediatric Ability Center, Hyderabad": "U", "UniQuorn EduPlay, Hyderabad": "E", "Smart Rehab, Hyderabad": "H", "Rewire Rehab Centre, Bijapur": "B" };
const CLN = Object.fromEntries(Object.entries(CLC).map(([k, v]) => [v, k]));
window.MPI = { b64u, unb64u, b64, newKeys, kidOf, seal, open, code, uncode, gh, words, CLC, CLN };
})();
