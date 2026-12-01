"use server";

import prisma from "@/lib/db";
import { usuarioAtualId } from "@/lib/sessao";
import { listarPostsZernio, tituloDoPost, zernioConfigurado, STATUS_ZERNIO_PARA_ETAPA } from "@/lib/zernio";
import { revalidatePath } from "next/cache";

/**
 * Conteúdos do canal. O que o usuário escreve aqui (ideia → editado) é dele;
 * o que está agendado/publicado é espelho do Zernio e volta a bater a cada
 * sincronização.
 */

const ETAPAS = ["ideia", "roteiro", "gravado", "editado", "alteracao", "agendado", "postado"];

function limpar<T>(dado: T): T {
  return JSON.parse(JSON.stringify(dado));
}

export async function listarConteudos() {
  try {
    const userId = await usuarioAtualId();
    const conteudos = await prisma.conteudo.findMany({
      where: { userId },
      orderBy: [{ data: "asc" }, { ordem: "asc" }, { criadoEm: "desc" }],
    });
    return { success: true, conteudos: limpar(conteudos) as any[], zernio: zernioConfigurado() };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error), conteudos: [] as any[], zernio: false };
  }
}

export async function salvarConteudo(dados: {
  id?: string;
  titulo: string;
  roteiro?: string | null;
  status?: string;
  canais?: string[];
  data?: string | null;
  link?: string | null;
}) {
  try {
    const userId = await usuarioAtualId();
    const titulo = dados.titulo?.trim();
    if (!titulo) return { success: false, error: "Dê um nome pro conteúdo." };

    const campos = {
      titulo,
      roteiro: dados.roteiro?.trim() || null,
      status: ETAPAS.includes(dados.status || "") ? (dados.status as string) : "ideia",
      canais: dados.canais?.filter(Boolean) ?? [],
      data: dados.data ? new Date(dados.data) : null,
      link: dados.link?.trim() || null,
    };

    if (dados.id) {
      const dono = await prisma.conteudo.findFirst({ where: { id: dados.id, userId }, select: { id: true } });
      if (!dono) return { success: false, error: "Conteúdo não encontrado." };
      const conteudo = await prisma.conteudo.update({ where: { id: dados.id }, data: campos });
      revalidatePath("/conteudos");
      return { success: true, conteudo: limpar(conteudo) };
    }

    const conteudo = await prisma.conteudo.create({ data: { userId, ...campos } });
    revalidatePath("/conteudos");
    return { success: true, conteudo: limpar(conteudo) };
  } catch (error: any) {
    console.error("[salvarConteudo]", error);
    return { success: false, error: String(error?.message || error) };
  }
}

/** Mover o cartão de etapa (quadro e menu do calendário). */
export async function mudarEtapaConteudo(id: string, status: string) {
  try {
    const userId = await usuarioAtualId();
    if (!ETAPAS.includes(status)) return { success: false, error: "Etapa inválida." };
    const { count } = await prisma.conteudo.updateMany({ where: { id, userId }, data: { status } });
    revalidatePath("/conteudos");
    return count > 0 ? { success: true } : { success: false, error: "Conteúdo não encontrado." };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
}

/** Arrastar o cartão para outro dia no calendário. */
export async function moverConteudoParaDia(id: string, dia: string) {
  try {
    const userId = await usuarioAtualId();
    const atual = await prisma.conteudo.findFirst({ where: { id, userId }, select: { data: true } });
    if (!atual) return { success: false, error: "Conteúdo não encontrado." };
    // Mantém o horário que já estava marcado; muda só o dia.
    const alvo = new Date(`${dia}T00:00:00`);
    if (atual.data) {
      const antiga = new Date(atual.data);
      alvo.setHours(antiga.getHours(), antiga.getMinutes(), 0, 0);
    }
    await prisma.conteudo.update({ where: { id }, data: { data: alvo } });
    revalidatePath("/conteudos");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
}

export async function excluirConteudo(id: string) {
  try {
    const userId = await usuarioAtualId();
    const { count } = await prisma.conteudo.deleteMany({ where: { id, userId } });
    revalidatePath("/conteudos");
    return count > 0 ? { success: true } : { success: false, error: "Conteúdo não encontrado." };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
}

/**
 * Puxa a agenda do Zernio para o calendário.
 *
 * Post novo vira cartão; post já importado tem data, etapa e link
 * atualizados — mas o título e o roteiro continuam como você deixou,
 * senão o sync desfaria o que você escreveu.
 */
export async function sincronizarZernio() {
  try {
    const userId = await usuarioAtualId();
    if (!zernioConfigurado()) {
      return { success: false, error: "Falta a ZERNIO_API_KEY nas variáveis de ambiente da Vercel." };
    }

    const { ok, posts, erro } = await listarPostsZernio({ limite: 100, limitePaginas: 5 });
    if (!ok && posts.length === 0) return { success: false, error: erro || "Não consegui falar com o Zernio." };

    const existentes = await prisma.conteudo.findMany({
      where: { userId, zernioPostId: { in: posts.map((p) => p.id) } },
      select: { id: true, zernioPostId: true },
    });
    const porPostId = new Map(existentes.map((c) => [c.zernioPostId as string, c.id]));

    const agora = new Date();
    let novos = 0;
    let atualizados = 0;

    for (const post of posts) {
      const etapa = STATUS_ZERNIO_PARA_ETAPA[post.status] || "agendado";
      const jaTem = porPostId.get(post.id);

      if (jaTem) {
        await prisma.conteudo.update({
          where: { id: jaTem },
          data: {
            status: etapa,
            canais: post.plataformas,
            data: post.quando,
            link: post.link,
            zernioStatus: post.status,
            sincronizadoEm: agora,
          },
        });
        atualizados++;
      } else {
        await prisma.conteudo.create({
          data: {
            userId,
            titulo: tituloDoPost(post.conteudo),
            roteiro: post.conteudo || null,
            status: etapa,
            canais: post.plataformas,
            data: post.quando,
            link: post.link,
            zernioPostId: post.id,
            zernioStatus: post.status,
            sincronizadoEm: agora,
          },
        });
        novos++;
      }
    }

    revalidatePath("/conteudos");
    return {
      success: true,
      novos,
      atualizados,
      // Página incompleta ainda é útil: diz o que veio e o que falhou.
      aviso: ok ? null : erro,
    };
  } catch (error: any) {
    console.error("[sincronizarZernio]", error);
    return { success: false, error: String(error?.message || error) };
  }
}
