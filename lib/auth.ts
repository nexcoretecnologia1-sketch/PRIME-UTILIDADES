import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./supabase";

const COOKIE = "admin_session";
const MAX_AGE = 60 * 60 * 12; // 12 horas

function envPassword() {
  const s = process.env.ADMIN_PASSWORD;
  if (!s) throw new Error("Configure ADMIN_PASSWORD.");
  return s;
}

/**
 * Senha salva pelo painel (hash scrypt na tabela admin_auth).
 * Enquanto ninguém trocar a senha, vale a variável ADMIN_PASSWORD.
 */
const storedHash = cache(async (): Promise<string | null> => {
  const { data, error } = await db().from("admin_auth").select("password_hash").eq("id", 1).maybeSingle();
  // Falha de leitura não pode cair na senha antiga: bloqueia o acesso.
  if (error) throw new Error("Não foi possível validar a senha agora.");
  return (data?.password_hash as string) ?? null;
});

/** Chave das sessões: muda quando a senha muda, derrubando sessões antigas. */
async function sessionKey() {
  return `${envPassword()}|${(await storedHash()) ?? ""}`;
}

function hmac(key: string, value: string) {
  return createHmac("sha256", key).update(value).digest("base64url");
}

function safeEqual(a: string | Buffer, b: string | Buffer) {
  const ba = Buffer.isBuffer(a) ? a : Buffer.from(a);
  const bb = Buffer.isBuffer(b) ? b : Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyHash(password: string, stored: string) {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  return safeEqual(scryptSync(password, Buffer.from(salt, "base64"), expected.length), expected);
}

export async function checkPassword(password: string) {
  const stored = await storedHash();
  if (stored) return verifyHash(password, stored);
  const env = envPassword();
  return safeEqual(hmac(env, `pwd:${password}`), hmac(env, `pwd:${env}`));
}

/** Grava a nova senha do painel (já validada pelo chamador). */
export async function setPassword(newPassword: string) {
  const { error } = await db()
    .from("admin_auth")
    .upsert({ id: 1, password_hash: hashPassword(newPassword), updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function createSession(key?: string) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  const jar = await cookies();
  jar.set(COOKIE, `${exp}.${hmac(key ?? (await sessionKey()), `session:${exp}`)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** Depois de trocar a senha: nova sessão com a chave nova (lida direto do banco). */
export async function renewSessionAfterPasswordChange() {
  const { data } = await db().from("admin_auth").select("password_hash").eq("id", 1).maybeSingle();
  await createSession(`${envPassword()}|${(data?.password_hash as string) ?? ""}`);
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  try {
    return safeEqual(sig, hmac(await sessionKey(), `session:${exp}`));
  } catch {
    return false;
  }
}

/** Para Server Components e Server Actions: redireciona ao login. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** Para Route Handlers: devolve uma resposta 401 ou null se autorizado. */
export async function apiGuard(): Promise<Response | null> {
  if (await isAdmin()) return null;
  return Response.json({ error: "Não autorizado" }, { status: 401 });
}
