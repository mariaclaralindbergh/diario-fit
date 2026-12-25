import { getStore } from "@netlify/blobs";

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, x-chave",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};

const response = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  if (!["GET", "POST"].includes(req.method)) {
    return response({ ok: false, erro: "Método não permitido" }, 405);
  }

  const expectedKey = process.env.CHAVE_DIARIO;
  if (!expectedKey) {
    return response({ ok: false, erro: "CHAVE_DIARIO não configurada no Netlify" }, 500);
  }

  const url = new URL(req.url);
  const receivedKey = req.headers.get("x-chave") || url.searchParams.get("chave");
  if (!receivedKey || receivedKey !== expectedKey) {
    return response({ ok: false, erro: "Chave de sincronização inválida" }, 401);
  }

  try {
    const store = getStore("diario-alimentar");

    if (req.method === "GET") {
      if (url.searchParams.get("acao") !== "receber") {
        return response({ ok: false, erro: "Ação GET não reconhecida" }, 400);
      }
      const salvo = await store.get("dados", { type: "json" });
      return response({
        ok: true,
        dados: salvo?.dados || null,
        atualizadoEm: salvo?.atualizadoEm || null
      });
    }

    const body = await req.json();

    if (body.acao !== "salvar") {
      return response({ ok: false, erro: "Ação POST não reconhecida" }, 400);
    }

    const dados = body.dados;
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
      return response({ ok: false, erro: "Dados inválidos" }, 400);
    }

    for (const chave of Object.keys(dados)) {
      if (dados[chave] !== null && typeof dados[chave] !== "string") {
        return response({ ok: false, erro: "Formato de dados inválido" }, 400);
      }
    }

    const atualizadoEm = new Date().toISOString();
    await store.setJSON("dados", { dados, atualizadoEm });
    return response({ ok: true, mensagem: "Dados sincronizados", atualizadoEm });
  } catch (error) {
    console.error("Erro na sincronização do diário:", error);
    return response({ ok: false, erro: error.message || "Erro interno no servidor" }, 500);
  }
}
