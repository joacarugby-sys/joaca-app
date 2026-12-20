'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Evento = {
  id: string;
  turma_id: string | null;
  titulo: string;
  tipo: 'treino_campo' | 'jogo' | 'reuniao';
  modalidade_jogo?: 'XV' | 'Sevens' | null;
  competicao: string | null;
  local: string;
  data_hora: string;
  descricao: string | null;
  status_treino: 'agendado' | 'confirmado' | 'cancelado';
  turmas?: { nome: string } | null;
};

type ChamadaAtleta = {
  id: string;
  evento_id: string;
  aluno_id: string;
  status: 'presente' | 'ausente' | 'justificado';
  validado_professor: boolean;
  is_tardio: boolean;
  justificativa: string | null;
};

type DisponibilidadeAtleta = {
  id: string;
  evento_id: string;
  aluno_id: string;
  status: 'disponivel' | 'duvida' | 'indisponivel';
  observacao: string | null;
};

export default function CalendarioPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [alunoId, setAlunoId] = useState<string | null>(null);
  const [minhasTurmasIds, setMinhasTurmasIds] = useState<string[]>([]);
  const [role, setRole] = useState<string>('atleta');
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [minhasChamadas, setMinhasChamadas] = useState<Record<string, ChamadaAtleta>>({});
  const [minhasDisponibilidades, setMinhasDisponibilidades] = useState<
    Record<string, DisponibilidadeAtleta>
  >({});
  const [filtroAba, setFiltroAba] = useState<'todos' | 'jogos' | 'minhas'>('todos');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Campos do formulário para Comissão Técnica (Staff)
  const [mostrarFormStaff, setMostrarFormStaff] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<'treino_campo' | 'jogo' | 'reuniao'>('jogo');
  const [modalidadeJogo, setModalidadeJogo] = useState<'XV' | 'Sevens'>('XV');
  const [competicao, setCompeticao] = useState('');
  const [local, setLocal] = useState('Toca da Coruja');
  const [dataHora, setDataHora] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvandoEvento, setSalvandoEvento] = useState(false);

  // Justificativa / Observação
  const [justificandoEventoId, setJustificandoEventoId] = useState<string | null>(null);
  const [textoJustificativa, setTextoJustificativa] = useState('');

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);

  useEffect(() => {
    async function inicializar() {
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

      if (perfil?.role) {
        setRole(perfil.role);
      }

      let idAlunoEncontrado: string | null = null;
      const { data: alunoPorProfile } = await supabase
        .from('alunos_clube')
        .select('id')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (alunoPorProfile) {
        idAlunoEncontrado = alunoPorProfile.id;
      } else if (perfil?.nome_completo) {
        const { data: alunoPorNome } = await supabase
          .from('alunos_clube')
          .select('id')
          .ilike('nome_completo', perfil.nome_completo.trim())
          .maybeSingle();

        if (alunoPorNome) {
          idAlunoEncontrado = alunoPorNome.id;
          await supabase
            .from('alunos_clube')
            .update({ profile_id: user.id })
            .eq('id', alunoPorNome.id);
        }
      }

      setAlunoId(idAlunoEncontrado);

      if (idAlunoEncontrado) {
        const { data: vinculos } = await supabase
          .from('turma_alunos')
          .select('turma_id')
          .eq('aluno_id', idAlunoEncontrado);
        if (vinculos) {
          setMinhasTurmasIds(vinculos.map((v) => v.turma_id));
        }
      }

      await carregarEventosEDados(idAlunoEncontrado);
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  async function carregarEventosEDados(aid: string | null) {
    setErro('');
    const { data: listaEventos, error: erroEventos } = await supabase
      .from('eventos')
      .select('*, turmas(nome)')
      .neq('status_treino', 'cancelado')
      .order('data_hora', { ascending: true });

    if (erroEventos) {
      setErro('Erro ao carregar agenda: ' + erroEventos.message);
      return;
    }

    setEventos(listaEventos || []);

    if (aid) {
      const [resChamadas, resDisp] = await Promise.all([
        supabase.from('chamadas_treino').select('*').eq('aluno_id', aid),
        supabase.from('disponibilidade_jogos').select('*').eq('aluno_id', aid),
      ]);

      if (resChamadas.data) {
        const mapaC: Record<string, ChamadaAtleta> = {};
        resChamadas.data.forEach((c: ChamadaAtleta) => {
          mapaC[c.evento_id] = c;
        });
        setMinhasChamadas(mapaC);
      }

      if (resDisp.data) {
        const mapaD: Record<string, DisponibilidadeAtleta> = {};
        resDisp.data.forEach((d: DisponibilidadeAtleta) => {
          mapaD[d.evento_id] = d;
        });
        setMinhasDisponibilidades(mapaD);
      }
    }
  }

  async function salvarDisponibilidadeJogo(
    eventoId: string,
    status: 'disponivel' | 'duvida' | 'indisponivel',
    obs: string | null = null
  ) {
    if (!alunoId) {
      setErro(
        'Seu perfil ainda não está vinculado à lista de atletas. Peça ao treinador para incluir seu nome em Turmas.'
      );
      return;
    }

    setErro('');
    const { error } = await supabase.from('disponibilidade_jogos').upsert(
      {
        evento_id: eventoId,
        aluno_id: alunoId,
        status,
        observacao: obs,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'evento_id,aluno_id' }
    );

    if (error) {
      setErro('Erro ao registrar disponibilidade: ' + error.message);
      return;
    }

    setJustificandoEventoId(null);
    setTextoJustificativa('');
    setAviso('Disponibilidade para o jogo atualizada!');
    setTimeout(() => setAviso(''), 3000);
    await carregarEventosEDados(alunoId);
  }

  async function registrarCheckinAtleta(
    evento: Evento,
    status: 'presente' | 'justificado',
    justificativaTexto: string | null = null
  ) {
    if (!alunoId) {
      setErro(
        'Seu cadastro ainda não foi vinculado a uma turma pelo professor. Peça ao treinador para incluir seu nome em Turmas.'
      );
      return;
    }

    const agora = new Date();
    const inicioEvento = new Date(evento.data_hora);
    if (status === 'presente' && inicioEvento > agora) {
      setErro('O check-in só é liberado após o horário de início do treino.');
      return;
    }

    setErro('');
    const jaConfirmado = evento.status_treino === 'confirmado';
    const outraTurma = evento.turma_id ? !minhasTurmasIds.includes(evento.turma_id) : false;
    const dispositivo =
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web';

    const existente = minhasChamadas[evento.id];

    if (existente) {
      if (existente.validado_professor) {
        setErro('Esta presença já foi confirmada pelo professor.');
        return;
      }
      const { error } = await supabase
        .from('chamadas_treino')
        .update({
          status,
          justificativa: justificativaTexto,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', existente.id);

      if (error) {
        setErro('Erro ao atualizar check-in: ' + error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('chamadas_treino').insert({
        evento_id: evento.id,
        aluno_id: alunoId,
        status,
        origem: 'atleta',
        validado_professor: false,
        is_tardio: jaConfirmado,
        outra_turma: outraTurma,
        justificativa: justificativaTexto,
        dispositivo_info: dispositivo,
      });

      if (error) {
        setErro('Erro ao registrar check-in: ' + error.message);
        return;
      }
    }

    setJustificandoEventoId(null);
    setTextoJustificativa('');

    if (jaConfirmado) {
      setAviso('Check-in tardio enviado — aguardando aprovação do professor.');
    } else {
      setAviso('Presença registrada — aguardando confirmação do professor.');
    }
    setTimeout(() => setAviso(''), 4000);

    await carregarEventosEDados(alunoId);
  }

  async function criarEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !isStaff) return;
    setSalvandoEvento(true);
    setErro('');

    const { error } = await supabase.from('eventos').insert({
      titulo,
      tipo,
      modalidade_jogo: tipo === 'jogo' ? modalidadeJogo : null,
      competicao: tipo === 'jogo' && competicao ? competicao : null,
      local,
      data_hora: new Date(dataHora).toISOString(),
      descricao: descricao || null,
      criado_por: userId,
    });

    if (error) {
      setErro('Erro ao criar evento: ' + error.message);
    } else {
      setTitulo('');
      setCompeticao('');
      setDescricao('');
      setMostrarFormStaff(false);
      await carregarEventosEDados(alunoId);
    }
    setSalvandoEvento(false);
  }

  function formatarDataHora(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando calendário...</div>;
  }

  const eventosFiltrados = eventos.filter((ev) => {
    if (filtroAba === 'jogos') return ev.tipo === 'jogo';
    if (filtroAba === 'minhas') return ev.turma_id && minhasTurmasIds.includes(ev.turma_id);
    return true;
  });

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Calendário de Jogos & Check-in</h1>
            <p className="text-xs text-zinc-400">
              Marque sua disponibilidade para os jogos do ano e faça check-in nos treinos
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isStaff && (
              <Link
                href="/escalacao"
                className="text-xs bg-amber-600 font-semibold px-3 py-1.5 rounded-lg transition"
              >
                🏉 Escalação & Jogos
              </Link>
            )}
            <Link
              href="/"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg transition"
            >
              ← Início
            </Link>
          </div>
        </header>

        {!alunoId && (
          <div className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-xl p-3">
            Seu perfil ainda não está vinculado à lista de atletas. Solicite ao treinador o seu cadastro em <strong>Turmas</strong> com o mesmo nome completo.
          </div>
        )}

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

        {/* Filtros */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFiltroAba('todos')}
            className={`text-xs px-3 py-1.5 rounded-lg border transition ${
              filtroAba === 'todos'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setFiltroAba('jogos')}
            className={`text-xs px-3 py-1.5 rounded-lg border transition ${
              filtroAba === 'jogos'
                ? 'bg-amber-600 border-amber-500 font-semibold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            🏉 Jogos do Ano
          </button>
          <button
            onClick={() => setFiltroAba('minhas')}
            className={`text-xs px-3 py-1.5 rounded-lg border transition ${
              filtroAba === 'minhas'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            Minhas Turmas
          </button>
        </div>

        {/* Formulário exclusivo para Comissão Técnica (Cadastrar Jogos do Ano) */}
        {isStaff && (
          <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-emerald-400">
                  Cadastrar Jogo / Evento no Calendário
                </h2>
                <p className="text-xs text-zinc-400">
                  Jogos ficam disponíveis para os atletas informarem disponibilidade
                </p>
              </div>
              <button
                onClick={() => setMostrarFormStaff(!mostrarFormStaff)}
                className="bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                {mostrarFormStaff ? 'Fechar' : '+ Novo Jogo / Evento'}
              </button>
            </div>

            {mostrarFormStaff && (
              <form onSubmit={criarEvento} className="mt-4 pt-4 border-t border-zinc-800 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ex: Joaca x Desterro"
                    className="md:col-span-2 rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                  />
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value as any)}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                  >
                    <option value="jogo">Jogo / Competição</option>
                    <option value="treino_campo">Treino Geral</option>
                    <option value="reuniao">Reunião / Vídeo</option>
                  </select>
                </div>

                {tipo === 'jogo' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <select
                      value={modalidadeJogo}
                      onChange={(e) => setModalidadeJogo(e.target.value as any)}
                      className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                    >
                      <option value="XV">Rugby XV (23 atletas na súmula)</option>
                      <option value="Sevens">Rugby Sevens (12 atletas na súmula)</option>
                    </select>
                    <input
                      type="text"
                      value={competicao}
                      onChange={(e) => setCompeticao(e.target.value)}
                      placeholder="Competição (Ex: Catarinense XV, Super 12)"
                      className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={local}
                    onChange={(e) => setLocal(e.target.value)}
                    placeholder="Local / Cidade"
                    className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                  />
                  <input
                    type="datetime-local"
                    required
                    value={dataHora}
                    onChange={(e) => setDataHora(e.target.value)}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={salvandoEvento}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2 rounded-lg text-xs"
                >
                  {salvandoEvento ? 'Publicando...' : 'Publicar no Calendário'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* Lista de Eventos */}
        <section className="space-y-4">
          {eventosFiltrados.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">
              Nenhum evento encontrado neste filtro.
            </div>
          ) : (
            eventosFiltrados.map((ev) => {
              const isJogo = ev.tipo === 'jogo';
              const disp = minhasDisponibilidades[ev.id];
              const minhaChamada = minhasChamadas[ev.id];
              const jaComecou = new Date(ev.data_hora) <= new Date();

              return (
                <div
                  key={ev.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {isJogo ? (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-600">
                          🏉 JOGO • RUGBY {ev.modalidade_jogo || 'XV'} (
                          {ev.modalidade_jogo === 'Sevens' ? '12' : '23'} atletas)
                        </span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {ev.turmas?.nome || 'Treino'}
                        </span>
                      )}
                      {ev.competicao && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                          {ev.competicao}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-white">{ev.titulo}</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      📅 {formatarDataHora(ev.data_hora)} • 📍 {ev.local}
                    </p>
                  </div>

                  {/* FLUXO 1: DISPONIBILIDADE PARA JOGOS DO ANO */}
                  {isJogo ? (
                    <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                      <p className="text-xs font-medium text-zinc-300">
                        Sua disponibilidade para este jogo:
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => salvarDisponibilidadeJogo(ev.id, 'disponivel')}
                          className={`text-xs font-semibold px-3.5 py-2 rounded-lg border transition ${
                            disp?.status === 'disponivel'
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-emerald-500'
                          }`}
                        >
                          ✓ Disponível (Vou jogar)
                        </button>

                        <button
                          onClick={() => {
                            setJustificandoEventoId(
                              justificandoEventoId === ev.id ? null : ev.id
                            );
                            setTextoJustificativa(disp?.observacao || '');
                            salvarDisponibilidadeJogo(ev.id, 'duvida', disp?.observacao || null);
                          }}
                          className={`text-xs font-medium px-3 py-2 rounded-lg border transition ${
                            disp?.status === 'duvida'
                              ? 'bg-amber-600 border-amber-500 font-semibold'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                          }`}
                        >
                          ? Dúvida
                        </button>

                        <button
                          onClick={() => {
                            setJustificandoEventoId(
                              justificandoEventoId === ev.id ? null : ev.id
                            );
                            setTextoJustificativa(disp?.observacao || '');
                            salvarDisponibilidadeJogo(
                              ev.id,
                              'indisponivel',
                              disp?.observacao || null
                            );
                          }}
                          className={`text-xs font-medium px-3 py-2 rounded-lg border transition ${
                            disp?.status === 'indisponivel'
                              ? 'bg-red-600 border-red-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                          }`}
                        >
                          ✕ Indisponível
                        </button>
                      </div>

                      {disp?.observacao && (
                        <p className="text-xs text-zinc-400">
                          Obs. enviada ao treinador: <em>{disp.observacao}</em>
                        </p>
                      )}

                      {justificandoEventoId === ev.id && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={textoJustificativa}
                            onChange={(e) => setTextoJustificativa(e.target.value)}
                            placeholder="Motivo / observação para o treinador (viagem, trabalho...)"
                            className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                          />
                          <button
                            onClick={() =>
                              salvarDisponibilidadeJogo(
                                ev.id,
                                disp?.status || 'duvida',
                                textoJustificativa
                              )
                            }
                            className="bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-3 py-1.5 rounded-lg"
                          >
                            Salvar Obs.
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* FLUXO 2: CHECK-IN DE TREINO REGULAR */
                    <>
                      {minhaChamada && (
                        <div
                          className={`text-xs p-2.5 rounded-lg border ${
                            minhaChamada.validado_professor
                              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                              : 'bg-amber-950/40 border-amber-700/50 text-amber-200'
                          }`}
                        >
                          {minhaChamada.validado_professor
                            ? `✓ Presença confirmada pelo professor (${minhaChamada.status.toUpperCase()})`
                            : minhaChamada.is_tardio
                            ? '⏳ Check-in tardio — aguardando aprovação do professor'
                            : '⏳ Presença registrada — aguardando confirmação do professor'}
                        </div>
                      )}

                      {!minhaChamada?.validado_professor && (
                        <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-2">
                          {jaComecou ? (
                            <button
                              onClick={() => registrarCheckinAtleta(ev, 'presente')}
                              className={`text-xs font-semibold px-4 py-2 rounded-lg border transition ${
                                minhaChamada?.status === 'presente'
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600 hover:text-white'
                              }`}
                            >
                              ✓ Eu estive neste treino
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-500 italic">
                              Check-in libera no horário do treino
                            </span>
                          )}

                          <button
                            onClick={() => {
                              setJustificandoEventoId(
                                justificandoEventoId === ev.id ? null : ev.id
                              );
                              setTextoJustificativa(minhaChamada?.justificativa || '');
                            }}
                            className={`text-xs font-medium px-3 py-2 rounded-lg border transition ${
                              minhaChamada?.status === 'justificado'
                                ? 'bg-amber-600 border-amber-500 text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                            }`}
                          >
                            Justificar ausência
                          </button>
                        </div>
                      )}

                      {justificandoEventoId === ev.id && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={textoJustificativa}
                            onChange={(e) => setTextoJustificativa(e.target.value)}
                            placeholder="Motivo (trabalho, aula, fisioterapia...)"
                            className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                          />
                          <button
                            onClick={() =>
                              registrarCheckinAtleta(ev, 'justificado', textoJustificativa)
                            }
                            className="bg-amber-600 hover:bg-amber-500 text-xs font-semibold px-3 py-1.5 rounded-lg"
                          >
                            Enviar
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}