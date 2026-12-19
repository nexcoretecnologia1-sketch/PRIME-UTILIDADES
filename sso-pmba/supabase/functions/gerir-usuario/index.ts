// GPE — cria usuário da equipe já confirmado (sem validação de e-mail) com senha provisória,
// ou redefine a senha de um usuário. A chave de serviço fica só no servidor do Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const PERFIS = ["admin", "comandante", "subcomandante", "chefe", "auxiliar"];
const PALAVRAS = ["Alfa", "Bravo", "Delta", "Eco", "Hotel", "Lima", "Mike", "Oscar", "Papa", "Romeu", "Sierra", "Tango",
  "Victor", "Zulu", "Fox", "Golf", "India", "Kilo", "Nova", "Quebec"];

const resp = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Senha fácil de ditar e digitar, ex.: Delta@4821 (vale só até o primeiro acesso) */
function senhaProvisoria() {
  const r = new Uint32Array(2);
  crypto.getRandomValues(r);
  return `${PALAVRAS[r[0] % PALAVRAS.length]}@${String(1000 + (r[1] % 9000))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp({ erro: "Método não permitido" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const quem = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user } } = await quem.auth.getUser();
    if (!user) return resp({ erro: "Sessão expirada. Entre novamente." }, 401);
    const { data: opmId } = await quem.rpc("current_opm_id");
    if (!opmId) return resp({ erro: "Seu usuário não está vinculado a uma unidade." }, 403);
    const adm = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const corpo = await req.json().catch(() => ({}));
    const senha = senhaProvisoria();

    if (corpo.acao === "criar") {
      const email = String(corpo.email ?? "").trim().toLowerCase();
      const nome = String(corpo.nome ?? "").trim().toUpperCase() || null;
      const perfil = String(corpo.perfil ?? "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return resp({ erro: "E-mail inválido." }, 400);
      if (!PERFIS.includes(perfil)) return resp({ erro: "Perfil inválido." }, 400);
      const { data: pode } = await quem.rpc("pode_gerir_perfil", { p_alvo: perfil });
      if (!pode) return resp({ erro: "Seu perfil não permite criar este tipo de usuário." }, 403);

      let id: string | null = null, nova = false;
      const { data: existente } = await adm.rpc("gpe_auth_id", { p_email: email });
      if (existente) {
        const { data: vinc } = await adm.from("usuarios").select("id").eq("id", existente).maybeSingle();
        if (vinc) return resp({ erro: "Este e-mail já tem acesso ao sistema." }, 409);
        const { error } = await adm.auth.admin.updateUserById(existente, { password: senha, email_confirm: true });
        if (error) return resp({ erro: error.message }, 400);
        id = existente;
      } else {
        const { data, error } = await adm.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } });
        if (error || !data.user) return resp({ erro: error?.message ?? "Falha ao criar a conta." }, 400);
        id = data.user.id; nova = true;
      }
      await adm.from("usuarios_convites").delete().eq("email", email).eq("opm_id", opmId);
      const { error: e2 } = await adm.from("usuarios").insert({ id, opm_id: opmId, nome, email, perfil, ativo: true, trocar_senha: true });
      if (e2) {
        if (nova) await adm.auth.admin.deleteUser(id);
        return resp({ erro: e2.message }, 400);
      }
      return resp({ email, senha });
    }

    if (corpo.acao === "redefinir") {
      const { data: alvo } = await adm.from("usuarios").select("id, opm_id, perfil, email").eq("id", String(corpo.id ?? "")).maybeSingle();
      if (!alvo || alvo.opm_id !== opmId) return resp({ erro: "Usuário não encontrado nesta unidade." }, 404);
      if (alvo.id === user.id) return resp({ erro: "Para trocar a própria senha use “Alterar minha senha”." }, 400);
      const { data: pode } = await quem.rpc("pode_gerir_perfil", { p_alvo: alvo.perfil });
      if (!pode) return resp({ erro: "Seu perfil não permite redefinir a senha deste usuário." }, 403);
      const { error } = await adm.auth.admin.updateUserById(alvo.id, { password: senha, email_confirm: true });
      if (error) return resp({ erro: error.message }, 400);
      await adm.from("usuarios").update({ trocar_senha: true }).eq("id", alvo.id);
      return resp({ email: alvo.email, senha });
    }
    return resp({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return resp({ erro: (e as Error).message }, 500);
  }
});
