'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

type LinhaRanking = {
  profile_id: string;
  nome_completo: string;
  posicao: string | null;
  treinos_extras: number;
  carga_extras: number;
  treinos_campo: number;
  jogos: number;
  total_atividades: number;
  pontuacao: number;
};

export default function RankingPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [ranking, setRanking] = useState<LinhaRanking[]>([]);
  const [criterio, setCriterio] = useState<'atividades' | 'pontos'>('atividades');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function carregar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data } = await supabase
        .from('ranking_atividades_atletas')
        .select('*');

      setRanking((data as LinhaRanking[]) || []);
      setCarregando(false);
    }
    carregar();
  }, [router]);

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando ranking...
      </div>
    );
  }

  const rankingOrdenado = [...ranking].sort((a, b) => {
    if (criterio === 'pontos') {
      if (b.pontuacao !== a.pontuacao) return b.pontuacao - a.pontuacao;
      return b.total_atividades - a.total_atividades;
    }
    if (b.total_atividades !== a.total_atividades) return b.total_atividades - a.total_atividades;
    return b.pontuacao - a.pontuacao;
  });

  const mesAtualLabel = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] pb-24">
      {/* CABEÇALHO SUPERIOR ESCURO DO CLUBE */}
      <header className="bg-[#061F33] text-white px-4 py-3.5 shadow-sm sticky top-0 z-30">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <EscudoJoaca className="w-8 h-9 shrink-0" />
            <div>
              <p className="text-sm font-extrabold tracking-wide leading-none uppercase">
                JOACA RUGBY CLUBE
              </p>
              <p className="text-[11px] text-[#93CEEB] mt-0.5">
                Florianópolis • SC
              </p>
            </div>
          </Link>

          <Link
            href="/"
            className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-xl transition"
          >
            ← Início
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            🏆 Ranking de Consistência — {mesAtualLabel}
          </h1>
          <p className="text-xs text-slate-500">
            Treinos de Rugby + Academia/Extras + Jogos Oficiais do Elenco
          </p>
        </div>

        {/* Alternador de Critério */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCriterio('atividades')}
              className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition ${
                criterio === 'atividades'
                  ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              🔥 Total de Atividades (1 por treino)
            </button>
            <button
              onClick={() => setCriterio('pontos')}
              className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition ${
                criterio === 'pontos'
                  ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              ⭐ Pontuação Ponderada
            </button>
          </div>

          <p className="text-[11px] text-slate-500">
            {criterio === 'atividades'
              ? 'Cada treino de campo, treino extra ou jogo vale 1 atividade.'
              : 'Jogo = 3 pts • Treino de Rugby = 2 pts • Treino Extra = 1 pt.'}
          </p>
        </div>

        {/* Pódio Top 3 */}
        {rankingOrdenado.length > 0 && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {rankingOrdenado.slice(0, 3).map((atleta, index) => {
              const medalhas = ['🥇 1º Lugar', '🥈 2º Lugar', '🥉 3º Lugar'];
              const valorPrincipal =
                criterio === 'atividades' ? atleta.total_atividades : atleta.pontuacao;
              const unidade = criterio === 'atividades' ? 'atividades' : 'pts';

              return (
                <div
                  key={atleta.profile_id}
                  className={`rounded-2xl p-4 border text-center space-y-1.5 shadow-sm ${
                    index === 0
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-white border-slate-200/70'
                  }`}
                >
                  <span className="text-xs font-extrabold uppercase text-amber-600">
                    {medalhas[index]}
                  </span>
                  <p className="text-base font-extrabold text-[#0A253A] truncate">
                    {atleta.nome_completo}
                  </p>
                  <p className="text-xs text-slate-500">{atleta.posicao || 'Atleta Joaca'}</p>
                  <p className="text-2xl font-extrabold text-[#0E6BA8] pt-1">
                    {valorPrincipal}{' '}
                    <span className="text-xs font-semibold text-slate-500">{unidade}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    🏉 {atleta.treinos_campo} • 💪 {atleta.treinos_extras} • 🏆 {atleta.jogos}
                  </p>
                </div>
              );
            })}
          </section>
        )}

        {/* Tabela Completa */}
        <section className="bg-white border border-slate-200/70 rounded-2xl overflow-hidden shadow-sm">
          <div className="divide-y divide-slate-100">
            {rankingOrdenado.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Nenhuma atividade registrada neste mês ainda.
              </p>
            ) : (
              rankingOrdenado.map((atleta, idx) => {
                const isMe = atleta.profile_id === userId;
                const valorPrincipal =
                  criterio === 'atividades' ? atleta.total_atividades : atleta.pontuacao;

                return (
                  <div
                    key={atleta.profile_id}
                    className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                      isMe ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-extrabold ${
                          isMe
                            ? 'bg-[#061F33] border-[#061F33] text-white'
                            : 'bg-slate-100 border-slate-200 text-[#0A253A]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-[#0A253A]">
                          {atleta.nome_completo}{' '}
                          {isMe && (
                            <span className="text-[10px] bg-[#F59E0B] text-[#0A253A] font-extrabold px-2 py-0.5 rounded-full ml-1">
                              Você
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          🏉 {atleta.treinos_campo} rugby • 💪 {atleta.treinos_extras} extras • 🏆{' '}
                          {atleta.jogos} jogos
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-[#0A253A]">
                        {valorPrincipal}{' '}
                        <span className="text-xs font-medium text-slate-500">
                          {criterio === 'atividades' ? 'ativ.' : 'pts'}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA */}
      <nav className="fixed bottom-0 inset-x-0 bg-[#061F33] text-white border-t border-white/10 z-40">
        <div className="max-w-2xl mx-auto grid grid-cols-5 py-2 text-center">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🏠</span>
            <span className="text-[10px] font-medium">Início</span>
          </Link>

          <Link
            href="/calendario"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">📅</span>
            <span className="text-[10px] font-medium">Calendário</span>
          </Link>

          <Link
            href="/ranking"
            className="flex flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="text-base leading-none">📊</span>
            <span className="text-[10px] font-bold">Ranking</span>
          </Link>

          <Link
            href="/meu-perfil"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🏋️</span>
            <span className="text-[10px] font-medium">PRs</span>
          </Link>

          <Link
            href="/lesoes"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🩹</span>
            <span className="text-[10px] font-medium">Lesões</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}