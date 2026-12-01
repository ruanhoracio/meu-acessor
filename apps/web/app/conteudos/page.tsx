"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ExternalLink,
  Film,
  LayoutGrid,
  Lightbulb,
  Loader2,
  MoveRight,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import { FullScreenCalendar, type CalendarioEvento } from "@/components/ui/fullscreen-calendar";
import { ModalPortal } from "@/components/modals/modal-portal";
import {
  listarConteudos,
  salvarConteudo,
  mudarEtapaConteudo,
  moverConteudoParaDia,
  excluirConteudo,
  sincronizarZernio,
} from "@/actions/conteudos";

/**
 * Conteúdos — o caminho de um vídeo da ideia até o ar.
 *
 * Duas vistas sobre os mesmos cartões: calendário (quando sai) e quadro
 * (em que etapa está). O que veio do Zernio aparece marcado e com o
 * link do post; agendar continua sendo lá.
 */

interface Conteudo {
  id: string;
  titulo: string;
  roteiro: string | null;
  status: string;
  canais: string[];
  data: string | null;
  link: string | null;
  zernioPostId: string | null;
  zernioStatus: string | null;
}

const ETAPAS = [
  { id: "ideia", rotulo: "Ideia", cor: "#94A3B8" },
  { id: "roteiro", rotulo: "Roteiro", cor: "#8B5CF6" },
  { id: "gravado", rotulo: "Gravado", cor: "#F97316" },
  { id: "editado", rotulo: "Editado", cor: "#0EA5E9" },
  { id: "alteracao", rotulo: "Alteração", cor: "#EF4444" },
  { id: "agendado", rotulo: "Agendado", cor: "#EAB308" },
  { id: "postado", rotulo: "Postado", cor: "#22C55E" },
] as const;

const CANAIS = ["youtube", "tiktok", "instagram", "kwai"] as const;

const corDaEtapa = (status: string) => ETAPAS.find((e) => e.id === status)?.cor || "#94A3B8";
const rotuloDaEtapa = (status: string) => ETAPAS.find((e) => e.id === status)?.rotulo || status;

function diaStr(d: Date | string): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

function paraInputDateTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return `${diaStr(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const VAZIO = { id: "", titulo: "", roteiro: "", status: "ideia", canais: [] as string[], data: "", link: "" };

export default function ConteudosPage() {
  const [conteudos, setConteudos] = useState<Conteudo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [zernioLigado, setZernioLigado] = useState(false);
  const [vista, setVista] = useState<"calendario" | "quadro">("calendario");
  const [mesExibido, setMesExibido] = useState(new Date());
  const [sincronizando, setSincronizando] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);

  const [arrastando, setArrastando] = useState<string | null>(null);
  const [colunaAlvo, setColunaAlvo] = useState<string | null>(null);
  const [editor, setEditor] = useState<typeof VAZIO | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = async () => {
    const r = await listarConteudos();
    if (r.success) {
      setConteudos(r.conteudos as Conteudo[]);
      setZernioLigado(!!r.zernio);
    }
    setCarregando(false);
  };

  useEffect(() => {
    carregar();
  }, []);

  // ── Dados derivados ───────────────────────────────────────────
  const eventos: CalendarioEvento[] = useMemo(
    () =>
      conteudos
        .filter((c) => c.data)
        .map((c) => ({
          id: c.id,
          titulo: c.titulo,
          inicio: c.data as string,
          projeto: { nome: rotuloDaEtapa(c.status), cor: corDaEtapa(c.status) },
        })),
    [conteudos]
  );

  const semData = useMemo(() => conteudos.filter((c) => !c.data), [conteudos]);
  const porEtapa = (etapa: string) => conteudos.filter((c) => c.status === etapa);

  // ── Ações ─────────────────────────────────────────────────────
  const sincronizar = async () => {
    setSincronizando(true);
    setAviso(null);
    const r = await sincronizarZernio();
    setSincronizando(false);
    if (!r.success) {
      setAviso({ tom: "erro", texto: r.error || "Não consegui sincronizar." });
      return;
    }
    setAviso({
      tom: "ok",
      texto: `Zernio: ${r.novos} novo${r.novos === 1 ? "" : "s"}, ${r.atualizados} atualizado${r.atualizados === 1 ? "" : "s"}.${r.aviso ? ` (${r.aviso})` : ""}`,
    });
    carregar();
  };

  const abrirNovo = (dia?: Date) => {
    setEditor({ ...VAZIO, data: dia ? `${diaStr(dia)}T09:00` : "" });
  };

  const abrirEdicao = (id: string) => {
    const c = conteudos.find((x) => x.id === id);
    if (!c) return;
    setEditor({
      id: c.id,
      titulo: c.titulo,
      roteiro: c.roteiro || "",
      status: c.status,
      canais: c.canais || [],
      data: paraInputDateTime(c.data),
      link: c.link || "",
    });
  };

  const salvar = async () => {
    if (!editor || !editor.titulo.trim() || salvando) return;
    setSalvando(true);
    const r = await salvarConteudo({
      id: editor.id || undefined,
      titulo: editor.titulo,
      roteiro: editor.roteiro,
      status: editor.status,
      canais: editor.canais,
      data: editor.data || null,
      link: editor.link,
    });
    setSalvando(false);
    if (!r.success) {
      setAviso({ tom: "erro", texto: r.error || "Não consegui salvar." });
      return;
    }
    setEditor(null);
    carregar();
  };

  const apagar = async (id: string) => {
    setConteudos((prev) => prev.filter((c) => c.id !== id));
    setEditor(null);
    await excluirConteudo(id);
    carregar();
  };

  const definirEtapa = async (id: string, etapa: string) => {
    const antes = conteudos.find((c) => c.id === id)?.status;
    if (!antes || antes === etapa) return;
    setConteudos((prev) => prev.map((x) => (x.id === id ? { ...x, status: etapa } : x)));
    const r = await mudarEtapaConteudo(id, etapa);
    if (!r.success) {
      // Desfaz o otimismo se o servidor recusou.
      setConteudos((prev) => prev.map((x) => (x.id === id ? { ...x, status: antes } : x)));
      setAviso({ tom: "erro", texto: r.error || "Não consegui mudar a etapa." });
    }
  };

  const soltarNaColuna = async (e: React.DragEvent, etapa: string) => {
    e.preventDefault();
    setColunaAlvo(null);
    setArrastando(null);
    const id = e.dataTransfer.getData("text/plain");
    if (id) await definirEtapa(id, etapa);
  };

  const soltarNoDia = async (e: React.DragEvent, dia: Date) => {
    const id = e.dataTransfer.getData("text/plain");
    if (!id) return;
    setConteudos((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const antiga = c.data ? new Date(c.data) : null;
        const nova = new Date(`${diaStr(dia)}T00:00:00`);
        if (antiga) nova.setHours(antiga.getHours(), antiga.getMinutes(), 0, 0);
        return { ...c, data: nova.toISOString() };
      })
    );
    await moverConteudoParaDia(id, diaStr(dia));
    carregar();
  };

  // ── Cartão do quadro ──────────────────────────────────────────
  const Cartao = ({ c }: { c: Conteudo }) => {
    const i = ETAPAS.findIndex((e) => e.id === c.status);
    const proxima = ETAPAS[i + 1];
    return (
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", c.id);
          e.dataTransfer.effectAllowed = "move";
          setArrastando(c.id);
        }}
        onDragEnd={() => { setArrastando(null); setColunaAlvo(null); }}
        onClick={() => abrirEdicao(c.id)}
        className={`group rounded-xl border border-border bg-surface p-3 cursor-pointer hover:border-accent transition-colors ${
          arrastando === c.id ? "opacity-40" : ""
        }`}
      >
        <p className="text-sm font-medium text-primary leading-snug line-clamp-2">{c.titulo}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-[11px] text-muted">
          {c.data && (
            <span className="flex items-center gap-1">
              <CalendarDays className="w-3 h-3" />
              {new Date(c.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
            </span>
          )}
          {c.canais.map((canal) => (
            <span key={canal} className="badge badge-accent-subtle">{canal}</span>
          ))}
          {c.zernioPostId && <span className="badge badge-accent-subtle">Zernio</span>}
          {c.link && (
            <a
              href={c.link}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 hover:text-accent"
            >
              <ExternalLink className="w-3 h-3" /> ver
            </a>
          )}
        </div>
        {/* Mudar de etapa sem abrir nada: um clique manda pra próxima,
            o seletor pula pra qualquer uma. Também funciona no celular,
            onde arrastar é ruim. */}
        <div className="flex items-center gap-1.5 mt-2" onClick={(e) => e.stopPropagation()}>
          {proxima && (
            <button
              type="button"
              onClick={() => definirEtapa(c.id, proxima.id)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-border text-[11px] text-muted hover:text-primary hover:border-accent cursor-pointer"
              title={`Mandar para ${proxima.rotulo}`}
            >
              <MoveRight className="w-3 h-3" />
              {proxima.rotulo}
            </button>
          )}
          <select
            value={c.status}
            onChange={(e) => definirEtapa(c.id, e.target.value)}
            className="text-[11px] rounded-lg border border-border bg-card text-muted px-1.5 py-1 cursor-pointer hover:border-accent"
            title="Mudar de etapa"
          >
            {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.rotulo}</option>)}
          </select>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ── Cabeçalho ───────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-primary flex items-center gap-2">
            <Film className="w-6 h-6 text-accent" />
            Conteúdos
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {conteudos.length} no total · {porEtapa("postado").length} já no ar
            {zernioLigado ? " · ligado ao Zernio" : " · Zernio não configurado"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setVista("calendario")}
              className={`px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer ${vista === "calendario" ? "bg-surface font-semibold text-primary" : "text-muted hover:bg-surface"}`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Calendário
            </button>
            <button
              type="button"
              onClick={() => setVista("quadro")}
              className={`px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer ${vista === "quadro" ? "bg-surface font-semibold text-primary" : "text-muted hover:bg-surface"}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Quadro
            </button>
          </div>

          <button
            type="button"
            onClick={sincronizar}
            disabled={sincronizando}
            className="btn-ghost text-xs py-1.5 px-3 flex items-center gap-1.5 disabled:opacity-60"
            title="Puxar agendados e publicados do Zernio"
          >
            {sincronizando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sincronizar
          </button>

          <button type="button" onClick={() => abrirNovo()} className="btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Novo
          </button>
        </div>
      </div>

      {aviso && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-3 ${
            aviso.tom === "ok" ? "border-green-500/40 text-green-700 bg-green-50" : "border-red-500/40 text-red-700 bg-red-50"
          }`}
        >
          <span>{aviso.texto}</span>
          <button type="button" onClick={() => setAviso(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {carregando ? (
        <div className="flex items-center justify-center py-20 text-muted">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : vista === "calendario" ? (
        <div className="space-y-4">
          <div className="card-solid rounded-2xl overflow-hidden" style={{ background: "var(--bg-card)" }}>
            <FullScreenCalendar
              mesExibido={mesExibido}
              eventos={eventos}
              onMesAnterior={() => setMesExibido((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              onProximoMes={() => setMesExibido((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              onHoje={() => setMesExibido(new Date())}
              onNovoEvento={(dia) => abrirNovo(dia)}
              onAbrirEvento={(ev) => abrirEdicao(ev.id)}
              onSoltarEvento={soltarNoDia}
              corDoEvento={(ev) => {
                const c = conteudos.find((x) => x.id === ev.id);
                return corDaEtapa(c?.status || "ideia");
              }}
            />
          </div>

          {/* Ideia sem data não cabe no calendário, mas não pode sumir */}
          {semData.length > 0 && (
            <section className="card-solid rounded-2xl p-4" style={{ background: "var(--bg-card)" }}>
              <h2 className="text-sm font-semibold text-primary flex items-center gap-2 mb-3">
                <Lightbulb className="w-4 h-4 text-accent" />
                Sem data <span className="text-xs font-normal text-muted">{semData.length}</span>
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {semData.map((c) => <Cartao key={c.id} c={c} />)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="card-solid rounded-2xl p-4" style={{ background: "var(--bg-card)" }}>
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
            {ETAPAS.map((etapa) => {
              const lista = porEtapa(etapa.id);
              return (
                <section
                  key={etapa.id}
                  onDragOver={(e) => { e.preventDefault(); setColunaAlvo(etapa.id); }}
                  onDragLeave={() => setColunaAlvo((a) => (a === etapa.id ? null : a))}
                  onDrop={(e) => soltarNaColuna(e, etapa.id)}
                  className={`min-w-0 rounded-xl p-2 -m-2 transition-colors ${
                    colunaAlvo === etapa.id ? "bg-accent-subtle ring-1 ring-accent" : ""
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                    <h2 className="text-sm font-semibold text-primary flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: etapa.cor }} />
                      {etapa.rotulo}
                      <span className="text-xs font-normal text-muted">{lista.length || ""}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditor({ ...VAZIO, status: etapa.id })}
                      className="p-1 rounded text-muted hover:text-accent cursor-pointer"
                      title={`Novo em ${etapa.rotulo}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {lista.map((c) => <Cartao key={c.id} c={c} />)}
                    {lista.length === 0 && <p className="text-xs text-faint py-6 text-center">vazio</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Editor ──────────────────────────────────────────── */}
      <ModalPortal isOpen={!!editor}>
        {editor && (
          <div className="fixed inset-0 z-[999999] flex items-start justify-center pt-8 sm:pt-16 px-4 pb-12 bg-black/80 backdrop-blur-md overflow-y-auto">
            <div className="card p-6 w-full max-w-lg bg-card border border-border shadow-elevated relative rounded-2xl max-h-[85vh] overflow-y-auto">
              <button
                onClick={() => setEditor(null)}
                className="absolute top-4 right-4 p-1 rounded-lg text-muted hover:text-primary cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="font-heading text-lg font-bold text-primary mb-4 flex items-center gap-2">
                <Film className="w-5 h-5 text-accent" />
                {editor.id ? "Editar conteúdo" : "Novo conteúdo"}
              </h3>

              <div className="space-y-3">
                <input
                  type="text"
                  value={editor.titulo}
                  onChange={(e) => setEditor({ ...editor, titulo: e.target.value })}
                  placeholder="Título — ex.: O crime que parou o Brasil em 2002"
                  className="input w-full"
                  autoFocus
                />

                <textarea
                  value={editor.roteiro}
                  onChange={(e) => setEditor({ ...editor, roteiro: e.target.value })}
                  placeholder="Roteiro, gancho, links de pesquisa…"
                  rows={6}
                  className="input w-full resize-y"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-muted">
                    Etapa
                    <select
                      value={editor.status}
                      onChange={(e) => setEditor({ ...editor, status: e.target.value })}
                      className="input w-full mt-1"
                    >
                      {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.rotulo}</option>)}
                    </select>
                  </label>

                  <label className="text-xs text-muted">
                    Quando
                    <input
                      type="datetime-local"
                      value={editor.data}
                      onChange={(e) => setEditor({ ...editor, data: e.target.value })}
                      className="input w-full mt-1"
                    />
                  </label>
                </div>

                <div>
                  <p className="text-xs text-muted mb-1.5">Canais</p>
                  <div className="flex flex-wrap gap-2">
                    {CANAIS.map((canal) => {
                      const ativo = editor.canais.includes(canal);
                      return (
                        <button
                          key={canal}
                          type="button"
                          onClick={() =>
                            setEditor({
                              ...editor,
                              canais: ativo ? editor.canais.filter((c) => c !== canal) : [...editor.canais, canal],
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer flex items-center gap-1 ${
                            ativo ? "border-accent text-accent bg-accent-subtle font-semibold" : "border-border text-muted hover:border-accent"
                          }`}
                        >
                          {ativo && <Check className="w-3 h-3" />}
                          {canal}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  type="url"
                  value={editor.link}
                  onChange={(e) => setEditor({ ...editor, link: e.target.value })}
                  placeholder="Link do post ou do arquivo"
                  className="input w-full"
                />

                {editor.id && conteudos.find((c) => c.id === editor.id)?.zernioPostId && (
                  <p className="text-[11px] text-muted">
                    Veio do Zernio (status lá: {conteudos.find((c) => c.id === editor.id)?.zernioStatus}). Data e etapa
                    voltam a bater com o Zernio na próxima sincronização; título e roteiro ficam como você deixar.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 mt-5">
                {editor.id ? (
                  <button
                    type="button"
                    onClick={() => apagar(editor.id)}
                    className="btn-ghost text-xs py-1.5 px-3 text-danger flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Apagar
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditor(null)} className="btn-ghost text-xs py-1.5 px-3">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={salvar}
                    disabled={!editor.titulo.trim() || salvando}
                    className="btn-primary text-xs py-1.5 px-4 disabled:opacity-60 flex items-center gap-1.5"
                  >
                    {salvando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
}
