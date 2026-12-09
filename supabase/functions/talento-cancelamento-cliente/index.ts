const headers = {
  "Access-Control-Allow-Origin": "https://barbeariatalento.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};

function resposta(dados: object, status = 200) {
  return new Response(JSON.stringify(dados), { status, headers });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return resposta({ status: "metodo_invalido" }, 405);

  let dados;
  try {
    dados = await req.json();
  } catch {
    return resposta({ status: "dados_invalidos" }, 400);
  }

  const { acao, token } = dados ?? {};
  if (
    (acao !== "consultar" && acao !== "cancelar") ||
    typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)
  ) return resposta({ status: "dados_invalidos" }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave) return resposta({ status: "falha" }, 500);

  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const hash = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const endpoint = new URL("/rest/v1/agendamentos", url);
  endpoint.searchParams.set("cancelamento_hash", "eq." + hash);
  endpoint.searchParams.set("select", "inicio,status");
  const credenciais = {
    apikey: chave,
    Authorization: "Bearer " + chave,
  };
  const agora = new Date().toISOString();

  if (acao === "cancelar") {
    const cancelar = new URL(endpoint);
    cancelar.searchParams.set("status", "ilike.confirmado");
    cancelar.searchParams.set("inicio", "gt." + agora);
    const atualizacao = await fetch(cancelar, {
      method: "PATCH",
      headers: { ...credenciais, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ status: "cancelado" }),
    });
    if (!atualizacao.ok) return resposta({ status: "falha" }, 500);
    if ((await atualizacao.json()).length) return resposta({ status: "cancelado" });
  }

  const consulta = await fetch(endpoint, { headers: credenciais });
  if (!consulta.ok) return resposta({ status: "falha" }, 500);
  const [data] = await consulta.json();
  if (!data) return resposta({ status: "indisponivel" });
  if (data.status?.toLowerCase() === "cancelado") return resposta({ status: "cancelado" });
  if (acao === "consultar" && data.status?.toLowerCase() === "confirmado" && Date.parse(data.inicio) > Date.parse(agora)) {
    return resposta({ status: "disponivel", inicio: data.inicio });
  }
  return resposta({ status: "indisponivel" });
});
