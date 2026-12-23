'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../components/EscudoJoaca';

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

type AniversarianteMes = {
  id: string;
  nome_completo: string;
  dia: number;
  mes: number;
  dataFormatada: string;
  isHoje: boolean;
};

const REACOES_OPCOES = [
  { tipo: 'rugby', icone: '🏉', label: 'Boa!' },
  { tipo: 'fogo', icone: '🔥', label: 'Brabo' },
  { tipo: 'forca', icone: '💪', label: 'Monstro' },
];

export default function HomePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [alunoId, setAlunoId] = useState<string | null>(null);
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

  // Aniversariantes do Mês
  const [aniversariantesMes, setAniversariantesMes] = useState<AniversarianteMes[]>([]);
  const [balaoAniversarioAberto, setBalaoAniversarioAberto] = useState(false);

  // Próximo Evento & Justificativa Rápida
  const [proximoEvento, setProximoEvento] = useState<{
    id: string;
    titulo: string;
    tipo: string;
    data_hora: string;
    local: string | null;
  } | null>(null);
  const [justificandoProximo, setJustificandoProximo] = useState(false);
  const [motivoProximo, setMotivoProximo] = useState('');
  const [statusChamadaProximo, setStatusChamadaProximo] = useState<string | null>(null);
  const [salvandoRsvp, setSalvandoRsvp] = useState(false);

  // Formulário / Modal de Registrar Treino Extra
  const [modalTreinoAberto, setModalTreinoAberto] = useState(false);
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

      // Busca o aluno_id vinculado para justificativa rápida no próximo treino
      const { data: alunoRow } = await supabase
        .from('alunos_clube')
        .select('id')
        .eq('profile_id', user.id)
        .maybeSingle();

      const aid = alunoRow?.id || null;
      setAlunoId(aid);

      await Promise.all([
        carregarPerfis(),
        carregarFeedEReacoes(),
        carregarProgressoERanking(user.id),
        carregarProximoEvento(aid),
        carregarAniversariantesDoMes(),
      ]);

      setCarregando(false);
    }
    carregar();
  }, [router]);

  async function carregarAniversariantesDoMes() {
    const hoje = new Date();
    const mesAtual = hoje.getMonth() + 1;
    const diaAtual = hoje.getDate();

    const { data } = await supabase
      .from('alunos_clube')
      .select('id, nome_completo, data_nascimento')
      .eq('ativo', true)
      .not('data_nascimento', 'is', null);

    if (!data) return;

    const listaFiltrada: AniversarianteMes[] = data
      .map((item: any) => {
        const partes = String(item.data_nascimento).slice(0, 10).split('-');
        if (partes.length !== 3) return null;
        const mes = Number(partes[1]);
        const dia = Number(partes[2]);
        if (mes !== mesAtual) return null;

        return {
          id: item.id,
          nome_completo: item.nome_completo,
          dia,
          mes,
          dataFormatada: `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`,
          isHoje: dia === diaAtual && mes === mesAtual,
        };
      })
      .filter((x): x is AniversarianteMes => x !== null)
      .sort((a, b) => a.dia - b.dia);

    setAniversariantesMes(listaFiltrada);
  }

  async function carregarProximoEvento(aid: string | null) {
    const agoraIso = new Date().toISOString();
    const { data: prox } = await supabase
      .from('eventos')
      .select('id, titulo, tipo, data_hora, local')
      .neq('status_treino', 'cancelado')
      .gte('data_hora', agoraIso)
      .order('data_hora', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (prox) {
      setProximoEvento(prox);
      if (aid) {
        const { data: chamada } = await supabase
          .from('chamadas_treino')
          .select('status, justificativa')
          .eq('evento_id', prox.id)
          .eq('aluno_id', aid)
          .maybeSingle();

        if (chamada) {
          setStatusChamadaProximo(chamada.status);
          if (chamada.justificativa) setMotivoProximo(chamada.justificativa);
        }
      }
    }
  }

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
      setReacoes((prev) => prev.filter((r) => r.id !== existente.id));
      await supabase.from('treinos_reacoes').delete().eq('id', existente.id);
    } else {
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

  async function salvarJustificativaProximoEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !proximoEvento) return;
    if (!alunoId) {
      setErro('Peça ao treinador para vincular seu cadastro em Turmas.');
      return;
    }

    setSalvandoRsvp(true);
    setErro('');

    const { error } = await supabase.from('chamadas_treino').upsert(
      {
        evento_id: proximoEvento.id,
        aluno_id: alunoId,
        status: 'justificado',
        origem: 'atleta',
        validado_professor: true,
        is_tardio: false,
        justificativa: motivoProximo.trim() || null,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'evento_id,aluno_id' }
    );

    if (error) {
      setErro('Erro ao registrar justificativa: ' + error.message);
    } else {
      setStatusChamadaProximo('justificado');
      setJustificandoProximo(false);
      setAviso('Justificativa de ausência registrada!');
      setTimeout(() => setAviso(''), 3500);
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
      setModalTreinoAberto(false);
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
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando painel...
      </div>
    );
  }

  const primeiroNome = nome.split(' ')[0];
  const iniciais = nome
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const mesAtualLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });
  const mesCapitalizado =
    mesAtualLabel.charAt(0).toUpperCase() + mesAtualLabel.slice(1);

  const percentualMeta = Math.min(
    100,
    Math.round((progresso.total_atividades / metaMensal) * 100)
  );

  const conquistas = [
    {
      titulo: 'Presença de Campo',
      atual: progresso.treinos_campo,
      meta: 4,
      sufixo: 'treinos de rugby',
    },
    {
      titulo: 'Tanque de Guerra',
      atual: progresso.treinos_extras,
      meta: 6,
      sufixo: 'treinos extras',
    },
    {
      titulo: 'Em Campo pelo Manto',
      atual: progresso.jogos,
      meta: 1,
      sufixo: 'jogo oficial',
    },
  ];

  const temAniversarianteHoje = aniversariantesMes.some((a) => a.isHoje);

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] pb-24">
      {/* CABEÇALHO SUPERIOR ESCURO DO CLUBE */}
      <header className="bg-[#061F33] text-white px-4 py-3.5 shadow-sm sticky top-0 z-30">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <EscudoJoaca className="w-8 h-9 shrink-0" />
            <div>
              <p className="text-sm font-extrabold tracking-wide leading-none uppercase">
                JOACA RUGBY CLUBE
              </p>
              <p className="text-[11px] text-[#93CEEB] mt-0.5">
                Florianópolis • SC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-block text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0B5A86]/40 text-[#93CEEB] border border-[#93CEEB]/30 font-semibold">
              App do Jogador & Staff
            </span>
            <Link
              href="/meu-perfil"
              title="Meu Perfil e Dados"
              className="w-9 h-9 rounded-full border border-white/30 bg-[#0B3554] flex items-center justify-center text-xs font-bold text-white hover:border-amber-400 transition"
            >
              {iniciais || 'JR'}
            </Link>
            <button
              onClick={sair}
              className="text-[11px] text-zinc-300 hover:text-white px-2 py-1"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* CONTEÚDO PRINCIPAL EM FUNDO CLARO */}
      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        {/* Saudação */}
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A253A] tracking-tight">
            Olá, {primeiroNome}
          </h1>
        </div>

        {/* Menu rápido da Comissão Técnica (aparece apenas para staff) */}
        {isStaff && (
          <div className="flex flex-wrap gap-2 bg-white border border-slate-200/80 rounded-2xl p-3 shadow-sm">
            <span className="text-[11px] font-bold uppercase text-slate-400 w-full">
              Acesso Comissão Técnica
            </span>
            <Link
              href="/turmas"
              className="text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#0A253A] px-3 py-1.5 rounded-lg transition"
            >
              📋 Turmas & Chamada
            </Link>
            <Link
              href="/escalacao"
              className="text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#0A253A] px-3 py-1.5 rounded-lg transition"
            >
              🏉 Escalação & Viagem
            </Link>
            <Link
              href="/painel"
              className="text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#0A253A] px-3 py-1.5 rounded-lg transition"
            >
              🩺 Painel Técnico
            </Link>
            <Link
              href="/relatorios"
              className="text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#0A253A] px-3 py-1.5 rounded-lg transition"
            >
              📊 Relatórios
            </Link>
          </div>
        )}

        {erro && (
          <p className="text-xs text-red-700 bg-red-100 border border-red-300 rounded-xl p-3 font-medium">
            {erro}
          </p>
        )}
        {aviso && (
          <p className="text-xs text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-xl p-3 font-medium">
            {aviso}
          </p>
        )}

        {/* CARD 1: PRÓXIMO TREINO / EVENTO */}
        {proximoEvento && (
          <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/70 space-y-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {proximoEvento.tipo === 'jogo' ? 'Próximo jogo' : 'Próximo treino'}
              </p>
              <h2 className="text-lg font-extrabold text-[#0A253A] mt-0.5">
                {proximoEvento.titulo}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {new Date(proximoEvento.data_hora).toLocaleDateString('pt-BR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                })}
                {', '}
                {new Date(proximoEvento.data_hora).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {proximoEvento.local ? ` • ${proximoEvento.local}` : ''}
              </p>
            </div>

            {statusChamadaProximo === 'justificado' && !justificandoProximo && (
              <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                📝 Ausência justificada{motivoProximo ? `: ${motivoProximo}` : ''}
              </p>
            )}

            <div>
              <button
                type="button"
                onClick={() => setJustificandoProximo(!justificandoProximo)}
                className="text-xs font-bold text-[#0A253A] bg-white hover:bg-slate-50 border border-slate-300 px-4 py-2 rounded-lg transition"
              >
                {statusChamadaProximo === 'justificado'
                  ? 'Editar justificativa'
                  : 'Justificar ausência'}
              </button>
            </div>

            {justificandoProximo && (
              <form
                onSubmit={salvarJustificativaProximoEvento}
                className="pt-2 flex gap-2"
              >
                <input
                  type="text"
                  required
                  value={motivoProximo}
                  onChange={(e) => setMotivoProximo(e.target.value)}
                  placeholder="Motivo (trabalho, aula, fisioterapia...)"
                  className="flex-1 rounded-lg bg-slate-50 border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <button
                  type="submit"
                  disabled={salvandoRsvp}
                  className="bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-3.5 py-2 rounded-lg"
                >
                  {salvandoRsvp ? '...' : 'Enviar'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* BOTÃO PRINCIPAL LARANJA: + REGISTRAR TREINO */}
        <button
          type="button"
          onClick={() => setModalTreinoAberto(!modalTreinoAberto)}
          className="w-full bg-[#F59E0B] hover:bg-[#D97706] active:scale-[0.99] text-[#0A253A] font-extrabold text-sm py-3.5 rounded-2xl shadow-sm transition flex items-center justify-center gap-1.5"
        >
          <span>{modalTreinoAberto ? '✕ Fechar formulário' : '+ Registrar treino'}</span>
        </button>

        {/* FORMULÁRIO EXPANSÍVEL: REGISTRAR TREINO EXTRA */}
        {modalTreinoAberto && (
          <section className="bg-white rounded-2xl p-5 shadow-md border border-amber-300 space-y-4">
            <h2 className="text-sm font-extrabold text-[#0A253A]">
              Registrar Treino Extra / Academia
            </h2>

            <form onSubmit={salvarTreinoExtra} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Atividade
                </label>
                <select
                  value={modalidade}
                  onChange={(e) => setModalidade(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                >
                  <option value="Academia / Musculação">Academia / Musculação</option>
                  <option value="Corrida / Condicionamento">Corrida / Condicionamento</option>
                  <option value="Funcional / Cross">Funcional / Cross</option>
                  <option value="Mobilidade / Prevenção">Mobilidade / Prevenção</option>
                  <option value="Outro Esporte">Outro Esporte</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Duração (minutos)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(e.target.value.replace(/\D/g, ''))}
                  placeholder="60"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Esforço / PSE: <strong className="text-[#0A253A]">{pse}/10</strong>
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((nota) => {
                    const ativo = pse === nota;
                    return (
                      <button
                        key={nota}
                        type="button"
                        onClick={() => setPse(nota)}
                        className={`py-2 rounded-xl text-xs font-extrabold transition ${
                          ativo
                            ? nota >= 8
                              ? 'bg-red-500 text-white shadow-sm'
                              : nota >= 5
                              ? 'bg-[#F59E0B] text-[#0A253A] shadow-sm'
                              : 'bg-emerald-500 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {nota}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Ex: Treino de força inferiores, 5km na Beira-Mar..."
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
              </div>

              <button
                type="submit"
                disabled={salvando}
                className="w-full bg-[#061F33] hover:bg-[#0B3554] text-white font-bold py-3 rounded-xl text-sm transition"
              >
                {salvando ? 'Salvando...' : 'Publicar Treino no Mural'}
              </button>
            </form>
          </section>
        )}

        {/* CARD 2: PROGRESSO DO MÊS (DEZEMBRO / RANKING) */}
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/70 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#0A253A]">
              {mesCapitalizado}
            </h2>

            {posicaoRanking !== null && (
              <Link
                href="/ranking"
                className="text-xs font-bold text-[#0E6BA8] hover:underline"
              >
                {posicaoRanking}º de {totalAtletasRanking} no elenco ›
              </Link>
            )}
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-extrabold text-[#0A253A] leading-none">
              {progresso.total_atividades}
            </span>
            <span className="text-xs font-medium text-slate-500">
              de {metaMensal} atividades
            </span>
          </div>

          {/* Barra de progresso laranja */}
          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#F59E0B] rounded-full transition-all duration-500"
              style={{ width: `${percentualMeta}%` }}
            />
          </div>

          {/* 3 colunas divididas: Rugby | Extras | Jogos */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 pt-1 text-center">
            <div>
              <p className="text-lg font-extrabold text-[#0A253A]">
                {progresso.treinos_campo}
              </p>
              <p className="text-[11px] font-medium text-slate-500">Rugby</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#0A253A]">
                {progresso.treinos_extras}
              </p>
              <p className="text-[11px] font-medium text-slate-500">Extras</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#0A253A]">
                {progresso.jogos}
              </p>
              <p className="text-[11px] font-medium text-slate-500">Jogos</p>
            </div>
          </div>
        </section>

        {/* CARD 3: CONQUISTAS DO MÊS */}
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/70 space-y-4">
          <h2 className="text-sm font-extrabold text-[#0A253A]">
            Conquistas do mês
          </h2>

          <div className="space-y-3.5">
            {conquistas.map((c) => {
              const pct = Math.min(100, Math.round((c.atual / c.meta) * 100));
              return (
                <div key={c.titulo} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0A253A]">{c.titulo}</span>
                    <span className="text-slate-500 font-medium">
                      {c.atual}/{c.meta} {c.sufixo}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        pct >= 100 ? 'bg-emerald-500' : 'bg-[#F59E0B]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* CARD 4: MURAL DO ELENCO & HIGH-FIVES */}
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200/70 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-[#0A253A]">
                🔥 Mural do Elenco & High-Fives
              </h2>
              <p className="text-[11px] text-slate-500">
                Acompanhe os treinos do time e mande incentivo
              </p>
            </div>
            <Link
              href="/ranking"
              className="text-xs font-bold text-[#0E6BA8] hover:underline shrink-0"
            >
              Ver Ranking ›
            </Link>
          </div>

          {feedTreinos.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum treino publicado no mural ainda.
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
                    className={`rounded-xl p-3.5 border space-y-2.5 ${
                      isMeu
                        ? 'bg-amber-50/50 border-amber-200'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-[#0A253A]">
                            {autor?.nome_completo || 'Atleta Joaca'}
                          </span>
                          {autor?.posicao && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 font-medium">
                              {autor.posicao}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">
                            • {dataFormatada}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#0E6BA8] mt-1">
                          {t.modalidade}
                        </p>
                        {t.observacoes && (
                          <p className="text-xs text-slate-600 mt-1">
                            "{t.observacoes}"
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <div>
                          <p className="text-xs font-extrabold text-[#0A253A]">
                            {t.duracao_minutos} min
                          </p>
                          <p className="text-[10px] text-slate-500">
                            PSE {t.pse} • {t.carga_interna ?? t.duracao_minutos * t.pse} UA
                          </p>
                        </div>
                        {(isMeu || isStaff) && (
                          <button
                            type="button"
                            onClick={() => excluirTreinoExtra(t.id)}
                            className="text-[10px] text-slate-400 hover:text-red-600 transition"
                          >
                            ✕ Apagar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Botões de High-Five */}
                    <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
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
                            className={`text-[11px] px-2.5 py-1 rounded-full border flex items-center gap-1 transition ${
                              ativo
                                ? 'bg-[#F59E0B] border-amber-500 font-bold text-[#0A253A]'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'
                            }`}
                          >
                            <span>{op.icone}</span>
                            <span>{op.label}</span>
                            {qtd > 0 && (
                              <span className="ml-0.5 px-1.5 rounded-full bg-black/10 text-[10px] font-bold">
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
      </main>

      {/* BALÃO FLUTUANTE: ANIVERSARIANTES DO MÊS (CANTO INFERIOR DIREITO) */}
      <div className="fixed bottom-16 right-4 z-40 flex flex-col items-end">
        {balaoAniversarioAberto && (
          <div className="mb-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-base">🎂</span>
                <h3 className="text-xs font-extrabold text-[#0A253A] uppercase tracking-wide">
                  Aniversariantes • {mesCapitalizado}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBalaoAniversarioAberto(false)}
                aria-label="Fechar aniversariantes"
                className="text-slate-400 hover:text-[#0A253A] text-xs font-bold px-1.5"
              >
                ✕
              </button>
            </div>

            {aniversariantesMes.length === 0 ? (
              <p className="text-xs text-slate-500 py-2 text-center">
                Nenhum aniversariante cadastrado neste mês.
              </p>
            ) : (
              <ul className="max-h-52 overflow-y-auto divide-y divide-slate-100 pr-1">
                {aniversariantesMes.map((aniv) => (
                  <li
                    key={aniv.id}
                    className={`py-2 flex items-center justify-between gap-2 text-xs ${
                      aniv.isHoje ? 'bg-amber-50/90 px-2 rounded-lg' : ''
                    }`}
                  >
                    <span className="font-bold text-[#0A253A] truncate">
                      {aniv.nome_completo}
                      {aniv.isHoje && (
                        <span className="ml-1.5 text-[10px] font-extrabold bg-[#F59E0B] text-[#0A253A] px-1.5 py-0.5 rounded-full">
                          Hoje!
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-extrabold text-[#0E6BA8] bg-slate-100 px-2 py-0.5 rounded-lg shrink-0">
                      {aniv.dataFormatada}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setBalaoAniversarioAberto(!balaoAniversarioAberto)}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-full shadow-lg border text-xs font-extrabold transition cursor-pointer ${
            temAniversarianteHoje
              ? 'bg-[#F59E0B] border-amber-400 text-[#0A253A]'
              : 'bg-white border-slate-200 text-[#0A253A] hover:border-amber-400'
          }`}
        >
          <span className="text-sm leading-none">🎂</span>
          <span>Aniversariantes</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              temAniversarianteHoje
                ? 'bg-[#061F33] text-white'
                : 'bg-slate-100 text-[#0A253A]'
            }`}
          >
            {aniversariantesMes.length}
          </span>
        </button>
      </div>

      {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA (ESTILO APP MOBILE) */}
      <nav className="fixed bottom-0 inset-x-0 bg-[#061F33] text-white border-t border-white/10 z-40">
        <div className="max-w-2xl mx-auto grid grid-cols-5 py-2 text-center">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="text-base leading-none">🏠</span>
            <span className="text-[10px] font-bold">Início</span>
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
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">📊</span>
            <span className="text-[10px] font-medium">Ranking</span>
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