'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

type Turma = {
  id: string;
  nome: string;
  categoria: string;
  local_padrao: string;
  dias_horarios: string | null;
  projeto_vinculado: string | null;
};

type Aluno = {
  id: string;
  profile_id?: string | null;
  nome_completo: string;
  posicao: string | null;
  sexo: string | null;
  ativo: boolean;
};

type AtletaDisponivelApp = {
  profile_id: string;
  aluno_id: string | null;
  nome_completo: string;
  posicao: string | null;
};

type EventoTreino = {
  id: string;
  turma_id: string | null;
  titulo: string;
  local: string;
  data_hora: string;
  status_treino: 'agendado' | 'confirmado' | 'cancelado';
  motivo_alteracao: string | null;
};

type RegistroChamada = {
  id: string;
  evento_id: string;
  aluno_id: string;
  status: 'presente' | 'ausente' | 'justificado';
  origem: 'professor' | 'atleta' | 'ambos';
  validado_professor: boolean;
  is_tardio: boolean;
  outra_turma: boolean;
  justificativa: string | null;
  alunos_clube?: { nome_completo: string; posicao: string | null } | null;
};

export default function TurmasPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaSelecionadaId, setTurmaSelecionadaId] = useState<string>('');
  const [alunosDaTurma, setAlunosDaTurma] = useState<Aluno[]>([]);
  const [todosAlunos, setTodosAlunos] = useState<Aluno[]>([]);
  const [treinosDaTurma, setTreinosDaTurma] = useState<EventoTreino[]>([]);
  const [treinoSelecionadoId, setTreinoSelecionadoId] = useState<string>('');
  const [chamadas, setChamadas] = useState<RegistroChamada[]>([]);

  // Inclusão em lote de atletas cadastrados no app sem turma
  const [atletasSemTurmaApp, setAtletasSemTurmaApp] = useState<AtletaDisponivelApp[]>([]);
  const [selecionadosLote, setSelecionadosLote] = useState<string[]>([]);
  const [salvandoLote, setSalvandoLote] = useState(false);

  // Formulário: Nova Turma
  const [mostrarFormTurma, setMostrarFormTurma] = useState(false);
  const [nomeTurma, setNomeTurma] = useState('');
  const [categoriaTurma, setCategoriaTurma] = useState('adulto_masculino');
  const [localTurma, setLocalTurma] = useState('Toca da Coruja');
  const [horariosTurma, setHorariosTurma] = useState('Ter/Qui 20h20-22h • Sáb 15h-17h');
  const [projetoTurma, setProjetoTurma] = useState('PIE Alto Rendimento');

  // Formulário: Novo Aluno
  const [nomeAluno, setNomeAluno] = useState('');
  const [posicaoAluno, setPosicaoAluno] = useState('');
  const [sexoAluno, setSexoAluno] = useState('M');

  // Formulário: Novo Treino da Turma
  const [tituloTreino, setTituloTreino] = useState('Treino Regular');
  const [dataHoraTreino, setDataHoraTreino] = useState('');
  const [localTreino, setLocalTreino] = useState('Toca da Coruja');

  // Correção de lista já confirmada
  const [modoCorrecao, setModoCorrecao] = useState(false);
  const [motivoCorrecao, setMotivoCorrecao] = useState('');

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
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const staff = ['treinador', 'fisioterapeuta', 'admin'].includes(perfil?.role || '');
      setIsStaff(staff);

      if (staff) {
        await carregarTurmasEAlunos();
      }
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  useEffect(() => {
    if (turmaSelecionadaId) {
      carregarDetalhesDaTurma(turmaSelecionadaId);
    }
  }, [turmaSelecionadaId]);

  useEffect(() => {
    if (treinoSelecionadoId) {
      carregarChamadaDoTreino(treinoSelecionadoId);
      setModoCorrecao(false);
      setMotivoCorrecao('');
    }
  }, [treinoSelecionadoId]);

  async function carregarTurmasEAlunos() {
    const [resTurmas, resAlunos, resProfiles, resTodosVinculos] = await Promise.all([
      supabase.from('turmas').select('*').eq('ativa', true).order('nome', { ascending: true }),
      supabase.from('alunos_clube').select('*').eq('ativo', true).order('nome_completo', { ascending: true }),
      supabase.from('profiles').select('id, nome_completo, posicao, role').order('nome_completo', { ascending: true }),
      supabase.from('turma_alunos').select('aluno_id'),
    ]);

    if (resTurmas.data) {
      setTurmas(resTurmas.data);
      if (resTurmas.data.length > 0 && !turmaSelecionadaId) {
        setTurmaSelecionadaId(resTurmas.data[0].id);
        setLocalTreino(resTurmas.data[0].local_padrao);
      }
    }

    const alunosAtivos: Aluno[] = resAlunos.data || [];
    if (resAlunos.data) {
      setTodosAlunos(alunosAtivos);
    }

    // Filtra atletas cadastrados no app (profiles) que ainda não estão em nenhuma turma (turma_alunos)
    const idsAlunosEmAlgumaTurma = new Set((resTodosVinculos.data || []).map((v: any) => v.aluno_id));
    const alunoPorProfileId = new Map<string, Aluno>();
    alunosAtivos.forEach((a) => {
      if (a.profile_id) alunoPorProfileId.set(a.profile_id, a);
    });

    const disponiveis: AtletaDisponivelApp[] = (resProfiles.data || [])
      .filter((p: any) => {
        const fichaExistente = alunoPorProfileId.get(p.id);
        // Se ainda não tem ficha em alunos_clube OU se a ficha não está em nenhuma turma
        return !fichaExistente || !idsAlunosEmAlgumaTurma.has(fichaExistente.id);
      })
      .map((p: any) => {
        const fichaExistente = alunoPorProfileId.get(p.id);
        return {
          profile_id: p.id,
          aluno_id: fichaExistente?.id || null,
          nome_completo: fichaExistente?.nome_completo || p.nome_completo || 'Atleta sem nome',
          posicao: fichaExistente?.posicao || p.posicao || null,
        };
      });

    setAtletasSemTurmaApp(disponiveis);
    setSelecionadosLote([]);
  }

  async function carregarDetalhesDaTurma(turmaId: string) {
    const [resVinculos, resTreinos] = await Promise.all([
      supabase
        .from('turma_alunos')
        .select('aluno_id, alunos_clube(*)')
        .eq('turma_id', turmaId),
      supabase
        .from('eventos')
        .select('*')
        .eq('turma_id', turmaId)
        .order('data_hora', { ascending: false }),
    ]);

    if (resVinculos.data) {
      const lista = resVinculos.data
        .map((v: any) => v.alunos_clube)
        .filter((a: any) => a && a.ativo)
        .sort((a: Aluno, b: Aluno) => a.nome_completo.localeCompare(b.nome_completo));
      setAlunosDaTurma(lista);
    } else {
      setAlunosDaTurma([]);
    }

    if (resTreinos.data) {
      setTreinosDaTurma(resTreinos.data);
      if (resTreinos.data.length > 0) {
        const aindaExiste = resTreinos.data.some((t) => t.id === treinoSelecionadoId);
        if (!aindaExiste) {
          setTreinoSelecionadoId(resTreinos.data[0].id);
        }
      } else {
        setTreinoSelecionadoId('');
        setChamadas([]);
      }
    }
  }

  async function carregarChamadaDoTreino(eventoId: string) {
    const { data } = await supabase
      .from('chamadas_treino')
      .select('*, alunos_clube(nome_completo, posicao)')
      .eq('evento_id', eventoId);
    setChamadas((data as any) || []);
  }

  async function criarTurma(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setErro('');

    const { data, error } = await supabase
      .from('turmas')
      .insert({
        nome: nomeTurma,
        categoria: categoriaTurma,
        local_padrao: localTurma,
        dias_horarios: horariosTurma || null,
        projeto_vinculado: projetoTurma || null,
        professor_id: userId,
      })
      .select()
      .single();

    if (error) {
      setErro('Erro ao criar turma: ' + error.message);
      return;
    }

    setNomeTurma('');
    setMostrarFormTurma(false);
    await carregarTurmasEAlunos();
    if (data) setTurmaSelecionadaId(data.id);
    mostrarFeedback('Turma criada com sucesso!');
  }

  async function cadastrarEVincularAluno(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !turmaSelecionadaId) return;
    setErro('');

    const { data: novoAluno, error: erroAluno } = await supabase
      .from('alunos_clube')
      .insert({
        nome_completo: nomeAluno.trim(),
        posicao: posicaoAluno.trim() || null,
        sexo: sexoAluno,
        criado_por: userId,
      })
      .select()
      .single();

    if (erroAluno || !novoAluno) {
      setErro('Erro ao cadastrar aluno: ' + (erroAluno?.message || ''));
      return;
    }

    await supabase.from('turma_alunos').insert({
      turma_id: turmaSelecionadaId,
      aluno_id: novoAluno.id,
    });

    setNomeAluno('');
    setPosicaoAluno('');
    await carregarTurmasEAlunos();
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    mostrarFeedback('Atleta cadastrado e adicionado à turma!');
  }

  async function vincularAlunoExistente(alunoId: string) {
    if (!turmaSelecionadaId || !alunoId) return;
    await supabase.from('turma_alunos').upsert(
      { turma_id: turmaSelecionadaId, aluno_id: alunoId },
      { onConflict: 'turma_id,aluno_id' }
    );
    await carregarTurmasEAlunos();
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    mostrarFeedback('Atleta adicionado à turma.');
  }

  function alternarSelecaoLote(profileId: string) {
    setSelecionadosLote((prev) =>
      prev.includes(profileId)
        ? prev.filter((id) => id !== profileId)
        : [...prev, profileId]
    );
  }

  function selecionarTodosSemTurma() {
    if (selecionadosLote.length === atletasSemTurmaApp.length) {
      setSelecionadosLote([]);
    } else {
      setSelecionadosLote(atletasSemTurmaApp.map((a) => a.profile_id));
    }
  }

  async function vincularSelecionadosEmLote() {
    if (!userId || !turmaSelecionadaId || selecionadosLote.length === 0) return;
    setSalvandoLote(true);
    setErro('');

    const escolhidos = atletasSemTurmaApp.filter((a) =>
      selecionadosLote.includes(a.profile_id)
    );

    const idsAlunosParaVincular: string[] = [];

    // 1. Aproveita os que já possuem registro em alunos_clube
    escolhidos.forEach((a) => {
      if (a.aluno_id) idsAlunosParaVincular.push(a.aluno_id);
    });

    // 2. Cria registro em alunos_clube para os que ainda não tinham
    const semFicha = escolhidos.filter((a) => !a.aluno_id);
    if (semFicha.length > 0) {
      const { data: criados, error: erroCriacao } = await supabase
        .from('alunos_clube')
        .insert(
          semFicha.map((a) => ({
            profile_id: a.profile_id,
            nome_completo: a.nome_completo,
            posicao: a.posicao,
            criado_por: userId,
            ativo: true,
          }))
        )
        .select('id');

      if (erroCriacao) {
        setErro('Erro ao criar fichas dos atletas: ' + erroCriacao.message);
        setSalvandoLote(false);
        return;
      }

      (criados || []).forEach((c: any) => idsAlunosParaVincular.push(c.id));
    }

    // 3. Vincula todos na turma_alunos em uma única operação
    if (idsAlunosParaVincular.length > 0) {
      const { error: erroVinculo } = await supabase.from('turma_alunos').upsert(
        idsAlunosParaVincular.map((alunoId) => ({
          turma_id: turmaSelecionadaId,
          aluno_id: alunoId,
        })),
        { onConflict: 'turma_id,aluno_id' }
      );

      if (erroVinculo) {
        setErro('Erro ao vincular atletas na turma: ' + erroVinculo.message);
        setSalvandoLote(false);
        return;
      }
    }

    await carregarTurmasEAlunos();
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    setSalvandoLote(false);
    mostrarFeedback(`${escolhidos.length} atleta(s) adicionado(s) à turma!`);
  }

  async function criarTreinoParaTurma(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !turmaSelecionadaId || !dataHoraTreino) return;
    setErro('');

    const turmaAtual = turmas.find((t) => t.id === turmaSelecionadaId);
    const { data: novoEvento, error } = await supabase
      .from('eventos')
      .insert({
        turma_id: turmaSelecionadaId,
        titulo: `${tituloTreino} — ${turmaAtual?.nome || ''}`,
        tipo: 'treino_campo',
        local: localTreino,
        data_hora: new Date(dataHoraTreino).toISOString(),
        criado_por: userId,
        status_treino: 'agendado',
      })
      .select()
      .single();

    if (error) {
      setErro('Erro ao criar treino: ' + error.message);
      return;
    }

    setDataHoraTreino('');
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    if (novoEvento) setTreinoSelecionadoId(novoEvento.id);
    mostrarFeedback('Treino criado!');
  }

  async function marcarChamada(
    alunoId: string,
    status: 'presente' | 'ausente' | 'justificado'
  ) {
    if (!userId || !treinoSelecionadoId) return;

    const treinoAtual = treinosDaTurma.find((t) => t.id === treinoSelecionadoId);
    if (treinoAtual?.status_treino === 'confirmado' && !modoCorrecao) {
      setErro('Esta lista já foi confirmada. Clique em "Corrigir Lista" e informe o motivo.');
      return;
    }

    setErro('');
    const existente = chamadas.find((c) => c.aluno_id === alunoId);
    // Unifica origens caso o atleta já tenha feito check-in
    const novaOrigem =
      existente && (existente.origem === 'atleta' || existente.origem === 'ambos')
        ? 'ambos'
        : 'professor';

    const { error } = await supabase.from('chamadas_treino').upsert(
      {
        evento_id: treinoSelecionadoId,
        aluno_id: alunoId,
        status,
        origem: novaOrigem,
        validado_professor: true,
        is_tardio: false,
        atualizado_por: userId,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'evento_id,aluno_id' }
    );

    if (error) {
      setErro('Erro ao lançar presença: ' + error.message);
      return;
    }

    await carregarChamadaDoTreino(treinoSelecionadoId);
  }

  async function responderCheckinEspecial(
    chamada: RegistroChamada,
    aprovar: boolean,
    isTardio: boolean
  ) {
    if (!userId) return;
    setErro('');

    if (aprovar) {
      const { error } = await supabase
        .from('chamadas_treino')
        .update({
          status: 'presente',
          origem: 'ambos',
          validado_professor: true,
          is_tardio: false,
          justificativa: isTardio ? 'check-in tardio do atleta' : chamada.justificativa,
          atualizado_por: userId,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', chamada.id);

      if (error) {
        setErro('Erro ao aprovar check-in: ' + error.message);
        return;
      }

      if (isTardio) {
        await supabase
          .from('eventos')
          .update({
            motivo_alteracao: 'check-in tardio do atleta',
          })
          .eq('id', chamada.evento_id);
      }

      mostrarFeedback(
        isTardio
          ? 'Check-in tardio aprovado como correção!'
          : 'Presença de atleta de outra turma confirmada!'
      );
    } else {
      const { error } = await supabase
        .from('chamadas_treino')
        .delete()
        .eq('id', chamada.id);

      if (error) {
        setErro('Erro ao recusar check-in: ' + error.message);
        return;
      }
      mostrarFeedback('Check-in recusado.');
    }

    await carregarChamadaDoTreino(treinoSelecionadoId);
    await carregarDetalhesDaTurma(turmaSelecionadaId);
  }

  async function confirmarListaTreino() {
    if (!userId || !treinoSelecionadoId) return;
    if (modoCorrecao && !motivoCorrecao.trim()) {
      setErro('Informe o motivo da correção antes de salvar.');
      return;
    }

    setErro('');

    // Valida todos os check-ins pendentes dos atletas da turma ao confirmar a lista
    const pendentesDaTurma = chamadas.filter(
      (c) => !c.is_tardio && !c.outra_turma && !c.validado_professor
    );

    if (pendentesDaTurma.length > 0) {
      await supabase
        .from('chamadas_treino')
        .update({
          validado_professor: true,
          origem: 'ambos',
          atualizado_por: userId,
          atualizado_em: new Date().toISOString(),
        })
        .in(
          'id',
          pendentesDaTurma.map((p) => p.id)
        );
    }

    // Grava como 'ausente' todos os alunos da turma que ficaram sem registro
    const semRegistro = alunosDaTurma.filter(
      (aluno) => !chamadas.some((c) => c.aluno_id === aluno.id)
    );

    if (semRegistro.length > 0) {
      await supabase.from('chamadas_treino').upsert(
        semRegistro.map((aluno) => ({
          evento_id: treinoSelecionadoId,
          aluno_id: aluno.id,
          status: 'ausente',
          origem: 'professor',
          validado_professor: true,
          is_tardio: false,
          atualizado_por: userId,
          atualizado_em: new Date().toISOString(),
        })),
        { onConflict: 'evento_id,aluno_id' }
      );
    }

    const { error } = await supabase
      .from('eventos')
      .update({
        status_treino: 'confirmado',
        confirmado_por: userId,
        confirmado_em: new Date().toISOString(),
        motivo_alteracao: modoCorrecao ? motivoCorrecao.trim() : null,
      })
      .eq('id', treinoSelecionadoId);

    if (error) {
      setErro('Erro ao confirmar lista: ' + error.message);
      return;
    }

    setModoCorrecao(false);
    setMotivoCorrecao('');
    await carregarChamadaDoTreino(treinoSelecionadoId);
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    mostrarFeedback('Lista de presença confirmada e travada para relatório!');
  }

  function mostrarFeedback(msg: string) {
    setAviso(msg);
    setTimeout(() => setAviso(''), 3500);
  }

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando turmas...
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-red-700">
          Área Exclusiva para Professores e Comissão
        </h1>
        <Link
          href="/"
          className="bg-[#061F33] text-white px-4 py-2 rounded-xl text-sm font-bold"
        >
          Voltar para Início
        </Link>
      </div>
    );
  }

  const treinoAtual = treinosDaTurma.find((t) => t.id === treinoSelecionadoId);
  const listaBloqueada = treinoAtual?.status_treino === 'confirmado' && !modoCorrecao;

  // Separação de filas especiais conforme especificação
  const filaTardios = chamadas.filter((c) => c.is_tardio && !c.validado_professor);
  const filaOutraTurma = chamadas.filter(
    (c) => c.outra_turma && !alunosDaTurma.some((a) => a.id === c.aluno_id)
  );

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
            <Link
              href="/relatorios"
              className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
            >
              📊 Relatórios
            </Link>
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
            Turmas, Alunos & Chamada
          </h1>
          <p className="text-xs text-slate-500">
            Gestão de Elenco Adulto (Masculino / Feminino) e Frequência Oficial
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

        {/* SEÇÃO 1: SELETOR E CRIAÇÃO DE TURMAS */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Turma Ativa
              </label>
              <select
                value={turmaSelecionadaId}
                onChange={(e) => setTurmaSelecionadaId(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
              >
                {turmas.length === 0 && <option value="">Nenhuma turma cadastrada</option>}
                {turmas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome} ({t.local_padrao}) {t.projeto_vinculado ? `• ${t.projeto_vinculado}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setMostrarFormTurma(!mostrarFormTurma)}
              className="bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-4 py-2.5 rounded-xl self-end transition"
            >
              {mostrarFormTurma ? 'Cancelar' : '+ Nova Turma'}
            </button>
          </div>

          {mostrarFormTurma && (
            <form onSubmit={criarTurma} className="pt-4 border-t border-slate-200 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={nomeTurma}
                  onChange={(e) => setNomeTurma(e.target.value)}
                  placeholder="Nome da Turma (Ex: Adulto Masculino)"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
                <select
                  value={categoriaTurma}
                  onChange={(e) => setCategoriaTurma(e.target.value)}
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                >
                  <option value="adulto_masculino">Adulto Masculino</option>
                  <option value="adulto_feminino">Adulto Feminino</option>
                  <option value="misto">Misto / Integrado</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={localTurma}
                  onChange={(e) => setLocalTurma(e.target.value)}
                  placeholder="Local Padrão"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
                <input
                  type="text"
                  value={horariosTurma}
                  onChange={(e) => setHorariosTurma(e.target.value)}
                  placeholder="Dias e Horários"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
                <input
                  type="text"
                  value={projetoTurma}
                  onChange={(e) => setProjetoTurma(e.target.value)}
                  placeholder="Projeto (Ex: PIE Alto Rendimento)"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
                />
              </div>

              <button
                type="submit"
                className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] text-xs font-extrabold px-4 py-2 rounded-xl"
              >
                Salvar Turma
              </button>
            </form>
          )}
        </section>

        {turmaSelecionadaId && (
          <>
            {/* SEÇÃO 2: CADASTRAR ALUNOS NA TURMA */}
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-extrabold text-[#0A253A]">
                Atletas da Turma ({alunosDaTurma.length})
              </h2>

              {/* SELEÇÃO EM LOTE DE ATLETAS CADASTRADOS NO APP SEM TURMA */}
              {atletasSemTurmaApp.length > 0 && (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold text-emerald-800">
                        👥 Atletas cadastrados no app sem turma ({atletasSemTurmaApp.length})
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Marque os atletas abaixo para adicioná-los a esta turma de uma vez só
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={selecionarTodosSemTurma}
                      className="text-[11px] bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1 rounded-lg text-[#0A253A] font-semibold transition"
                    >
                      {selecionadosLote.length === atletasSemTurmaApp.length
                        ? 'Desmarcar todos'
                        : 'Selecionar todos'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {atletasSemTurmaApp.map((atleta) => {
                      const marcado = selecionadosLote.includes(atleta.profile_id);
                      return (
                        <label
                          key={atleta.profile_id}
                          className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer text-xs transition ${
                            marcado
                              ? 'bg-emerald-100 border-emerald-500 text-[#0A253A] font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={() => alternarSelecaoLote(atleta.profile_id)}
                            className="accent-emerald-600 w-3.5 h-3.5 rounded shrink-0"
                          />
                          <span className="truncate">
                            <strong>{atleta.nome_completo}</strong>
                            {atleta.posicao ? ` • ${atleta.posicao}` : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={selecionadosLote.length === 0 || salvandoLote}
                      onClick={vincularSelecionadosEmLote}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      {salvandoLote
                        ? 'Adicionando...'
                        : `+ Adicionar ${selecionadosLote.length} selecionado(s) à turma`}
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={cadastrarEVincularAluno}
                className="grid grid-cols-1 md:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 p-3 rounded-xl"
              >
                <input
                  type="text"
                  required
                  value={nomeAluno}
                  onChange={(e) => setNomeAluno(e.target.value)}
                  placeholder="Nome completo do atleta"
                  className="md:col-span-2 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <input
                  type="text"
                  value={posicaoAluno}
                  onChange={(e) => setPosicaoAluno(e.target.value)}
                  placeholder="Posição"
                  className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <div className="flex gap-2">
                  <select
                    value={sexoAluno}
                    onChange={(e) => setSexoAluno(e.target.value)}
                    className="rounded-xl bg-white border border-slate-300 px-2 py-2 text-xs text-[#0A253A]"
                  >
                    <option value="M">Masc</option>
                    <option value="F">Fem</option>
                  </select>
                  <button
                    type="submit"
                    className="flex-1 bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-3 py-2 rounded-xl"
                  >
                    + Cadastrar
                  </button>
                </div>
              </form>

              {todosAlunos.length > alunosDaTurma.length && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Vincular atleta já cadastrado:</span>
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        vincularAlunoExistente(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-xl bg-slate-50 border border-slate-300 px-2.5 py-1.5 text-xs text-[#0A253A]"
                  >
                    <option value="">Selecionar atleta...</option>
                    {todosAlunos
                      .filter((a) => !alunosDaTurma.some((ta) => ta.id === a.id))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nome_completo}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {alunosDaTurma.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {alunosDaTurma.map((a) => (
                    <span
                      key={a.id}
                      className="text-xs bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full text-[#0A253A] font-medium"
                    >
                      {a.nome_completo}
                      {a.posicao ? ` • ${a.posicao}` : ''}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* SEÇÃO 3: CRIAR TREINO E FAZER LISTA DE PRESENÇA */}
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-extrabold text-[#0A253A]">
                Lista de Presença por Treino
              </h2>

              <form
                onSubmit={criarTreinoParaTurma}
                className="grid grid-cols-1 md:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 p-3 rounded-xl"
              >
                <input
                  type="text"
                  required
                  value={tituloTreino}
                  onChange={(e) => setTituloTreino(e.target.value)}
                  placeholder="Ex: Treino Tático XV"
                  className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <input
                  type="text"
                  required
                  value={localTreino}
                  onChange={(e) => setLocalTreino(e.target.value)}
                  placeholder="Local"
                  className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <input
                  type="datetime-local"
                  required
                  value={dataHoraTreino}
                  onChange={(e) => setDataHoraTreino(e.target.value)}
                  className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-[#0A253A]"
                />
                <button
                  type="submit"
                  className="bg-[#0E6BA8] hover:bg-[#0A5383] text-white text-xs font-bold px-3 py-2 rounded-xl"
                >
                  + Novo Treino
                </button>
              </form>

              {treinosDaTurma.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Crie um treino acima para abrir a lista de chamada desta turma.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={treinoSelecionadoId}
                      onChange={(e) => setTreinoSelecionadoId(e.target.value)}
                      className="flex-1 rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A] font-medium"
                    >
                      {treinosDaTurma.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {new Date(tr.data_hora).toLocaleString('pt-BR')} — {tr.titulo} [{tr.status_treino.toUpperCase()}]
                        </option>
                      ))}
                    </select>

                    {treinoAtual?.status_treino === 'confirmado' && !modoCorrecao && (
                      <button
                        onClick={() => setModoCorrecao(true)}
                        className="text-xs bg-amber-100 text-amber-900 border border-amber-300 font-bold px-3 py-2 rounded-xl"
                      >
                        ✏️ Corrigir Lista
                      </button>
                    )}
                  </div>

                  {/* FILA DE CHECK-INS TARDIOS (Após lista confirmada) */}
                  {filaTardios.length > 0 && (
                    <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2">
                      <h3 className="text-xs font-extrabold text-amber-800 uppercase">
                        ⏳ Fila de Check-ins Tardios ({filaTardios.length})
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Atletas que registraram check-in após o fechamento da lista:
                      </p>
                      {filaTardios.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between bg-white border border-amber-200 p-2.5 rounded-xl text-xs"
                        >
                          <span>
                            <strong>{item.alunos_clube?.nome_completo}</strong>
                          </span>
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => responderCheckinEspecial(item, true, true)}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-bold"
                            >
                              ✓ Aprovar
                            </button>
                            <button
                              onClick={() => responderCheckinEspecial(item, false, true)}
                              className="bg-red-600 hover:bg-red-500 text-white px-2.5 py-1 rounded-lg font-bold"
                            >
                              Recusar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {treinoAtual?.motivo_alteracao && (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 p-2.5 rounded-xl font-medium">
                      Registro de correção: {treinoAtual.motivo_alteracao}
                    </p>
                  )}

                  {/* LISTA PRINCIPAL DOS ATLETAS DA TURMA */}
                  {alunosDaTurma.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Cadastre os atletas desta turma na seção acima.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                      {alunosDaTurma.map((aluno) => {
                        const reg = chamadas.find((c) => c.aluno_id === aluno.id && !c.is_tardio);
                        const treinoJaPassou =
                          treinoAtual && new Date(treinoAtual.data_hora) < new Date();
                        const statusAtual = reg
                          ? reg.status
                          : treinoJaPassou
                          ? 'ausente'
                          : null;
                        const fezCheckin = reg && (reg.origem === 'atleta' || reg.origem === 'ambos');

                        return (
                          <div
                            key={aluno.id}
                            className={`p-3 flex flex-wrap items-center justify-between gap-2 transition ${
                              statusAtual === 'presente'
                                ? 'bg-emerald-50/70'
                                : statusAtual === 'ausente' && !reg
                                ? 'bg-red-50/50'
                                : 'bg-white'
                            }`}
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-[#0A253A]">
                                  {aluno.nome_completo}
                                </p>
                                {fezCheckin && (
                                  <span className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold px-2 py-0.5 rounded-full">
                                    📱 Registrado pelo atleta
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {aluno.posicao || 'Atleta'} •{' '}
                                <span className="text-[#0A253A] font-bold">
                                  {reg
                                    ? reg.status.toUpperCase()
                                    : treinoJaPassou
                                    ? 'AUSENTE (SEM REGISTRO)'
                                    : 'AGUARDANDO TREINO'}
                                </span>
                                {reg?.justificativa ? ` (${reg.justificativa})` : ''}
                              </p>
                            </div>

                            <div className="flex gap-1.5">
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'presente')}
                                className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                                  statusAtual === 'presente'
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 disabled:opacity-40'
                                }`}
                              >
                                Presente
                              </button>
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'justificado')}
                                className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                                  statusAtual === 'justificado'
                                    ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A]'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 disabled:opacity-40'
                                }`}
                              >
                                Justificado
                              </button>
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'ausente')}
                                className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                                  statusAtual === 'ausente'
                                    ? 'bg-red-600 border-red-600 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 disabled:opacity-40'
                                }`}
                              >
                                Falta
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* ATLETAS DE OUTRA TURMA QUE FIZERAM CHECK-IN NESTE TREINO */}
                  {filaOutraTurma.length > 0 && (
                    <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-2">
                      <h3 className="text-xs font-extrabold text-purple-800 uppercase">
                        🔄 Atletas de Outra Turma ({filaOutraTurma.length})
                      </h3>
                      {filaOutraTurma.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between bg-white border border-purple-200 p-2.5 rounded-xl text-xs"
                        >
                          <div>
                            <strong>{item.alunos_clube?.nome_completo}</strong>
                            <span className="text-slate-500 ml-2">
                              ({item.validado_professor ? 'Confirmado' : 'Aguardando'})
                            </span>
                          </div>
                          {!item.validado_professor && (
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => responderCheckinEspecial(item, true, false)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-bold"
                              >
                                Confirmar
                              </button>
                              <button
                                onClick={() => responderCheckinEspecial(item, false, false)}
                                className="bg-red-600 hover:bg-red-500 text-white px-2.5 py-1 rounded-lg font-bold"
                              >
                                Recusar
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Campo de Motivo + Botão Confirmar Lista */}
                  {!listaBloqueada && alunosDaTurma.length > 0 && (
                    <div className="space-y-3 pt-2">
                      {modoCorrecao && (
                        <div>
                          <label className="block text-xs font-bold text-amber-800 mb-1">
                            Motivo obrigatório da correção:
                          </label>
                          <input
                            type="text"
                            required
                            value={motivoCorrecao}
                            onChange={(e) => setMotivoCorrecao(e.target.value)}
                            placeholder="Ex: Atleta chegou após o início, erro de lançamento..."
                            className="w-full rounded-xl bg-amber-50 border border-amber-300 p-2.5 text-xs text-[#0A253A]"
                          />
                        </div>
                      )}

                      <button
                        onClick={confirmarListaTreino}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-3 rounded-xl text-sm shadow-sm transition"
                      >
                        {modoCorrecao ? 'Salvar Correção e Bloquear Lista' : '✓ Confirmar Lista do Treino'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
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