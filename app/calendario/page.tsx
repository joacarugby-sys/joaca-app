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

export default function CalendarioPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [alunoId, setAlunoId] = useState<string | null>(null);
  const [minhasTurmasIds, setMinhasTurmasIds] = useState<string[]>([]);
  const [role, setRole] = useState<string>('atleta');
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [minhasChamadas, setMinhasChamadas] = useState<Record<string, ChamadaAtleta>>({});
  const [filtroTurma, setFiltroTurma] = useState<string>('todas');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Campos do formulário para Comissão Técnica (Staff)
  const [mostrarFormStaff, setMostrarFormStaff] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<'treino_campo' | 'jogo' | 'reuniao'>('treino_campo');
  const [competicao, setCompeticao] = useState('');
  const [local, setLocal] = useState('Toca da Coruja');
  const [dataHora, setDataHora] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvandoEvento, setSalvandoEvento] = useState(false);

  // Justificativa de ausência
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

      // Localiza ou vincula o atleta na tabela alunos_clube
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

      await carregarEventosEChamadas(idAlunoEncontrado);
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  async function carregarEventosEChamadas(aid: string | null) {
    setErro('');
    const { data: listaEventos, error: erroEventos } = await supabase
      .from('eventos')
      .select('*, turmas(nome)')
      .neq('status_treino', 'cancelado')
      .order('data_hora', { ascending: false });

    if (erroEventos) {
      setErro('Erro ao carregar agenda: ' + erroEventos.message);
      return;
    }

    setEventos(listaEventos || []);

    if (aid) {
      const { data: listaChamadas } = await supabase
        .from('chamadas_treino')
        .select('*')
        .eq('aluno_id', aid);

      if (listaChamadas) {
        const mapa: Record<string, ChamadaAtleta> = {};
        listaChamadas.forEach((c: ChamadaAtleta) => {
          mapa[c.evento_id] = c;
        });
        setMinhasChamadas(mapa);
      }
    }
  }

  async function registrarCheckinAtleta(
    evento: Evento,
    status: 'presente' | 'justificado',
    justificativaTexto: string | null = null
  ) {
    if (!alunoId) {
      setErro(
        'Seu cadastro ainda não foi vinculado a uma turma pelo professor. Peça ao treinador para incluir seu nome em /turmas.'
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

    await carregarEventosEChamadas(alunoId);
  }

  async function criarEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !isStaff) return;
    setSalvandoEvento(true);
    setErro('');

    const { error } = await supabase.from('eventos').insert({
      titulo,
      tipo,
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
      await carregarEventosEChamadas(alunoId);
    }
    setSalvandoEvento(false);
  }

  function formatarDataHora(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando treinos...</div>;
  }

  // Ordena priorizando os treinos das turmas do próprio atleta
  const eventosOrdenados = [...eventos]
    .filter((ev) => {
      if (filtroTurma === 'minhas') {
        return ev.turma_id && minhasTurmasIds.includes(ev.turma_id);
      }
      return true;
    })
    .sort((a, b) => {
      const aMinha = a.turma_id && minhasTurmasIds.includes(a.turma_id) ? 1 : 0;
      const bMinha = b.turma_id && minhasTurmasIds.includes(b.turma_id) ? 1 : 0;
      if (aMinha !== bMinha) return bMinha - aMinha;
      return new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime();
    });

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Check-in & Agenda de Treinos</h1>
            <p className="text-xs text-zinc-400">Joaca Rugby • Alto Rendimento PIE</p>
          </div>
          <Link
            href="/"
            className="text-sm bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg transition"
          >
            ← Início
          </Link>
        </header>

        {!alunoId && (
          <div className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-xl p-3">
            Seu perfil ainda não está vinculado à lista de atletas de uma turma. Caso não consiga fazer check-in, solicite ao professor seu cadastro em <strong>Turmas</strong> com o mesmo nome completo.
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

        {/* Filtro rápido */}
        <div className="flex gap-2">
          <button
            onClick={() => setFiltroTurma('todas')}
            className={`text-xs px-3 py-1.5 rounded-lg border transition ${
              filtroTurma === 'todas'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            Todos os Treinos
          </button>
          <button
            onClick={() => setFiltroTurma('minhas')}
            className={`text-xs px-3 py-1.5 rounded-lg border transition ${
              filtroTurma === 'minhas'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            Minhas Turmas
          </button>
        </div>

        {/* Formulário exclusivo para Comissão Técnica (Eventos / Jogos avulsos) */}
        {isStaff && (
          <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-emerald-400">Agendar Jogo / Evento Geral</h2>
                <p className="text-xs text-zinc-400">Para treinos regulares por turma, use a aba Turmas</p>
              </div>
              <button
                onClick={() => setMostrarFormStaff(!mostrarFormStaff)}
                className="bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                {mostrarFormStaff ? 'Fechar' : '+ Novo Evento'}
              </button>
            </div>

            {mostrarFormStaff && (
              <form onSubmit={criarEvento} className="mt-4 pt-4 border-t border-zinc-800 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Título (Ex: Etapa Catarinense Sevens)"
                    className="rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-xs"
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={local}
                    onChange={(e) => setLocal(e.target.value)}
                    placeholder="Local"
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
                  {salvandoEvento ? 'Publicando...' : 'Publicar Evento'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* Lista de Treinos para Check-in */}
        <section className="space-y-4">
          {eventosOrdenados.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">
              Nenhum treino disponível para check-in no momento.
            </div>
          ) : (
            eventosOrdenados.map((ev) => {
              const minha = minhasChamadas[ev.id];
              const jaComecou = new Date(ev.data_hora) <= new Date();
              const isOutraTurma = ev.turma_id && !minhasTurmasIds.includes(ev.turma_id);

              return (
                <div
                  key={ev.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {ev.turmas?.nome && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {ev.turmas.nome}
                          </span>
                        )}
                        {isOutraTurma && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            Outra turma
                          </span>
                        )}
                        {ev.status_treino === 'confirmado' && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                            Lista fechada
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-white">{ev.titulo}</h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        📅 {formatarDataHora(ev.data_hora)} • 📍 {ev.local}
                      </p>
                    </div>
                  </div>

                  {/* Status atual do check-in do atleta */}
                  {minha && (
                    <div
                      className={`text-xs p-2.5 rounded-lg border ${
                        minha.validado_professor
                          ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                          : 'bg-amber-950/40 border-amber-700/50 text-amber-200'
                      }`}
                    >
                      {minha.validado_professor
                        ? `✓ Presença confirmada pelo professor (${minha.status.toUpperCase()})`
                        : minha.is_tardio
                        ? '⏳ Check-in tardio — aguardando aprovação do professor'
                        : '⏳ Presença registrada — aguardando confirmação do professor'}
                    </div>
                  )}

                  {/* Botões de ação */}
                  {!minha?.validado_professor && (
                    <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-2">
                      {jaComecou ? (
                        <button
                          onClick={() => registrarCheckinAtleta(ev, 'presente')}
                          className={`text-xs font-semibold px-4 py-2 rounded-lg border transition ${
                            minha?.status === 'presente'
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
                          setTextoJustificativa(minha?.justificativa || '');
                        }}
                        className={`text-xs font-medium px-3 py-2 rounded-lg border transition ${
                          minha?.status === 'justificado'
                            ? 'bg-amber-600 border-amber-500 text-white'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-amber-500'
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
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}