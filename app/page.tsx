'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type TreinoExtra = {
  id: string;
  data_treino: string;
  modalidade: string;
  duracao_minutos: number;
  pse: number;
  carga_interna: number | null;
  observacoes: string | null;
};

type ProgressoAtleta = {
  treinos_extras: number;
  carga_extras: number;
  treinos_campo: number;
  jogos: number;
  total_atividades: number;
  pontuacao: number;
};

export default function HomePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [nome, setNome] = useState('Atleta');
  const [role, setRole] = useState('atleta');
  const [carregando, setCarregando] = useState(true);

  // Gamificação / Progresso
  const [progresso, setProgresso] = useState<ProgressoAtleta>({
    treinos_extras: 0,
    carga_extras: 0,
    treinos_campo: 0,
    jogos: 0,
    total_atividades: 0,
    pontuacao: 0,
  });
  const [posicaoRanking, setPosicaoRanking] = useState<number | null>(null);
  const [totalAtletasRanking, setTotalAtletasRanking] = useState<number>(0);

  // Formulário de treino extra
  const [modalidade, setModalidade] = useState('Academia / Musculação');
  const [duracao, setDuracao] = useState(60);
  const [pse, setPse] = useState(7);
  const [observacoes, setObservacoes] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ultimosTreinos, setUltimosTreinos] = useState<TreinoExtra[]>([]);

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);
  const metaMensal = 16; // Meta sugerida: ~4 atividades por semana no mês

  useEffect(() => {
    async function carregar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data: perfil } = await supabase
        .from('profiles')
        .select('nome_completo, role')
        .eq('id', user.id)
        .maybeSingle();

      if (perfil?.nome_completo) setNome(perfil.nome_completo);
      if (perfil?.role) setRole(perfil.role);

      await Promise.all([
        carregarTreinosExtras(user.id),
        carregarProgressoERanking(user.id),
      ]);

      setCarregando(false);
    }
    carregar();
  }, [router]);

  async function carregarTreinosExtras(uid: string) {
    const { data } = await supabase
      .from('treinos_extras')
      .select('*')
      .eq('atleta_id', uid)
      .order('data_treino', { ascending: false })
      .limit(5);

    setUltimosTreinos((data as TreinoExtra[]) || []);
  }

  async function carregarProgressoERanking(uid: string) {
    const { data: listaRanking } = await supabase
      .from('ranking_atividades_atletas')
      .select('*')
      .order('total_atividades', { ascending: false })
      .order('pontuacao', { ascending: false });

    if (listaRanking && listaRanking.length > 0) {
      setTotalAtletasRanking(listaRanking.length);
      const idx = listaRanking.findIndex((item: any) => item.profile_id === uid);
      if (idx !== -1) {
        setPosicaoRanking(idx + 1);
        const meu = listaRanking[idx];
        setProgresso({
          treinos_extras: Number(meu.treinos_extras || 0),
          carga_extras: Number(meu.carga_extras || 0),
          treinos_campo: Number(meu.treinos_campo || 0),
          jogos: Number(meu.jogos || 0),
          total_atividades: Number(meu.total_atividades || 0),
          pontuacao: Number(meu.pontuacao || 0),
        });
      }
    }
  }

  async function salvarTreinoExtra(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSalvando(true);
    setErro('');

    const hojeLocal = new Date().toISOString().slice(0, 10);
    const carga = Number(duracao) * Number(pse);

    const { error } = await supabase.from('treinos_extras').insert({
      atleta_id: userId,
      data_treino: hojeLocal,
      modalidade,
      duracao_minutos: Number(duracao),
      pse: Number(pse),
      carga_interna: carga,
      observacoes: observacoes.trim() || null,
    });

    if (error) {
      setErro('Erro ao registrar treino: ' + error.message);
    } else {
      setObservacoes('');
      setAviso('Treino registrado! Seu progresso e posição no ranking foram atualizados.');
      setTimeout(() => setAviso(''), 4000);
      await Promise.all([
        carregarTreinosExtras(userId),
        carregarProgressoERanking(userId),
      ]);
    }
    setSalvando(false);
  }

  async function sair() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando painel...</div>;
  }

  const percentualMeta = Math.min(
    100,
    Math.round((progresso.total_atividades / metaMensal) * 100)
  );

  // Conquistas desbloqueadas no mês
  const conquistas = [
    {
      icone: '🏉',
      titulo: 'Presença de Campo',
      desc: '4+ treinos de rugby no mês',
      ativa: progresso.treinos_campo >= 4,
    },
    {
      icone: '💪',
      titulo: 'Tanque de Guerra',
      desc: '6+ treinos extras no mês',
      ativa: progresso.treinos_extras >= 6,
    },
    {
      icone: '🏆',
      titulo: 'Em Campo pelo Manto',
      desc: '1+ jogo oficial no mês',
      ativa: progresso.jogos >= 1,
    },
    {
      icone: '🔥',
      titulo: 'Meta Batida',
      desc: `${metaMensal}+ atividades no mês`,
      ativa: progresso.total_atividades >= metaMensal,
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Cabeçalho e Menu */}
        <header className="space-y-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">Olá, {nome}</h1>
            <p className="text-xs text-zinc-400">Joaca Rugby • Alto Rendimento PIE</p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            <Link
              href="/calendario"
              className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
            >
              📅 Calendário
            </Link>
            <Link
              href="/ranking"
              className="text-xs sm:text-sm bg-amber-600 font-semibold px-3 py-1.5 rounded-lg transition"
            >
              🏆 Ranking
            </Link>
            <Link
              href="/lesoes"
              className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
            >
              🩹 Lesões
            </Link>

            {isStaff && (
              <>
                <Link
                  href="/turmas"
                  className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
                >
                  📋 Turmas
                </Link>
                <Link
                  href="/escalacao"
                  className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
                >
                  🏉 Escalação
                </Link>
                <Link
                  href="/painel-tecnico"
                  className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
                >
                  🩺 Painel Técnico
                </Link>
                <Link
                  href="/relatorios"
                  className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
                >
                  📊 Relatórios
                </Link>
              </>
            )}

            <button
              onClick={sair}
              className="text-xs text-zinc-400 hover:text-white px-2.5 py-1.5 ml-auto"
            >
              Sair
            </button>
          </nav>
        </header>

        {erro && (
          <p className="text-sm text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-3">
            {erro}
          </p>
        )}
        {aviso && (
          <p className="text-sm text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg p-3">
            {aviso}
          </p>
        )}

        {/* SEÇÃO GAMIFICADA: MEU PROGRESSO NO MÊS (ESTILO GYMRATS) */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">Meu Progresso no Mês</h2>
              <p className="text-xs text-zinc-400">
                Soma de treinos de rugby confirmados, treinos extras e jogos
              </p>
            </div>

            {posicaoRanking !== null && (
              <Link
                href="/ranking"
                className="text-xs font-bold px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 transition"
              >
                🏆 #{posicaoRanking} de {totalAtletasRanking} no Elenco
              </Link>
            )}
          </div>

          {/* 4 Cards de Números */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-zinc-800/60 border border-zinc-700/60 rounded-xl p-3 text-center">
              <p className="text-[11px] text-zinc-400 uppercase font-semibold">🏉 Treinos Rugby</p>
              <p className="text-2xl font-bold text-emerald-400 mt-1">
                {progresso.treinos_campo}
              </p>
            </div>

            <div className="bg-zinc-800/60 border border-zinc-700/60 rounded-xl p-3 text-center">
              <p className="text-[11px] text-zinc-400 uppercase font-semibold">💪 Treinos Extras</p>
              <p className="text-2xl font-bold text-white mt-1">
                {progresso.treinos_extras}
              </p>
            </div>

            <div className="bg-zinc-800/60 border border-zinc-700/60 rounded-xl p-3 text-center">
              <p className="text-[11px] text-zinc-400 uppercase font-semibold">🏆 Jogos</p>
              <p className="text-2xl font-bold text-amber-400 mt-1">
                {progresso.jogos}
              </p>
            </div>

            <div className="bg-zinc-800/60 border border-zinc-700/60 rounded-xl p-3 text-center">
              <p className="text-[11px] text-zinc-400 uppercase font-semibold">🔥 Total Geral</p>
              <p className="text-2xl font-bold text-emerald-300 mt-1">
                {progresso.total_atividades}
              </p>
            </div>
          </div>

          {/* Barra de Meta Mensal */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-300 font-medium">
                Meta Mensal de Consistência ({progresso.total_atividades}/{metaMensal} atividades)
              </span>
              <span className="font-bold text-emerald-400">{percentualMeta}%</span>
            </div>
            <div className="w-full h-3 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700/60">
              <div
                className="h-full bg-amber-600 transition-all duration-500"
                style={{ width: `${percentualMeta}%` }}
              />
            </div>
          </div>

          {/* Conquistas / Medalhas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {conquistas.map((c) => (
              <div
                key={c.titulo}
                className={`rounded-xl p-2.5 border text-left transition ${
                  c.ativa
                    ? 'bg-emerald-600/20 border-emerald-500/50 opacity-100'
                    : 'bg-zinc-950/40 border-zinc-800 opacity-45'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-base">{c.icone}</span>
                  <span className="text-[11px] font-bold text-white leading-tight">
                    {c.titulo}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400 mt-1">{c.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Formulário: Registrar Treino Extra / Academia */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold">Registrar Treino Extra / Academia</h2>

          <form onSubmit={salvarTreinoExtra} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Atividade</label>
                <select
                  value={modalidade}
                  onChange={(e) => setModalidade(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                >
                  <option value="Academia / Musculação">Academia / Musculação</option>
                  <option value="Corrida / Condicionamento">Corrida / Condicionamento</option>
                  <option value="Funcional / Cross">Funcional / Cross</option>
                  <option value="Mobilidade / Prevenção">Mobilidade / Prevenção</option>
                  <option value="Outro Esporte">Outro Esporte</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Duração (minutos)</label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(Number(e.target.value))}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Esforço / PSE (1 a 10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={pse}
                  onChange={(e) => setPse(Number(e.target.value))}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Observações (opcional)</label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Treino de força inferiores, 5km na Beira-Mar..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg text-sm transition"
            >
              {salvando ? 'Salvando...' : 'Salvar Treino'}
            </button>
          </form>
        </section>

        {/* Últimos treinos registrados */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold">Meus Últimos Treinos Extras</h2>

          {ultimosTreinos.length === 0 ? (
            <p className="text-xs text-zinc-400">Nenhum treino extra registrado ainda.</p>
          ) : (
            <div className="space-y-2">
              {ultimosTreinos.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between bg-zinc-800/50 border border-zinc-700/60 rounded-xl p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-emerald-400">
                      {t.modalidade}{' '}
                      <span className="text-xs font-normal text-zinc-400">
                        ({t.data_treino})
                      </span>
                    </p>
                    {t.observacoes && (
                      <p className="text-xs text-zinc-400 mt-0.5">{t.observacoes}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">{t.duracao_minutos} min</p>
                    <p className="text-[11px] text-zinc-400">
                      PSE {t.pse} • Carga {t.carga_interna ?? t.duracao_minutos * t.pse}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}