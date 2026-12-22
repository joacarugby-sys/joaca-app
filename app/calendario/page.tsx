'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

type Turma = {
  id: string;
  nome: string;
};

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
  const [turmas, setTurmas] = useState<Turma[]>([]);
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

  // Estados do Calendário Mensal Visual
  const [mesVisualizacao, setMesVisualizacao] = useState<Date | null>(null);
  const [diaSelecionadoIso, setDiaSelecionadoIso] = useState<string | null>(null);

  // Formulário Individual (Jogo / Evento)
  const [abaStaff, setAbaStaff] = useState<'nenhuma' | 'individual' | 'lote'>('nenhuma');
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<'treino_campo' | 'jogo' | 'reuniao'>('jogo');
  const [turmaEventoId, setTurmaEventoId] = useState('');
  const [modalidadeJogo, setModalidadeJogo] = useState<'XV' | 'Sevens'>('XV');
  const [competicao, setCompeticao] = useState('');
  const [local, setLocal] = useState('Toca da Coruja');
  const [dataHora, setDataHora] = useState('');
  const [salvandoEvento, setSalvandoEvento] = useState(false);

  // Formulário Gerador em Lote (Treinos do Mês)
  const [loteTurmaId, setLoteTurmaId] = useState('');
  const [loteMes, setLoteMes] = useState('');
  const [loteLocal, setLoteLocal] = useState('Toca da Coruja');
  const [usarTerca, setUsarTerca] = useState(true);
  const [horaTerca, setHoraTerca] = useState('20:20');
  const [usarQuinta, setUsarQuinta] = useState(true);
  const [horaQuinta, setHoraQuinta] = useState('20:20');
  const [usarSabado, setUsarSabado] = useState(true);
  const [horaSabado, setHoraSabado] = useState('15:00');
  const [gerandoLote, setGerandoLote] = useState(false);

  // Reagendamento inline
  const [reagendandoId, setReagendandoId] = useState<string | null>(null);
  const [novaDataHora, setNovaDataHora] = useState('');

  // Justificativa / Observação
  const [justificandoEventoId, setJustificandoEventoId] = useState<string | null>(null);
  const [textoJustificativa, setTextoJustificativa] = useState('');

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);

  useEffect(() => {
    const agora = new Date();
    setLoteMes(agora.toISOString().slice(0, 7));
    setMesVisualizacao(new Date(agora.getFullYear(), agora.getMonth(), 1));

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

      if (perfil?.role) setRole(perfil.role);

      const { data: listaTurmas } = await supabase
        .from('turmas')
        .select('id, nome')
        .order('nome', { ascending: true });

      if (listaTurmas && listaTurmas.length > 0) {
        setTurmas(listaTurmas);
        setTurmaEventoId(listaTurmas[0].id);
        setLoteTurmaId(listaTurmas[0].id);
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

  async function gerarTreinosDoMes(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !isStaff || !loteTurmaId || !loteMes) return;
    setGerandoLote(true);
    setErro('');

    const [anoStr, mesStr] = loteMes.split('-');
    const ano = Number(anoStr);
    const mesIndex = Number(mesStr) - 1;
    const diasNoMes = new Date(ano, mesIndex + 1, 0).getDate();
    const turmaObj = turmas.find((t) => t.id === loteTurmaId);

    const novosEventos: any[] = [];

    for (let dia = 1; dia <= diasNoMes; dia++) {
      const dataObj = new Date(ano, mesIndex, dia);
      const diaSemana = dataObj.getDay(); // 2 = Terça, 4 = Quinta, 6 = Sábado

      let horarioEscolhido: string | null = null;
      if (diaSemana === 2 && usarTerca) horarioEscolhido = horaTerca;
      if (diaSemana === 4 && usarQuinta) horarioEscolhido = horaQuinta;
      if (diaSemana === 6 && usarSabado) horarioEscolhido = horaSabado;

      if (horarioEscolhido) {
        const diaPad = String(dia).padStart(2, '0');
        const isoLocal = `${anoStr}-${mesStr}-${diaPad}T${horarioEscolhido}:00`;
        novosEventos.push({
          turma_id: loteTurmaId,
          titulo: `Treino de Campo — ${turmaObj?.nome || 'Joaca'}`,
          tipo: 'treino_campo',
          local: loteLocal,
          data_hora: new Date(isoLocal).toISOString(),
          status_treino: 'agendado',
          criado_por: userId,
        });
      }
    }

    if (novosEventos.length === 0) {
      setErro('Selecione pelo menos um dia da semana (Terça, Quinta ou Sábado).');
      setGerandoLote(false);
      return;
    }

    const { error } = await supabase.from('eventos').insert(novosEventos);
    if (error) {
      setErro('Erro ao gerar treinos em lote: ' + error.message);
    } else {
      setAbaStaff('nenhuma');
      setMesVisualizacao(new Date(ano, mesIndex, 1));
      setAviso(
        `${novosEventos.length} treinos gerados automaticamente para ${mesStr}/${anoStr}!`
      );
      setTimeout(() => setAviso(''), 4500);
      await carregarEventosEDados(alunoId);
    }
    setGerandoLote(false);
  }

  async function cancelarEvento(evId: string) {
    if (!isStaff) return;
    if (!confirm('Deseja realmente cancelar este treino/evento?')) return;

    const { error } = await supabase
      .from('eventos')
      .update({ status_treino: 'cancelado' })
      .eq('id', evId);

    if (error) {
      setErro('Erro ao cancelar: ' + error.message);
    } else {
      setAviso('Evento cancelado e removido da agenda ativa.');
      setTimeout(() => setAviso(''), 3000);
      await carregarEventosEDados(alunoId);
    }
  }

  async function salvarReagendamento(evId: string) {
    if (!isStaff || !novaDataHora) return;
    const { error } = await supabase
      .from('eventos')
      .update({ data_hora: new Date(novaDataHora).toISOString() })
      .eq('id', evId);

    if (error) {
      setErro('Erro ao reagendar: ' + error.message);
    } else {
      setReagendandoId(null);
      setNovaDataHora('');
      setAviso('Data/horário atualizado com sucesso!');
      setTimeout(() => setAviso(''), 3000);
      await carregarEventosEDados(alunoId);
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
    const outraTurma = evento.turma_id ? !minhasTurmasIds.includes(evento.turma_id) : false;
    const dispositivo =
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web';

    const existente = minhasChamadas[evento.id];

    if (existente) {
      const { error } = await supabase
        .from('chamadas_treino')
        .update({
          status,
          origem: 'atleta',
          validado_professor: true,
          is_tardio: false,
          justificativa: status === 'justificado' ? justificativaTexto : null,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', existente.id);

      if (error) {
        setErro('Erro ao atualizar frequência: ' + error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('chamadas_treino').insert({
        evento_id: evento.id,
        aluno_id: alunoId,
        status,
        origem: 'atleta',
        validado_professor: true,
        is_tardio: false,
        outra_turma: outraTurma,
        justificativa: status === 'justificado' ? justificativaTexto : null,
        dispositivo_info: dispositivo,
      });

      if (error) {
        setErro('Erro ao registrar frequência: ' + error.message);
        return;
      }
    }

    setJustificandoEventoId(null);
    setTextoJustificativa('');
    setAviso(
      status === 'presente'
        ? 'Presença registrada no seu histórico!'
        : 'Justificativa de ausência registrada!'
    );
    setTimeout(() => setAviso(''), 3500);

    await carregarEventosEDados(alunoId);
  }

  async function criarEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !isStaff) return;
    setSalvandoEvento(true);
    setErro('');

    const { error } = await supabase.from('eventos').insert({
      turma_id: tipo === 'treino_campo' ? turmaEventoId || null : null,
      titulo,
      tipo,
      modalidade_jogo: tipo === 'jogo' ? modalidadeJogo : null,
      competicao: tipo === 'jogo' && competicao ? competicao : null,
      local,
      data_hora: new Date(dataHora).toISOString(),
      criado_por: userId,
    });

    if (error) {
      setErro('Erro ao criar evento: ' + error.message);
    } else {
      const dataCriada = new Date(dataHora);
      if (!isNaN(dataCriada.getTime())) {
        setMesVisualizacao(new Date(dataCriada.getFullYear(), dataCriada.getMonth(), 1));
      }
      setTitulo('');
      setCompeticao('');
      setAbaStaff('nenhuma');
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

  function obterChaveDiaLocal(iso: string) {
    const d = new Date(iso);
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  if (carregando || !mesVisualizacao) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando calendário...
      </div>
    );
  }

  const eventosFiltrados = eventos.filter((ev) => {
    if (filtroAba === 'jogos') return ev.tipo === 'jogo';
    if (filtroAba === 'minhas') return ev.turma_id && minhasTurmasIds.includes(ev.turma_id);
    return true;
  });

  // Agrupamento dinâmico dos eventos por dia (YYYY-MM-DD) para o calendário visual
  const eventosPorDia: Record<string, Evento[]> = {};
  eventosFiltrados.forEach((ev) => {
    const chave = obterChaveDiaLocal(ev.data_hora);
    if (!eventosPorDia[chave]) eventosPorDia[chave] = [];
    eventosPorDia[chave].push(ev);
  });

  // Cálculo da grade do mês exibido
  const anoVis = mesVisualizacao.getFullYear();
  const mesVis = mesVisualizacao.getMonth();
  const primeiroDiaSemana = new Date(anoVis, mesVis, 1).getDay(); // 0 = Dom ... 6 = Sáb
  const totalDiasMes = new Date(anoVis, mesVis + 1, 0).getDate();
  const hojeChave = obterChaveDiaLocal(new Date().toISOString());

  const nomeMesAno = mesVisualizacao.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const eventosDoDiaSelecionado = diaSelecionadoIso ? eventosPorDia[diaSelecionadoIso] || [] : [];

  // Lista exibida abaixo: se houver dia clicado no calendário visual, filtra por ele; senão mostra todos do filtro
  const listaExibida = diaSelecionadoIso
    ? eventosFiltrados.filter((ev) => obterChaveDiaLocal(ev.data_hora) === diaSelecionadoIso)
    : eventosFiltrados;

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

          <div className="flex items-center gap-2">
            {isStaff && (
              <Link
                href="/escalacao"
                className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
              >
                🏉 Escalação
              </Link>
            )}
            <Link
              href="/"
              className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-xl transition"
            >
              ← Início
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            Calendário de Treinos & Jogos
          </h1>
          <p className="text-xs text-slate-500">
            Agenda oficial Toca da Coruja • Disponibilidade de Jogos & Check-in
          </p>
        </div>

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

        {/* Filtros */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setFiltroAba('todos');
              setDiaSelecionadoIso(null);
            }}
            className={`text-xs font-bold px-3.5 py-1.5 rounded-xl border transition ${
              filtroAba === 'todos'
                ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => {
              setFiltroAba('jogos');
              setDiaSelecionadoIso(null);
            }}
            className={`text-xs font-bold px-3.5 py-1.5 rounded-xl border transition ${
              filtroAba === 'jogos'
                ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            🏉 Jogos do Ano
          </button>
          <button
            onClick={() => {
              setFiltroAba('minhas');
              setDiaSelecionadoIso(null);
            }}
            className={`text-xs font-bold px-3.5 py-1.5 rounded-xl border transition ${
              filtroAba === 'minhas'
                ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            Minhas Turmas
          </button>
        </div>

        {/* CALENDÁRIO MENSAL VISUAL DINÂMICO */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0A253A]">Calendário do Mês</h2>
              <p className="text-xs text-slate-500">
                Toque num dia destacado para ver os treinos ou jogos agendados
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-2 py-1">
              <button
                type="button"
                onClick={() => {
                  setMesVisualizacao(new Date(anoVis, mesVis - 1, 1));
                  setDiaSelecionadoIso(null);
                }}
                aria-label="Mês anterior"
                className="px-2 py-1 text-xs font-extrabold text-[#0A253A] rounded-lg hover:bg-white transition"
              >
                ‹
              </button>
              <span className="text-xs font-extrabold uppercase tracking-wide text-[#0A253A] min-w-[125px] text-center">
                {nomeMesAno}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMesVisualizacao(new Date(anoVis, mesVis + 1, 1));
                  setDiaSelecionadoIso(null);
                }}
                aria-label="Próximo mês"
                className="px-2 py-1 text-xs font-extrabold text-[#0A253A] rounded-lg hover:bg-white transition"
              >
                ›
              </button>
            </div>
          </div>

          {/* Cabeçalho dos dias da semana */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((letra, idx) => (
              <div key={idx} className="text-[11px] font-bold text-slate-400 py-1">
                {letra}
              </div>
            ))}
          </div>

          {/* Grade dos dias do mês */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: primeiroDiaSemana }).map((_, idx) => (
              <div key={`vazio-${idx}`} className="h-12" />
            ))}

            {Array.from({ length: totalDiasMes }).map((_, idx) => {
              const diaNum = idx + 1;
              const chaveDia = `${anoVis}-${String(mesVis + 1).padStart(2, '0')}-${String(
                diaNum
              ).padStart(2, '0')}`;
              const evsDia = eventosPorDia[chaveDia] || [];
              const temJogo = evsDia.some((e) => e.tipo === 'jogo');
              const temTreino = evsDia.some((e) => e.tipo === 'treino_campo');
              const temReuniao = evsDia.some((e) => e.tipo === 'reuniao');
              const selecionado = diaSelecionadoIso === chaveDia;
              const isHoje = hojeChave === chaveDia;

              let estiloCard =
                'bg-slate-50 text-slate-500 border-transparent hover:border-slate-300';

              if (temJogo) {
                estiloCard =
                  'bg-amber-100 text-amber-900 border-amber-400/70 hover:border-amber-500';
              } else if (temTreino) {
                estiloCard =
                  'bg-emerald-100/80 text-emerald-900 border-emerald-400/70 hover:border-emerald-500';
              } else if (temReuniao) {
                estiloCard =
                  'bg-sky-100 text-sky-900 border-sky-400/70 hover:border-sky-500';
              }

              return (
                <button
                  key={chaveDia}
                  type="button"
                  onClick={() =>
                    setDiaSelecionadoIso(selecionado ? null : chaveDia)
                  }
                  className={`h-12 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${estiloCard} ${
                    selecionado
                      ? 'ring-2 ring-[#061F33] !border-[#061F33] font-extrabold scale-[1.03]'
                      : isHoje
                      ? 'ring-1 ring-[#0E6BA8]'
                      : ''
                  }`}
                >
                  <span className="text-xs font-bold leading-none">{diaNum}</span>

                  {evsDia.length > 0 && (
                    <div className="flex items-center gap-1">
                      {temJogo && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                      )}
                      {temTreino && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      )}
                      {temReuniao && (
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legenda */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Treino de campo
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                Jogo / Competição
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
                Reunião / Vídeo
              </span>
            </div>

            {diaSelecionadoIso && (
              <button
                type="button"
                onClick={() => setDiaSelecionadoIso(null)}
                className="text-[#0E6BA8] hover:underline font-bold"
              >
                Mostrar todos os dias
              </button>
            )}
          </div>

          {/* Resumo rápido do dia tocado */}
          {diaSelecionadoIso && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-[#0A253A]">
                  Dia{' '}
                  {new Date(diaSelecionadoIso + 'T12:00:00').toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: 'long',
                  })}
                </p>
                <span className="text-[11px] text-slate-500">
                  {eventosDoDiaSelecionado.length}{' '}
                  {eventosDoDiaSelecionado.length === 1 ? 'atividade' : 'atividades'}
                </span>
              </div>

              {eventosDoDiaSelecionado.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhum treino ou jogo agendado para este dia.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {eventosDoDiaSelecionado.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            ev.tipo === 'jogo'
                              ? 'bg-amber-500'
                              : ev.tipo === 'treino_campo'
                              ? 'bg-emerald-500'
                              : 'bg-sky-500'
                          }`}
                        />
                        <span className="font-bold text-[#0A253A] truncate">{ev.titulo}</span>
                      </div>
                      <span className="text-slate-500 shrink-0 ml-2">
                        {new Date(ev.data_hora).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {ev.local}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Painel de Automação da Comissão Técnica */}
        {isStaff && (
          <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#0A253A]">
                  Gestão de Agenda (Comissão Técnica)
                </h2>
                <p className="text-xs text-slate-500">
                  Gere todos os treinos do mês em 1 clique ou cadastre jogos oficiais
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    setAbaStaff(abaStaff === 'lote' ? 'nenhuma' : 'lote')
                  }
                  className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] text-xs font-extrabold px-3 py-2 rounded-xl transition"
                >
                  {abaStaff === 'lote' ? 'Fechar' : '⚡ Gerar Treinos do Mês'}
                </button>
                <button
                  onClick={() =>
                    setAbaStaff(abaStaff === 'individual' ? 'nenhuma' : 'individual')
                  }
                  className="bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-3 py-2 rounded-xl transition"
                >
                  {abaStaff === 'individual' ? 'Fechar' : '+ Novo Jogo / Evento'}
                </button>
              </div>
            </div>

            {/* GERADOR AUTOMÁTICO DO MÊS (PADRÃO TOCA DA CORUJA) */}
            {abaStaff === 'lote' && (
              <form
                onSubmit={gerarTreinosDoMes}
                className="pt-4 border-t border-slate-200 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Turma
                    </label>
                    <select
                      value={loteTurmaId}
                      onChange={(e) => setLoteTurmaId(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                    >
                      {turmas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Mês / Ano
                    </label>
                    <input
                      type="month"
                      required
                      value={loteMes}
                      onChange={(e) => setLoteMes(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Local
                    </label>
                    <input
                      type="text"
                      required
                      value={loteLocal}
                      onChange={(e) => setLoteLocal(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                  <label className="flex items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={usarTerca}
                        onChange={(e) => setUsarTerca(e.target.checked)}
                      />
                      Terça-feira
                    </span>
                    <input
                      type="time"
                      value={horaTerca}
                      onChange={(e) => setHoraTerca(e.target.value)}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-[#0A253A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={usarQuinta}
                        onChange={(e) => setUsarQuinta(e.target.checked)}
                      />
                      Quinta-feira
                    </span>
                    <input
                      type="time"
                      value={horaQuinta}
                      onChange={(e) => setHoraQuinta(e.target.value)}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-[#0A253A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={usarSabado}
                        onChange={(e) => setUsarSabado(e.target.checked)}
                      />
                      Sábado
                    </span>
                    <input
                      type="time"
                      value={horaSabado}
                      onChange={(e) => setHoraSabado(e.target.value)}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-[#0A253A]"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={gerandoLote}
                  className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold py-2.5 rounded-xl text-xs"
                >
                  {gerandoLote
                    ? 'Gerando treinos do mês...'
                    : '⚡ Criar Todos os Treinos do Mês'}
                </button>
              </form>
            )}

            {/* CADASTRO INDIVIDUAL DE JOGO / EVENTO */}
            {abaStaff === 'individual' && (
              <form onSubmit={criarEvento} className="pt-4 border-t border-slate-200 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ex: Joaca x Desterro"
                    className="md:col-span-2 rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                  />
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value as any)}
                    className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                  >
                    <option value="jogo">Jogo / Competição</option>
                    <option value="treino_campo">Treino Avulso</option>
                    <option value="reuniao">Reunião / Vídeo</option>
                  </select>
                </div>

                {tipo === 'jogo' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <select
                      value={modalidadeJogo}
                      onChange={(e) => setModalidadeJogo(e.target.value as any)}
                      className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                    >
                      <option value="XV">Rugby XV (23 atletas na súmula)</option>
                      <option value="Sevens">Rugby Sevens (12 atletas na súmula)</option>
                    </select>
                    <input
                      type="text"
                      value={competicao}
                      onChange={(e) => setCompeticao(e.target.value)}
                      placeholder="Competição (Ex: Catarinense XV, Super 12)"
                      className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                    />
                  </div>
                ) : (
                  <select
                    value={turmaEventoId}
                    onChange={(e) => setTurmaEventoId(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                  >
                    {turmas.map((t) => (
                      <option key={t.id} value={t.id}>
                        Turma: {t.nome}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={local}
                    onChange={(e) => setLocal(e.target.value)}
                    placeholder="Local / Cidade"
                    className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                  />
                  <input
                    type="datetime-local"
                    required
                    value={dataHora}
                    onChange={(e) => setDataHora(e.target.value)}
                    className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-[#0A253A] text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={salvandoEvento}
                  className="w-full bg-[#061F33] hover:bg-[#0B3554] text-white font-bold py-2.5 rounded-xl text-xs"
                >
                  {salvandoEvento ? 'Publicando...' : 'Publicar no Calendário'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* Lista de Eventos */}
        <section className="space-y-3">
          {listaExibida.length === 0 ? (
            <div className="bg-white border border-slate-200/70 rounded-2xl p-6 text-center text-sm text-slate-500 shadow-sm">
              Nenhum evento encontrado neste filtro.
            </div>
          ) : (
            listaExibida.map((ev) => {
              const isJogo = ev.tipo === 'jogo';
              const disp = minhasDisponibilidades[ev.id];
              const minhaChamada = minhasChamadas[ev.id];
              const jaComecou = new Date(ev.data_hora) <= new Date();

              return (
                <div
                  key={ev.id}
                  className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        {isJogo ? (
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-[#0A253A]">
                            🏉 JOGO • RUGBY {ev.modalidade_jogo || 'XV'} (
                            {ev.modalidade_jogo === 'Sevens' ? '12' : '23'} atletas)
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {ev.turmas?.nome || 'Treino'}
                          </span>
                        )}
                        {ev.competicao && (
                          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {ev.competicao}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-[#0A253A]">{ev.titulo}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        📅 {formatarDataHora(ev.data_hora)} • 📍 {ev.local}
                      </p>
                    </div>

                    {/* Ações rápidas da Comissão: Reagendar / Cancelar */}
                    {isStaff && (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => {
                            setReagendandoId(reagendandoId === ev.id ? null : ev.id);
                            setNovaDataHora(ev.data_hora.slice(0, 16));
                          }}
                          className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-[#0A253A] border border-slate-200 px-2.5 py-1 rounded-lg"
                        >
                          🕒 Reagendar
                        </button>
                        <button
                          onClick={() => cancelarEvento(ev.id)}
                          className="text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded-lg"
                        >
                          ✕ Cancelar
                        </button>
                      </div>
                    )}
                  </div>

                  {reagendandoId === ev.id && isStaff && (
                    <div className="flex gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <input
                        type="datetime-local"
                        value={novaDataHora}
                        onChange={(e) => setNovaDataHora(e.target.value)}
                        className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-[#0A253A]"
                      />
                      <button
                        onClick={() => salvarReagendamento(ev.id)}
                        className="bg-[#061F33] text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        Salvar Nova Data
                      </button>
                    </div>
                  )}

                  {/* FLUXO 1: DISPONIBILIDADE PARA JOGOS DO ANO */}
                  {isJogo ? (
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs font-bold text-slate-600">
                        Sua disponibilidade para este jogo:
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => salvarDisponibilidadeJogo(ev.id, 'disponivel')}
                          className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition ${
                            disp?.status === 'disponivel'
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-500'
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
                          className={`text-xs font-bold px-3 py-2 rounded-xl border transition ${
                            disp?.status === 'duvida'
                              ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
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
                          className={`text-xs font-bold px-3 py-2 rounded-xl border transition ${
                            disp?.status === 'indisponivel'
                              ? 'bg-red-600 border-red-600 text-white shadow-sm'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          ✕ Indisponível
                        </button>
                      </div>

                      {justificandoEventoId === ev.id && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={textoJustificativa}
                            onChange={(e) => setTextoJustificativa(e.target.value)}
                            placeholder="Motivo / observação para o treinador..."
                            className="flex-1 rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs text-[#0A253A]"
                          />
                          <button
                            onClick={() =>
                              salvarDisponibilidadeJogo(
                                ev.id,
                                disp?.status || 'duvida',
                                textoJustificativa
                              )
                            }
                            className="bg-[#061F33] text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                          >
                            Salvar Obs.
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* FLUXO 2: CHECK-IN DE TREINO REGULAR */
                    <>
                      {(() => {
                        const treinoJaPassou = new Date(ev.data_hora) < new Date();
                        const pertenceAMinhaTurma =
                          ev.turma_id && minhasTurmasIds.includes(ev.turma_id);
                        const statusEfetivo = minhaChamada
                          ? minhaChamada.status
                          : treinoJaPassou && pertenceAMinhaTurma
                          ? 'ausente'
                          : null;

                        return (
                          <>
                            {statusEfetivo && (
                              <div
                                className={`text-xs font-semibold p-2.5 rounded-xl border ${
                                  statusEfetivo === 'presente'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : statusEfetivo === 'justificado'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-red-50 border-red-200 text-red-700'
                                }`}
                              >
                                {statusEfetivo === 'presente' && '✓ Presença registrada'}
                                {statusEfetivo === 'justificado' &&
                                  `📝 Ausência justificada${
                                    minhaChamada?.justificativa
                                      ? `: ${minhaChamada.justificativa}`
                                      : ''
                                  }`}
                                {statusEfetivo === 'ausente' &&
                                  (!minhaChamada
                                    ? '✕ Ausente (treino encerrado sem registro — clique abaixo caso tenha participado ou queira justificar)'
                                    : '✕ Ausência registrada')}
                              </div>
                            )}

                            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                              {jaComecou ? (
                                <button
                                  type="button"
                                  onClick={() => registrarCheckinAtleta(ev, 'presente')}
                                  className={`text-xs font-bold px-4 py-2 rounded-xl border transition ${
                                    statusEfetivo === 'presente'
                                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                      : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                                  }`}
                                >
                                  ✓ Eu estive neste treino
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 italic">
                                  Check-in libera no horário do treino
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setJustificandoEventoId(
                                    justificandoEventoId === ev.id ? null : ev.id
                                  );
                                  setTextoJustificativa(minhaChamada?.justificativa || '');
                                }}
                                className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition ${
                                  statusEfetivo === 'justificado'
                                    ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                                    : 'bg-white border-slate-300 text-[#0A253A] hover:bg-slate-50'
                                }`}
                              >
                                Justificar ausência
                              </button>
                            </div>

                            {justificandoEventoId === ev.id && (
                              <div className="flex gap-2 pt-1">
                                <input
                                  type="text"
                                  value={textoJustificativa}
                                  onChange={(e) => setTextoJustificativa(e.target.value)}
                                  placeholder="Motivo (trabalho, aula, fisioterapia...)"
                                  className="flex-1 rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs text-[#0A253A]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    registrarCheckinAtleta(ev, 'justificado', textoJustificativa)
                                  }
                                  className="bg-[#061F33] text-white text-xs font-bold px-3.5 py-1.5 rounded-xl"
                                >
                                  Salvar
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </>
                  )}
                </div>
              );
            })
          )}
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
            className="flex flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="text-base leading-none">📅</span>
            <span className="text-[10px] font-bold">Calendário</span>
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