// Cloudflare Worker. Set three secrets: DSB_USER, DSB_PASS, APP_KEY (your own password for this app) 
const API = "https://mobileapi.dsbcontrol.de";

const app = {
  async handle(req, env) {
    if (!env.APP_KEY || req.headers.get("x-key") !== env.APP_KEY)
      return new Response("Wrong app password", { status: 401 });
    try {
      const q = new URLSearchParams({ bundleid: "de.heinekingmedia.dsbmobile", appversion: "35",
        osversion: "22", pushid: "", user: env.DSB_USER, password: env.DSB_PASS });
      const id = await (await fetch(`${API}/authid?${q}`)).json();
      if (!id || /^0{8}-/.test(id)) throw new Error("DSB login failed. Check DSB_USER and DSB_PASS.");
      const list = await (await fetch(`${API}/dsbtimetables?authid=${id}`)).json();
      const urls = list.flatMap(p => p.Childs?.length ? p.Childs : [p])
        .map(c => c.Detail).filter(u => /\.html?($|\?)/i.test(u));
      const pages = await Promise.all(urls.map(async u => {
        const buf = await (await fetch(u)).arrayBuffer();
        const head = new TextDecoder("latin1").decode(buf.slice(0, 1000));
        return new TextDecoder(/charset=["']?utf-8/i.test(head) ? "utf-8" : "latin1").decode(buf);
      }));
      return Response.json({ pages });
    } catch (e) {
      return new Response(e.message, { status: 502 });
    }
  }
};

export default {
  async fetch(req, env) {
    const res = req.method === "OPTIONS" ? new Response(null) : await app.handle(req, env);
    const out = new Response(res.body, res);
    out.headers.set("access-control-allow-origin", "*");
    out.headers.set("access-control-allow-headers", "x-key");
    return out;
  }
};
