'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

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
  nome_completo: string;
  posicao: string | null;
  sexo: string | null;
  ativo: boolean;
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
  justificativa: string | null;
};

export default function TurmasPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Dados
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaSelecionadaId, setTurmaSelecionadaId] = useState<string>('');
  const [alunosDaTurma, setAlunosDaTurma] = useState<Aluno[]>([]);
  const [todosAlunos, setTodosAlunos] = useState<Aluno[]>([]);
  const [treinosDaTurma, setTreinosDaTurma] = useState<EventoTreino[]>([]);
  const [treinoSelecionadoId, setTreinoSelecionadoId] = useState<string>('');
  const [chamadas, setChamadas] = useState<RegistroChamada[]>([]);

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
    const [resTurmas, resAlunos] = await Promise.all([
      supabase.from('turmas').select('*').eq('ativa', true).order('nome', { ascending: true }),
      supabase.from('alunos_clube').select('*').eq('ativo', true).order('nome_completo', { ascending: true }),
    ]);

    if (resTurmas.data) {
      setTurmas(resTurmas.data);
      if (resTurmas.data.length > 0 && !turmaSelecionadaId) {
        setTurmaSelecionadaId(resTurmas.data[0].id);
        setLocalTreino(resTurmas.data[0].local_padrao);
      }
    }
    if (resAlunos.data) {
      setTodosAlunos(resAlunos.data);
    }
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
        setTreinoSelecionadoId(resTreinos.data[0].id);
      } else {
        setTreinoSelecionadoId('');
        setChamadas([]);
      }
    }
  }

  async function carregarChamadaDoTreino(eventoId: string) {
    const { data } = await supabase
      .from('chamadas_treino')
      .select('*')
      .eq('evento_id', eventoId);
    setChamadas(data || []);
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
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    mostrarFeedback('Atleta adicionado à turma.');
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
    mostrarFeedback('Treino criado! Marque a chamada abaixo.');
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
    const { error } = await supabase.from('chamadas_treino').upsert(
      {
        evento_id: treinoSelecionadoId,
        aluno_id: alunoId,
        status,
        origem: 'professor',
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

  async function confirmarListaTreino() {
    if (!userId || !treinoSelecionadoId) return;
    if (modoCorrecao && !motivoCorrecao.trim()) {
      setErro('Informe o motivo da correção antes de salvar.');
      return;
    }

    setErro('');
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
    await carregarDetalhesDaTurma(turmaSelecionadaId);
    mostrarFeedback('Lista de presença confirmada e travada para relatório!');
  }

  function copiarListaConfirmada() {
    const turmaAtual = turmas.find((t) => t.id === turmaSelecionadaId);
    const treinoAtual = treinosDaTurma.find((t) => t.id === treinoSelecionadoId);
    if (!turmaAtual || !treinoAtual) return;

    const linhas = alunosDaTurma.map((aluno) => {
      const reg = chamadas.find((c) => c.aluno_id === aluno.id);
      const st = reg ? reg.status.toUpperCase() : 'AUSENTE';
      return `- ${aluno.nome_completo} (${aluno.posicao || 'Atleta'}): ${st}`;
    });

    const totalPresentes = chamadas.filter((c) => c.status === 'presente').length;
    const texto = [
      `LISTA DE FREQUÊNCIA - JOACA RUGBY CLUBE`,
      `Projeto: ${turmaAtual.projeto_vinculado || 'Clube'}`,
      `Turma: ${turmaAtual.nome}`,
      `Treino: ${treinoAtual.titulo}`,
      `Local: ${treinoAtual.local}`,
      `Data/Hora: ${new Date(treinoAtual.data_hora).toLocaleString('pt-BR')}`,
      `Status da Lista: ${treinoAtual.status_treino.toUpperCase()}`,
      `Total Presentes: ${totalPresentes}/${alunosDaTurma.length}`,
      ``,
      ...linhas,
    ].join('\n');

    navigator.clipboard.writeText(texto);
    mostrarFeedback('Lista de frequência copiada!');
  }

  function mostrarFeedback(msg: string) {
    setAviso(msg);
    setTimeout(() => setAviso(''), 3500);
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando turmas...</div>;
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-red-400">Área Exclusiva para Professores e Comissão</h1>
        <Link href="/" className="bg-zinc-800 px-4 py-2 rounded-lg text-sm">
          Voltar para Início
        </Link>
      </div>
    );
  }

  const treinoAtual = treinosDaTurma.find((t) => t.id === treinoSelecionadoId);
  const listaBloqueada = treinoAtual?.status_treino === 'confirmado' && !modoCorrecao;

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Turmas, Alunos & Chamada</h1>
            <p className="text-xs text-zinc-400">
              Gestão de Elenco Adulto (Masculino / Feminino) e Frequência Oficial
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/painel"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              🩺 Painel Técnico
            </Link>
            <Link
                  href="/relatorios"
                  className="text-xs sm:text-sm bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/30 px-3 py-1.5 rounded-lg font-medium transition"
                >
                  📊 Relatórios
                </Link>
            <Link
              href="/"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              ← Início
            </Link>
          </div>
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

        {/* SEÇÃO 1: SELETOR E CRIAÇÃO DE TURMAS */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs text-zinc-400 mb-1">Turma Ativa</label>
              <select
                value={turmaSelecionadaId}
                onChange={(e) => setTurmaSelecionadaId(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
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
              className="bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-4 py-2.5 rounded-lg self-end transition"
            >
              {mostrarFormTurma ? 'Cancelar' : '+ Nova Turma'}
            </button>
          </div>

          {mostrarFormTurma && (
            <form onSubmit={criarTurma} className="pt-4 border-t border-zinc-800 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nome da Turma</label>
                  <input
                    type="text"
                    required
                    value={nomeTurma}
                    onChange={(e) => setNomeTurma(e.target.value)}
                    placeholder="Ex: Adulto Masculino XV, Adulto Feminino Sevens"
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Categoria</label>
                  <select
                    value={categoriaTurma}
                    onChange={(e) => setCategoriaTurma(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-sm text-white"
                  >
                    <option value="adulto_masculino">Adulto Masculino</option>
                    <option value="adulto_feminino">Adulto Feminino</option>
                    <option value="misto">Misto / Treino Integrado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Local Padrão</label>
                  <input
                    type="text"
                    required
                    value={localTurma}
                    onChange={(e) => setLocalTurma(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Dias e Horários</label>
                  <input
                    type="text"
                    value={horariosTurma}
                    onChange={(e) => setHorariosTurma(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Projeto Vinculado (Opcional)</label>
                  <input
                    type="text"
                    value={projetoTurma}
                    onChange={(e) => setProjetoTurma(e.target.value)}
                    placeholder="Ex: PIE Alto Rendimento"
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-4 py-2 rounded-lg"
              >
                Salvar Turma
              </button>
            </form>
          )}
        </section>

        {turmaSelecionadaId && (
          <>
            {/* SEÇÃO 2: CADASTRAR ALUNOS NA TURMA */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold">
                Atletas da Turma ({alunosDaTurma.length})
              </h2>

              <form
                onSubmit={cadastrarEVincularAluno}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-zinc-800/40 p-3 rounded-xl"
              >
                <input
                  type="text"
                  required
                  value={nomeAluno}
                  onChange={(e) => setNomeAluno(e.target.value)}
                  placeholder="Nome completo do atleta"
                  className="md:col-span-2 rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={posicaoAluno}
                  onChange={(e) => setPosicaoAluno(e.target.value)}
                  placeholder="Posição (Ex: Pilar, Ponta)"
                  className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-2">
                  <select
                    value={sexoAluno}
                    onChange={(e) => setSexoAluno(e.target.value)}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 px-2 py-2 text-xs text-white"
                  >
                    <option value="M">Masc</option>
                    <option value="F">Fem</option>
                  </select>
                  <button
                    type="submit"
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-3 py-2 rounded-lg"
                  >
                    + Cadastrar
                  </button>
                </div>
              </form>

              {/* Atalho para adicionar atleta já cadastrado em outra turma */}
              {todosAlunos.length > alunosDaTurma.length && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-zinc-400">Ou vincular atleta já cadastrado:</span>
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        vincularAlunoExistente(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">Selecionar atleta...</option>
                    {todosAlunos
                      .filter((a) => !alunosDaTurma.some((ta) => ta.id === a.id))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nome_completo} ({a.posicao || 'Sem posição'})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {alunosDaTurma.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {alunosDaTurma.map((a) => (
                    <span
                      key={a.id}
                      className="text-xs bg-zinc-800 border border-zinc-700 px-2.5 py-1 rounded-full text-zinc-200"
                    >
                      {a.nome_completo}
                      {a.posicao ? ` • ${a.posicao}` : ''}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* SEÇÃO 3: CRIAR TREINO E FAZER LISTA DE PRESENÇA */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Lista de Presença por Treino</h2>
                {treinoAtual && (
                  <button
                    onClick={copiarListaConfirmada}
                    className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg"
                  >
                    📋 Copiar Lista
                  </button>
                )}
              </div>

              {/* Criar novo treino rápido para esta turma */}
              <form
                onSubmit={criarTreinoParaTurma}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-zinc-800/40 p-3 rounded-xl"
              >
                <input
                  type="text"
                  required
                  value={tituloTreino}
                  onChange={(e) => setTituloTreino(e.target.value)}
                  placeholder="Ex: Treino Tático XV"
                  className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={localTreino}
                  onChange={(e) => setLocalTreino(e.target.value)}
                  placeholder="Local"
                  className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-white"
                />
                <input
                  type="datetime-local"
                  required
                  value={dataHoraTreino}
                  onChange={(e) => setDataHoraTreino(e.target.value)}
                  className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="bg-sky-600 hover:bg-sky-500 text-xs font-semibold px-3 py-2 rounded-lg"
                >
                  + Novo Treino
                </button>
              </form>

              {/* Seletor do Treino para Chamada */}
              {treinosDaTurma.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  Crie um treino acima para abrir a lista de chamada desta turma.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <select
                      value={treinoSelecionadoId}
                      onChange={(e) => setTreinoSelecionadoId(e.target.value)}
                      className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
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
                        className="text-xs bg-amber-600/20 text-amber-300 border border-amber-500/40 px-3 py-2 rounded-lg"
                      >
                        ✏️ Corrigir Lista
                      </button>
                    )}
                  </div>

                  {treinoAtual?.motivo_alteracao && (
                    <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 p-2.5 rounded-lg">
                      Última correção registrada: {treinoAtual.motivo_alteracao}
                    </p>
                  )}

                  {/* Lista de Alunos para Marcar Presença */}
                  {alunosDaTurma.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      Cadastre os atletas desta turma na seção acima para fazer a chamada.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden">
                      {alunosDaTurma.map((aluno) => {
                        const reg = chamadas.find((c) => c.aluno_id === aluno.id);
                        return (
                          <div
                            key={aluno.id}
                            className="p-3 bg-zinc-900/80 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-white">{aluno.nome_completo}</p>
                              <p className="text-xs text-zinc-400">
                                {aluno.posicao || 'Atleta'} •{' '}
                                <span className="text-zinc-200 font-medium">
                                  {reg ? reg.status.toUpperCase() : 'NÃO MARCADO'}
                                </span>
                              </p>
                            </div>

                            <div className="flex gap-1.5">
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'presente')}
                                className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                                  reg?.status === 'presente'
                                    ? 'bg-emerald-600 border-emerald-500 text-white'
                                    : 'bg-zinc-800 border-zinc-700 text-zinc-300 disabled:opacity-40'
                                }`}
                              >
                                Presente
                              </button>
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'justificado')}
                                className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                                  reg?.status === 'justificado'
                                    ? 'bg-amber-600 border-amber-500 text-white'
                                    : 'bg-zinc-800 border-zinc-700 text-zinc-300 disabled:opacity-40'
                                }`}
                              >
                                Justificado
                              </button>
                              <button
                                disabled={listaBloqueada}
                                onClick={() => marcarChamada(aluno.id, 'ausente')}
                                className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                                  reg?.status === 'ausente'
                                    ? 'bg-red-600 border-red-500 text-white'
                                    : 'bg-zinc-800 border-zinc-700 text-zinc-300 disabled:opacity-40'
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

                  {/* Campo de Motivo (se estiver corrigindo) + Botão Confirmar Lista */}
                  {!listaBloqueada && alunosDaTurma.length > 0 && (
                    <div className="space-y-3 pt-2">
                      {modoCorrecao && (
                        <div>
                          <label className="block text-xs text-amber-300 mb-1">
                            Motivo obrigatório da correção:
                          </label>
                          <input
                            type="text"
                            required
                            value={motivoCorrecao}
                            onChange={(e) => setMotivoCorrecao(e.target.value)}
                            placeholder="Ex: Atleta chegou após o início, erro de lançamento..."
                            className="w-full rounded-lg bg-zinc-800 border border-amber-500/50 p-2.5 text-xs text-white"
                          />
                        </div>
                      )}

                      <button
                        onClick={confirmarListaTreino}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg text-sm transition"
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
      </div>
    </div>
  );
}