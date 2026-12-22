'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type TreinoExtra = {
  id: string;
  atleta_id: string;
  data_treino: string;
  modalidade: string;
  duracao_minutos: number;
  pse: number;
  carga_interna: number | null;
  observacoes: string | null;
  criado_em?: string;
};

type ReacaoTreino = {
  id: string;
  treino_id: string;
  usuario_id: string;
  tipo_reacao: string;
};

type PerfilResumo = {
  id: string;
  nome_completo: string;
  posicao: string | null;
};

type ProgressoAtleta = {
  treinos_extras: number;
  carga_extras: number;
  treinos_campo: number;
  jogos: number;
  total_atividades: number;
  pontuacao: number;
};

const REACOES_OPCOES = [
  { tipo: 'rugby', icone: '🏉', label: 'Boa!' },
  { tipo: 'fogo', icone: '🔥', label: 'Brabo' },
  { tipo: 'forca', icone: '💪', label: 'Monstro' },
];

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
// Próximo Evento & RSVP Rápido
  const [proximoEvento, setProximoEvento] = useState<{
    id: string;
    titulo: string;
    tipo: string;
    data_evento: string;
    horario: string | null;
    local: string | null;
  } | null>(null);
  const [statusRsvp, setStatusRsvp] = useState<string | null>(null);
  const [salvandoRsvp, setSalvandoRsvp] = useState(false);
  // Formulário de treino extra
  const [modalidade, setModalidade] = useState('Academia / Musculação');
  const [duracao, setDuracao] = useState('60');
  const [pse, setPse] = useState(7);
  const [observacoes, setObservacoes] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Feed Social do Elenco
  const [feedTreinos, setFeedTreinos] = useState<TreinoExtra[]>([]);
  const [perfisMap, setPerfisMap] = useState<Record<string, PerfilResumo>>({});
  const [reacoes, setReacoes] = useState<ReacaoTreino[]>([]);

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);
  const metaMensal = 16;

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
        carregarPerfis(),
        carregarFeedEReacoes(),
        carregarProgressoERanking(user.id),
      ]);

      setCarregando(false);
    }
    carregar();
  }, [router]);

  async function carregarPerfis() {
    const { data } = await supabase
      .from('profiles')
      .select('id, nome_completo, posicao');

    if (data) {
      const mapa: Record<string, PerfilResumo> = {};
      (data as PerfilResumo[]).forEach((p) => {
        mapa[p.id] = p;
      });
      setPerfisMap(mapa);
    }
  }

  async function carregarFeedEReacoes() {
    const { data: treinosData } = await supabase
      .from('treinos_extras')
      .select('*')
      .order('data_treino', { ascending: false })
      .order('criado_em', { ascending: false })
      .limit(15);

    const lista = (treinosData as TreinoExtra[]) || [];
    setFeedTreinos(lista);

    if (lista.length > 0) {
      const { data: reacoesData } = await supabase
        .from('treinos_reacoes')
        .select('id, treino_id, usuario_id, tipo_reacao')
        .in(
          'treino_id',
          lista.map((t) => t.id)
        );
      setReacoes((reacoesData as ReacaoTreino[]) || []);
    } else {
      setReacoes([]);
    }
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

  async function alternarReacao(treinoId: string, tipo: string) {
    if (!userId) return;

    const existente = reacoes.find(
      (r) => r.treino_id === treinoId && r.usuario_id === userId
    );

    if (existente && existente.tipo_reacao === tipo) {
      // Remove a reação se clicar na mesma
      setReacoes((prev) => prev.filter((r) => r.id !== existente.id));
      await supabase.from('treinos_reacoes').delete().eq('id', existente.id);
    } else {
      // Insere ou atualiza a reação
      const { data } = await supabase
        .from('treinos_reacoes')
        .upsert(
          {
            treino_id: treinoId,
            usuario_id: userId,
            tipo_reacao: tipo,
          },
          { onConflict: 'treino_id,usuario_id' }
        )
        .select('id, treino_id, usuario_id, tipo_reacao')
        .single();

      if (data) {
        setReacoes((prev) => [
          ...prev.filter((r) => !(r.treino_id === treinoId && r.usuario_id === userId)),
          data as ReacaoTreino,
        ]);
      }
    }
  }
async function responderProximoEvento(novoStatus: 'confirmado' | 'ausente') {
    if (!userId || !proximoEvento) return;
    setSalvandoRsvp(true);

    const { error } = await supabase
      .from('presencas')
      .upsert(
        {
          evento_id: proximoEvento.id,
          atleta_id: userId,
          status: novoStatus,
        },
        { onConflict: 'evento_id,atleta_id' }
      );

    if (error) {
      setErro('Erro ao confirmar presença: ' + error.message);
    } else {
      setStatusRsvp(novoStatus);
      setAviso(
        novoStatus === 'confirmado'
          ? `Presença confirmada em: ${proximoEvento.titulo}!`
          : `Ausência registrada em: ${proximoEvento.titulo}.`
      );
      setTimeout(() => setAviso(''), 3500);
      await carregarProgressoERanking(userId);
    }
    setSalvandoRsvp(false);
  }
async function salvarTreinoExtra(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSalvando(true);
    setErro('');

    const hojeLocal = new Date().toISOString().slice(0, 10);

    const { error } = await supabase.from('treinos_extras').insert({
      atleta_id: userId,
      data_treino: hojeLocal,
      modalidade,
      duracao_minutos: Number(duracao) || 60,
      pse: Number(pse),
      observacoes: observacoes.trim() || null,
    });

    if (error) {
      setErro('Erro ao registrar treino: ' + error.message);
    } else {
      setObservacoes('');
      setAviso('Treino publicado no mural do elenco! Seu ranking foi atualizado.');
      setTimeout(() => setAviso(''), 4000);
      await Promise.all([
        carregarFeedEReacoes(),
        carregarProgressoERanking(userId),
      ]);
    }
    setSalvando(false);
  }
async function excluirTreinoExtra(treinoId: string) {
    if (!userId || !confirm('Deseja apagar este treino do mural?')) return;
    const { error } = await supabase
      .from('treinos_extras')
      .delete()
      .eq('id', treinoId);

    if (error) {
      setErro('Erro ao excluir treino: ' + error.message);
    } else {
      setAviso('Treino removido do mural.');
      setTimeout(() => setAviso(''), 3000);
      await Promise.all([
        carregarFeedEReacoes(),
        carregarProgressoERanking(userId),
      ]);
    }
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
            <Link
              href="/meu-perfil"
              className="text-xs sm:text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg transition"
            >
              🏋️ Meus PRs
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
                  href="/painel"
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
{/* CARD DO PRÓXIMO EVENTO & RSVP EM 1 TOQUE */}
        {proximoEvento && (
          <section className="bg-gradient-to-r from-[#011c2e] to-[#063856] border border-[#0B5A86] rounded-2xl p-4 sm:p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {proximoEvento.tipo === 'jogo' ? '🏆 Próximo Jogo' : '🏉 Próximo Treino'}
                  </span>
                  <span className="text-xs font-semibold text-[#93CEEB]">
                    {new Date(proximoEvento.data_evento + 'T12:00:00').toLocaleDateString('pt-BR', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                    {proximoEvento.horario ? ` • ${proximoEvento.horario.slice(0, 5)}` : ''}
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                  {proximoEvento.titulo}
                </h2>

                {proximoEvento.local && (
                  <p className="text-xs text-zinc-300">📍 {proximoEvento.local}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={salvandoRsvp}
                  onClick={() => responderProximoEvento('confirmado')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    statusRsvp === 'confirmado' || statusRsvp === 'presente'
                      ? 'bg-emerald-500 text-zinc-950 shadow-md ring-2 ring-emerald-300'
                      : 'bg-zinc-900/80 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  ✓ {statusRsvp === 'confirmado' || statusRsvp === 'presente' ? 'Confirmado' : 'Eu Vou'}
                </button>

                <button
                  type="button"
                  disabled={salvandoRsvp}
                  onClick={() => responderProximoEvento('ausente')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    statusRsvp === 'ausente'
                      ? 'bg-red-500 text-white shadow-md ring-2 ring-red-300'
                      : 'bg-zinc-900/80 hover:bg-red-600/30 text-zinc-300 border border-zinc-700'
                  }`}
                >
                  ✕ {statusRsvp === 'ausente' ? 'Ausente' : 'Não Vou'}
                </button>
              </div>
            </div>
          </section>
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
                  type="text"
                  inputMode="numeric"
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(e.target.value.replace(/\D/g, ''))}
                  placeholder="60"
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Esforço / PSE: <strong className="text-white">{pse}/10</strong>
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((nota) => {
                    const ativo = pse === nota;
                    return (
                      <button
                        key={nota}
                        type="button"
                        onClick={() => setPse(nota)}
                        className={`py-2 rounded-lg text-xs font-bold transition ${
                          ativo
                            ? nota >= 8
                              ? 'bg-red-500 text-white ring-2 ring-red-300'
                              : nota >= 5
                              ? 'bg-amber-500 text-zinc-950 ring-2 ring-amber-200'
                              : 'bg-emerald-500 text-zinc-950 ring-2 ring-emerald-200'
                            : 'bg-zinc-800 text-zinc-300 border border-zinc-700 hover:border-zinc-500'
                        }`}
                      >
                        {nota}
                      </button>
                    );
                  })}
                </div>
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
              {salvando ? 'Salvando...' : 'Publicar Treino no Mural'}
            </button>
          </form>
        </section>

        {/* FEED SOCIAL DO ELENCO & HIGH-FIVES (ESTILO GYMRATS) */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">
                🔥 Mural do Elenco & High-Fives
              </h2>
              <p className="text-xs text-zinc-400">
                Acompanhe os treinos extras do time e mande incentivo aos companheiros
              </p>
            </div>
            <Link
              href="/ranking"
              className="text-xs text-amber-400 hover:underline font-semibold"
            >
              Ver Ranking →
            </Link>
          </div>

          {feedTreinos.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Nenhum treino publicado no mural ainda. Seja o primeiro a registrar!
            </p>
          ) : (
            <div className="space-y-3">
              {feedTreinos.map((t) => {
                const autor = perfisMap[t.atleta_id];
                const isMeu = t.atleta_id === userId;
                const reacoesDoTreino = reacoes.filter((r) => r.treino_id === t.id);
                const minhaReacao = reacoesDoTreino.find((r) => r.usuario_id === userId);
                const dataFormatada = new Date(
                  t.data_treino + 'T12:00:00'
                ).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

                return (
                  <div
                    key={t.id}
                    className={`rounded-xl p-4 border space-y-2.5 ${
                      isMeu
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-zinc-800/40 border-zinc-700/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white">
                            {autor?.nome_completo || 'Atleta Joaca'}
                          </span>
                          {autor?.posicao && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                              {autor.posicao}
                            </span>
                          )}
                          <span className="text-[11px] text-zinc-400">• {dataFormatada}</span>
                        </div>
                        <p className="text-xs font-semibold text-emerald-400 mt-1">
                          {t.modalidade}
                        </p>
                        {t.observacoes && (
                          <p className="text-xs text-zinc-300 mt-1">"{t.observacoes}"</p>
                        )}
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <div>
                          <p className="text-sm font-bold text-white">{t.duracao_minutos} min</p>
                          <p className="text-[11px] text-zinc-400">
                            PSE {t.pse} • {t.carga_interna ?? t.duracao_minutos * t.pse} UA
                          </p>
                        </div>
                        {(isMeu || isStaff) && (
                          <button
                            type="button"
                            onClick={() => excluirTreinoExtra(t.id)}
                            title="Apagar treino"
                            className="text-[11px] text-zinc-500 hover:text-red-400 transition"
                          >
                            ✕ Apagar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Barra de High-Fives / Reações */}
                    <div className="pt-2 border-t border-zinc-700/50 flex flex-wrap items-center gap-2">
                      {REACOES_OPCOES.map((op) => {
                        const qtd = reacoesDoTreino.filter(
                          (r) => r.tipo_reacao === op.tipo
                        ).length;
                        const ativo = minhaReacao?.tipo_reacao === op.tipo;

                        return (
                          <button
                            key={op.tipo}
                            type="button"
                            onClick={() => alternarReacao(t.id, op.tipo)}
                            className={`text-xs px-2.5 py-1 rounded-full border flex items-center gap-1 transition ${
                              ativo
                                ? 'bg-amber-600 border-amber-500 font-bold text-white'
                                : 'bg-zinc-900/70 border-zinc-700 text-zinc-300 hover:border-amber-500/60'
                            }`}
                          >
                            <span>{op.icone}</span>
                            <span>{op.label}</span>
                            {qtd > 0 && (
                              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-black/30 text-[10px]">
                                {qtd}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}