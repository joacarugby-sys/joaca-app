'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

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
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando ranking...</div>;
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
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">
              🏆 Ranking de Consistência — {mesAtualLabel}
            </h1>
            <p className="text-xs text-zinc-400">
              Treinos de Rugby + Academia/Extras + Jogos Oficiais do Elenco
            </p>
          </div>
          <Link
            href="/"
            className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
          >
            ← Início
          </Link>
        </header>

        {/* Alternador de Critério */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="flex gap-2">
            <button
              onClick={() => setCriterio('atividades')}
              className={`text-xs font-semibold px-3.5 py-2 rounded-lg border transition ${
                criterio === 'atividades'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              🔥 Total de Atividades (1 por treino)
            </button>
            <button
              onClick={() => setCriterio('pontos')}
              className={`text-xs font-semibold px-3.5 py-2 rounded-lg border transition ${
                criterio === 'pontos'
                  ? 'bg-amber-600 border-amber-500 font-bold'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              ⭐ Pontuação Ponderada
            </button>
          </div>

          <p className="text-[11px] text-zinc-400">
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
                  className={`rounded-2xl p-4 border text-center space-y-1.5 ${
                    index === 0
                      ? 'bg-amber-600/20 border-amber-500'
                      : 'bg-zinc-900 border-zinc-800'
                  }`}
                >
                  <span className="text-xs font-bold uppercase text-amber-400">
                    {medalhas[index]}
                  </span>
                  <p className="text-base font-bold text-white truncate">
                    {atleta.nome_completo}
                  </p>
                  <p className="text-xs text-zinc-400">{atleta.posicao || 'Atleta Joaca'}</p>
                  <p className="text-2xl font-bold text-emerald-400 pt-1">
                    {valorPrincipal}{' '}
                    <span className="text-xs font-normal text-zinc-300">{unidade}</span>
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    🏉 {atleta.treinos_campo} • 💪 {atleta.treinos_extras} • 🏆 {atleta.jogos}
                  </p>
                </div>
              );
            })}
          </section>
        )}

        {/* Tabela Completa */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="divide-y divide-zinc-800">
            {rankingOrdenado.length === 0 ? (
              <p className="p-6 text-center text-sm text-zinc-400">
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
                      isMe ? 'bg-emerald-600/20' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold">
                        #{idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-white">
                          {atleta.nome_completo}{' '}
                          {isMe && (
                            <span className="text-[10px] bg-amber-600 px-2 py-0.5 rounded-full ml-1">
                              Você
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-400">
                          🏉 {atleta.treinos_campo} rugby • 💪 {atleta.treinos_extras} extras • 🏆{' '}
                          {atleta.jogos} jogos
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-bold text-emerald-400">
                        {valorPrincipal}{' '}
                        <span className="text-xs font-normal text-zinc-400">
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
      </div>
    </div>
  );
}