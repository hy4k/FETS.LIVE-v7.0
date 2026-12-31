import { buildPushPayload } from "npm:@block65/webcrypto-web-push@2.0.0";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function rpc(args: Record<string, unknown>) {
  const r = await fetch(base + "/rest/v1/rpc/fets_mobile_worker_v1", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw Error("Worker unavailable");
  return r.json();
}
const hosts =
  /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com)$/;
Deno.serve(async (req) => {
  const token = req.headers.get("x-fets-dispatch");
  if (req.method !== "POST" || !token || token.length !== 64)
    return new Response(null, { status: 403 });
  let phase = "claim";
  try {
    const data = await rpc({ p_token: token, p_op: "claim", p_data: {} });
    if (!data) return new Response(null, { status: 403 });
    if (data.init) {
      phase = "keys";
      const kp = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"],
      );
      const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
      const raw = await crypto.subtle.exportKey("raw", kp.publicKey);
      const pair = {
        privateKey: jwk.d,
        publicKey: btoa(String.fromCharCode(...new Uint8Array(raw)))
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replaceAll("=", ""),
      };
      phase = "init";
      await rpc({ p_token: token, p_op: "init", p_data: pair });
      return new Response("ready");
    }
    const vapid = {
      subject: "mailto:mithun@fets.in",
      publicKey: data.pub,
      privateKey: data.priv,
    };
    if (!data.jobs.length) {
      phase = "payload check";
      const kp = await crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveBits"],
      );
      const enc = (b: Uint8Array) =>
        btoa(String.fromCharCode(...b))
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replaceAll("=", "");
      const keys = {
        p256dh: enc(
          new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)),
        ),
        auth: enc(crypto.getRandomValues(new Uint8Array(16))),
      };
      const sample = await buildPushPayload(
        { data: "test", options: { ttl: 60 } },
        {
          endpoint: "https://fcm.googleapis.com/fcm/send/test",
          keys,
          expirationTime: null,
        },
        vapid,
      );
      if (!sample.body) throw Error();
      return new Response("payload ready");
    }
    const results = await Promise.all(
      data.jobs.map(async (j: any) => {
        let status = 0;
        try {
          const url = new URL(j.sub.endpoint);
          if (
            url.protocol !== "https:" ||
            url.port ||
            url.username ||
            url.password ||
            !hosts.test(url.hostname)
          )
            return { id: j.id, status: 410 };
          const r = await buildPushPayload(
            {
              data: JSON.stringify({ event: j.event, id: j.id }),
              options: { ttl: 3600 },
            },
            j.sub,
            vapid,
          );
          const res = await fetch(url, {
            ...r,
            redirect: "error",
            signal: AbortSignal.timeout(9000),
          });
          status = res.status;
          await res.body?.cancel();
        } catch {}
        return { id: j.id, status };
      }),
    );
    if (results.length)
      await rpc({ p_token: token, p_op: "ack", p_data: results });
    return new Response("ok");
  } catch {
    return new Response("dispatch unavailable " + phase, { status: 503 });
  }
});
