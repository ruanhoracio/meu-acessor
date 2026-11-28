/**
 * Zernio (ex-Late) — espelho só-leitura da agenda de posts.
 *
 * O app NÃO publica nem agenda nada por aqui: só lê o que já existe lá
 * (`scheduled`, `published`, `draft`…) para desenhar o calendário de
 * conteúdos. Qualquer coisa que escreva no Zernio entra noutro arquivo,
 * de propósito, para não existir caminho acidental até um post no ar.
 *
 * Chave: ZERNIO_API_KEY (dashboard do Zernio → API keys). Sem ela o app
 * funciona igual, só não traz nada de lá.
 */

const ZERNIO_BASE = (process.env.ZERNIO_BASE_URL || "https://zernio.com/api").replace(/\/+$/, "");
const ZERNIO_KEY = process.env.ZERNIO_API_KEY || process.env.LATE_API_KEY || "";

export function zernioConfigurado(): boolean {
  return ZERNIO_KEY.length > 0;
}

/** Status do Zernio → etapa do nosso quadro. */
export const STATUS_ZERNIO_PARA_ETAPA: Record<string, string> = {
  published: "postado",
  partial: "postado",
  scheduled: "agendado",
  pending_approval: "agendado",
  failed: "agendado",
  draft: "ideia",
};

export interface PostZernio {
  id: string;
  conteudo: string;
  status: string;
  /** youtube, tiktok… (um post do Zernio pode mirar várias) */
  plataformas: string[];
  /** Quando vai ao ar (agendado) ou quando foi (publicado) */
  quando: Date | null;
  link: string | null;
}

/** Primeira frase do texto do post vira título do cartão. */
export function tituloDoPost(conteudo: string): string {
  const limpo = (conteudo || "").replace(/\s+/g, " ").trim();
  if (!limpo) return "(sem texto)";
  const corte = limpo.slice(0, 80);
  return limpo.length > 80 ? `${corte.replace(/\s+\S*$/, "")}…` : corte;
}

function primeiraData(...valores: unknown[]): Date | null {
  for (const v of valores) {
    if (typeof v !== "string" && !(v instanceof Date)) continue;
    const d = new Date(v as string);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

/**
 * A API devolve a lista ora em `posts`, ora em `data`, e os campos vêm em
 * camelCase ou snake_case conforme o endpoint. Normaliza tudo aqui para o
 * resto do app não ter que adivinhar.
 */
function normalizarPost(bruto: any): PostZernio | null {
  const id = String(bruto?.id ?? bruto?._id ?? "");
  if (!id) return null;

  const plataformas: string[] = Array.isArray(bruto?.platforms)
    ? bruto.platforms
        .map((p: any) => (typeof p === "string" ? p : p?.platform))
        .filter(Boolean)
        .map((p: string) => p.toLowerCase())
    : [];

  const link =
    bruto?.platformPostUrl ||
    bruto?.postUrl ||
    (Array.isArray(bruto?.platforms)
      ? bruto.platforms.map((p: any) => p?.platformPostUrl || p?.postUrl).find(Boolean)
      : null) ||
    null;

  return {
    id,
    conteudo: String(bruto?.content ?? bruto?.text ?? ""),
    status: String(bruto?.status ?? "").toLowerCase(),
    plataformas,
    quando: primeiraData(
      bruto?.publishedAt,
      bruto?.published_at,
      bruto?.scheduledFor,
      bruto?.scheduled_for,
      bruto?.scheduledAt,
      bruto?.createdAt
    ),
    link: link ? String(link) : null,
  };
}

export interface ResultadoPosts {
  ok: boolean;
  posts: PostZernio[];
  erro?: string;
}

/**
 * Lista os posts do workspace, paginando enquanto a API devolver cursor.
 * `limitePaginas` existe para o sync nunca virar uma varredura infinita.
 */
export async function listarPostsZernio(opcoes: { limite?: number; limitePaginas?: number } = {}): Promise<ResultadoPosts> {
  if (!ZERNIO_KEY) return { ok: false, posts: [], erro: "ZERNIO_API_KEY não configurada" };

  const limite = Math.min(Math.max(opcoes.limite ?? 100, 1), 200);
  const limitePaginas = opcoes.limitePaginas ?? 5;
  const posts: PostZernio[] = [];
  let cursor = "";

  try {
    for (let pagina = 0; pagina < limitePaginas; pagina++) {
      const url = new URL(`${ZERNIO_BASE}/v1/posts`);
      url.searchParams.set("limit", String(limite));
      if (cursor) url.searchParams.set("cursor", cursor);

      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, {
        signal: ctrl.signal,
        cache: "no-store",
        headers: { Authorization: `Bearer ${ZERNIO_KEY}`, Accept: "application/json" },
      });
      clearTimeout(t);

      if (!res.ok) {
        const corpo = await res.text().catch(() => "");
        return {
          ok: false,
          posts,
          erro: res.status === 401 ? "Chave do Zernio recusada (401)" : `HTTP ${res.status} ${corpo.slice(0, 120)}`,
        };
      }

      const json: any = await res.json().catch(() => null);
      const lista: any[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.posts)
          ? json.posts
          : Array.isArray(json?.data)
            ? json.data
            : [];

      for (const bruto of lista) {
        const p = normalizarPost(bruto);
        if (p) posts.push(p);
      }

      cursor = json?.pagination?.nextCursor || json?.nextCursor || "";
      if (!cursor || lista.length === 0) break;
    }

    return { ok: true, posts };
  } catch (erro: any) {
    return { ok: false, posts, erro: String(erro?.message || erro) };
  }
}
