"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSession, sairDaConta } from "@/lib/auth-client";
import { obterPerfil, salvarAvatar } from "@/actions/perfil";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Clapperboard,
  CheckSquare,
  ClipboardCheck,
  Calendar,
  FileText,
  Link2,
  Inbox,
  Settings,
  Camera,
  LogOut,
  KeyRound,
  Film,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Hoje", icon: LayoutDashboard },
  { href: "/pipeline", label: "Pipeline", icon: Clapperboard },
  { href: "/entregas", label: "Entregas", icon: ClipboardCheck },
  { href: "/tarefas", label: "Tarefas", icon: CheckSquare },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/conteudos", label: "Conteúdos", icon: Film },
  { href: "/notas", label: "Notas", icon: FileText },
  { href: "/referencias", label: "Links", icon: Link2 },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/cofre", label: "Cofre", icon: KeyRound },
];

export function Sidebar() {
  const pathname = usePathname();
  const [inboxCount, setInboxCount] = useState(0);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [nomeUsuario, setNomeUsuario] = useState("Ruan");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { data: sessao } = useSession();

  useEffect(() => {
    // Foto e nome vêm da conta logada, não do navegador
    const syncUser = () => {
      obterPerfil().then((p) => {
        if (!p.success) return;
        setUserAvatar(p.avatar);
        if (p.nome) setNomeUsuario(p.nome);
      });
    };

    syncUser();

    const buscarInbox = () => {
      fetch("/api/inbox/count")
        .then((r) => r.json())
        .then((d) => setInboxCount(d.count || 0))
        .catch(() => {});
    };

    buscarInbox();
    const interval = setInterval(buscarInbox, 5000);

    window.addEventListener("storage_user_updated", syncUser);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage_user_updated", syncUser);
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const img = document.createElement("img");
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const size = 300;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const minDim = Math.min(img.width, img.height);
            const sx = (img.width - minDim) / 2;
            const sy = (img.height - minDim) / 2;
            ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
            const croppedBase64 = canvas.toDataURL("image/jpeg", 0.9);
            setUserAvatar(croppedBase64);
            salvarAvatar(croppedBase64).then(() => window.dispatchEvent(new Event("storage_user_updated")));
          }
        };
        img.src = evt.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <aside
      className="fixed top-0 left-0 h-screen w-[260px] border-r flex flex-col z-30 hide-mobile transition-all"
      style={{
        background: "var(--bg-sidebar)",
        borderColor: "var(--border)",
      }}
    >
      {/* Logo vetorial oficial Meu Assessor */}
      <div
        className="px-5 h-[76px] flex items-center justify-between border-b relative overflow-hidden"
        style={{ borderColor: "var(--border)" }}
      >
        <Link
          href="/"
          className="relative w-[158px] h-[52px] flex items-center rounded-xl px-2 transition-colors"
          title="Meu Assessor"
        >
          <Image
            src="/logo-header.svg"
            alt="Meu Assessor"
            width={142}
            height={42}
            className="object-contain object-left transition-all"
            priority
          />
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = item.href === "/"
            ? pathname === "/"
            : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-link ${isActive ? "active" : ""}`}
            >
              <Icon className="w-[16px] h-[16px]" strokeWidth={isActive ? 2.4 : 1.8} />
              <span className="tracking-wider uppercase font-mono text-[11px] font-bold">{item.label}</span>
              {item.href === "/inbox" && inboxCount > 0 && (
                <span
                  className="ml-auto text-[10px] font-mono font-bold py-0.5 px-2 rounded-full transition-all"
                  style={{
                    background: "var(--accent)",
                    color: "var(--accent-on)",
                  }}
                >
                  {inboxCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t space-y-2" style={{ borderColor: "var(--border)" }}>
        <Link href="/config" className={`sidebar-link ${pathname === "/config" ? "active" : ""}`}>
          <Settings className="w-[16px] h-[16px]" strokeWidth={1.8} />
          <span className="tracking-widest uppercase font-mono text-[11px] font-bold">Configurações</span>
        </Link>

        {/* User avatar com redimensionador de foto */}
        <div className="mt-3 mx-1 p-3 rounded-xl border border-dashed border-border bg-card flex items-center gap-3 shadow-xs">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="relative group w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 cursor-pointer border border-border hover:border-accent transition-all shadow-xs"
            title="Clique para escolher e redimensionar foto do seu computador"
          >
            {userAvatar ? (
              <img src={userAvatar} alt="Foto de perfil" className="w-full h-full object-cover" />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center text-xs font-bold"
                style={{
                  background: "var(--accent-gradient)",
                  color: "var(--accent-on)",
                }}
              >
                {nomeUsuario.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Camera className="w-3.5 h-3.5 text-white" />
            </div>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse flex-shrink-0" />
              <p className="text-xs font-bold truncate text-primary">{sessao?.user?.name || nomeUsuario}</p>
            </div>
            <p className="text-[10px] font-mono text-muted truncate">{sessao?.user?.email || "Editor / Producer"}</p>
          </div>

          <button
            type="button"
            onClick={() => sairDaConta()}
            className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger-subtle transition-colors cursor-pointer flex-shrink-0"
            title="Sair da conta"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
