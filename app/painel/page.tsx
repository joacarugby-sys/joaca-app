'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type PerfilAtleta = {
  id: string;
  nome_completo: string;
  email: string;
  role: string;
  posicao: string | null;
  telefone: string | null;
  status_saude: 'disponivel' | 'observacao' | 'lesionado';
};

type TreinoExtra = {
  id: string;
  atleta_id: string;
  data_treino: string;
  modalidade: string;
  duracao_minutos: number;
  pse: number;
  carga_interna: number;
  observacoes: string | null;
};

type Evento = {
  id: string;
  titulo: string;
  tipo: string;
  local: string;
  data_hora: string;
};

type Presenca = {
  id: string;
  evento_id: string;
  atleta_id: string;
  status: 'confirmado' | 'presente' | 'ausente' | 'justificado';
  justificativa: string | null;
};

type Lesao = {
  id: string;
  atleta_id: string;
  data_ocorrencia: string;
  regiao_corpo: string;
  tipo_dor: string | null;
  gravidade: number;
  status: 'aberta' | 'em_tratamento' | 'liberado';
  descricao_atleta: string | null;
  parecer_fisio: string | null;
  previsao_retorno: string | null;
};

export default function PainelStaffPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [autorizado, setAutorizado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState<'elenco' | 'chamada' | 'fisio'>('elenco');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Dados consolidados
  const [atletas, setAtletas] = useState<PerfilAtleta[]>([]);
  const [treinos, setTreinos] = useState<TreinoExtra[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [eventoSelecionadoId, setEventoSelecionadoId] = useState<string>('');
  const [presencas, setPresencas] = useState<Presenca[]>([]);
  const [lesoes, setLesoes] = useState<Lesao[]>([]);

  // Edição de prontuário de lesão (Fisio)
  const [lesaoEditandoId, setLesaoEditandoId] = useState<string | null>(null);
  const [parecerTexto, setParecerTexto] = useState('');
  const [statusLesao, setStatusLesao] = useState<'aberta' | 'em_tratamento' | 'liberado'>('em_tratamento');
  const [previsaoRetorno, setPrevisaoRetorno] = useState('');
  const [salvandoFisio, setSalvandoFisio] = useState(false);

  useEffect(() => {
    async function verificarEInicializar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data: meuPerfil } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(meuPerfil?.role || '');
      if (!isStaff) {
        setAutorizado(false);
        setCarregando(false);
        return;
      }

      setAutorizado(true);
      await carregarTudo();
      setCarregando(false);
    }
    verificarEInicializar();
  }, [router]);

  async function carregarTudo() {
    setErro('');
    const seteDiasAtras = new Date();
    seteDiasAtras.setDate(seteDiasAtras.getDate() - 7);
    const dataCorte = seteDiasAtras.toISOString().split('T')[0];

    const [resProfiles, resTreinos, resEventos, resPresencas, resLesoes] = await Promise.all([
      supabase.from('profiles').select('*').order('nome_completo', { ascending: true }),
      supabase
        .from('treinos_extras')
        .select('*')
        .gte('data_treino', dataCorte)
        .order('criado_em', { ascending: false }),
      supabase.from('eventos').select('*').order('data_hora', { ascending: false }),
      supabase.from('presencas').select('*'),
      supabase.from('lesoes').select('*').order('data_ocorrencia', { ascending: false }),
    ]);

    if (resProfiles.error) setErro(resProfiles.error.message);
    if (resProfiles.data) setAtletas(resProfiles.data);
    if (resTreinos.data) setTreinos(resTreinos.data);
    if (resEventos.data) {
      setEventos(resEventos.data);
      if (resEventos.data.length > 0 && !eventoSelecionadoId) {
        setEventoSelecionadoId(resEventos.data[0].id);
      }
    }
    if (resPresencas.data) setPresencas(resPresencas.data);
    if (resLesoes.data) setLesoes(resLesoes.data);
  }

  async function alterarStatusSaude(
    atletaId: string,
    novoStatus: 'disponivel' | 'observacao' | 'lesionado'
  ) {
    setErro('');
    const { error } = await supabase
      .from('profiles')
      .update({ status_saude: novoStatus })
      .eq('id', atletaId);

    if (error) {
      setErro('Erro ao atualizar status de saúde: ' + error.message);
    } else {
      setAviso('Status de saúde atualizado.');
      setTimeout(() => setAviso(''), 2500);
      await carregarTudo();
    }
  }

  async function marcarPresencaStaff(
    atletaId: string,
    status: 'presente' | 'ausente' | 'justificado'
  ) {
    if (!eventoSelecionadoId) return;
    setErro('');
    const { error } = await supabase.from('presencas').upsert(
      {
        evento_id: eventoSelecionadoId,
        atleta_id: atletaId,
        status,
        registrado_em: new Date().toISOString(),
      },
      { onConflict: 'evento_id,atleta_id' }
    );

    if (error) {
      setErro('Erro ao registrar chamada: ' + error.message);
    } else {
      await carregarTudo();
    }
  }

  function abrirEdicaoLesao(lesao: Lesao) {
    setLesaoEditandoId(lesao.id);
    setParecerTexto(lesao.parecer_fisio || '');
    setStatusLesao(lesao.status);
    setPrevisaoRetorno(lesao.previsao_retorno || '');
  }

  async function salvarParecerFisio(lesao: Lesao) {
    if (!userId) return;
    setSalvandoFisio(true);
    setErro('');

    const { error } = await supabase
      .from('lesoes')
      .update({
        parecer_fisio: parecerTexto,
        status: statusLesao,
        previsao_retorno: previsaoRetorno || null,
        atualizado_por: userId,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', lesao.id);

    if (error) {
      setErro('Erro ao salvar parecer: ' + error.message);
    } else {
      // Atualiza automaticamente o status de saúde do atleta conforme o parecer
      const novoStatusAtleta =
        statusLesao === 'liberado'
          ? 'disponivel'
          : statusLesao === 'em_tratamento'
          ? 'lesionado'
          : 'observacao';

      await supabase
        .from('profiles')
        .update({ status_saude: novoStatusAtleta })
        .eq('id', lesao.atleta_id);

      setLesaoEditandoId(null);
      setAviso('Parecer clínico salvo e status do atleta sincronizado.');
      setTimeout(() => setAviso(''), 3000);
      await carregarTudo();
    }
    setSalvandoFisio(false);
  }

  function copiarRelatorioPresenca() {
    const ev = eventos.find((e) => e.id === eventoSelecionadoId);
    if (!ev) return;

    const linhas = atletas.map((a) => {
      const p = presencas.find(
        (item) => item.evento_id === eventoSelecionadoId && item.atleta_id === a.id
      );
      const st = p ? p.status.toUpperCase() : 'SEM REGISTRO';
      return `- ${a.nome_completo} (${a.posicao || 'Sem posição'}): ${st}`;
    });

    const texto = `LISTA DE PRESENÇA - JOACA RUGBY (PIE ALTO RENDIMENTO)\nEvento: ${ev.titulo}\nLocal: ${ev.local}\nData: ${new Date(ev.data_hora).toLocaleString('pt-BR')}\n\n${linhas.join('\n')}`;
    navigator.clipboard.writeText(texto);
    setAviso('Lista de presença copiada para a área de transferência!');
    setTimeout(() => setAviso(''), 3000);
  }

  function badgeSaude(status: string) {
    if (status === 'lesionado') return 'bg-red-500/20 text-red-300 border-red-500/40';
    if (status === 'observacao') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando painel técnico...</div>;
  }

  if (!autorizado) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-red-400">Acesso Restrito à Comissão Técnica</h1>
        <p className="text-sm text-zinc-400 max-w-md">
          Esta área é exclusiva para treinadores, fisioterapeutas e administradores do Joaca Rugby Clube.
        </p>
        <Link href="/" className="bg-zinc-800 hover:bg-zinc-700 px-4 py-2 rounded-lg text-sm">
          Voltar para Início
        </Link>
      </div>
    );
  }

  const totalDisponiveis = atletas.filter((a) => a.status_saude === 'disponivel').length;
  const totalObservacao = atletas.filter((a) => a.status_saude === 'observacao').length;
  const totalLesionados = atletas.filter((a) => a.status_saude === 'lesionado').length;

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">
              Comissão Técnica & Fisioterapia
            </h1>
            <p className="text-xs text-zinc-400">
              Monitoramento de Carga, Frequência e Saúde • PIE Alto Rendimento
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/calendario"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              📅 Calendário
            </Link>
            <Link
              href="/"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              ← Início
            </Link>
          </div>
        </header>

        {/* Resumo Rápido do Elenco */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Disponíveis</p>
            <p className="text-2xl font-bold text-emerald-400 mt-1">{totalDisponiveis}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Em Observação</p>
            <p className="text-2xl font-bold text-amber-400 mt-1">{totalObservacao}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Lesionados</p>
            <p className="text-2xl font-bold text-red-400 mt-1">{totalLesionados}</p>
          </div>
        </div>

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

        {/* Navegação por Abas */}
        <div className="flex gap-2 border-b border-zinc-800 pb-2">
          <button
            onClick={() => setAbaAtiva('elenco')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              abaAtiva === 'elenco'
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            Elenco & Carga (7d)
          </button>
          <button
            onClick={() => setAbaAtiva('chamada')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              abaAtiva === 'chamada'
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            Lista de Chamada (PIE)
          </button>
          <button
            onClick={() => setAbaAtiva('fisio')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              abaAtiva === 'fisio'
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            Fisioterapia ({lesoes.filter((l) => l.status !== 'liberado').length})
          </button>
        </div>

        {/* ABA 1: ELENCO & CARGA INTERNA */}
        {abaAtiva === 'elenco' && (
          <section className="space-y-3">
            {atletas.map((atleta) => {
              const treinosAtleta = treinos.filter((t) => t.atleta_id === atleta.id);
              const carga7d = treinosAtleta.reduce((acc, t) => acc + (t.carga_interna || 0), 0);
              const minutos7d = treinosAtleta.reduce((acc, t) => acc + (t.duracao_minutos || 0), 0);

              return (
                <div
                  key={atleta.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-white">{atleta.nome_completo}</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border capitalize ${badgeSaude(
                          atleta.status_saude
                        )}`}
                      >
                        {atleta.status_saude}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {atleta.posicao || 'Posição não informada'} • {atleta.email}
                    </p>
                    <p className="text-xs text-emerald-400 mt-1.5">
                      Últimos 7 dias: <strong>{treinosAtleta.length}</strong> treinos extras •{' '}
                      <strong>{minutos7d} min</strong> • Carga Interna:{' '}
                      <strong>{carga7d} UA</strong>
                    </p>
                  </div>

                  {/* Controle Rápido de Status de Saúde */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={atleta.status_saude}
                      onChange={(e) =>
                        alterarStatusSaude(
                          atleta.id,
                          e.target.value as 'disponivel' | 'observacao' | 'lesionado'
                        )
                      }
                      className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="disponivel">🟢 Disponível</option>
                      <option value="observacao">🟡 Em Observação</option>
                      <option value="lesionado">🔴 Lesionado</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* ABA 2: LISTA DE CHAMADA & FREQUÊNCIA */}
        {abaAtiva === 'chamada' && (
          <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-1">Selecione o Evento / Treino</label>
                <select
                  value={eventoSelecionadoId}
                  onChange={(e) => setEventoSelecionadoId(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                >
                  {eventos.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {new Date(ev.data_hora).toLocaleDateString('pt-BR')} — {ev.titulo} ({ev.local})
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={copiarRelatorioPresenca}
                className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold px-4 py-2.5 rounded-lg self-end transition"
              >
                📋 Copiar Lista (FESPORTE)
              </button>
            </div>

            {eventos.length === 0 ? (
              <p className="text-sm text-zinc-400">Nenhum evento cadastrado ainda.</p>
            ) : (
              <div className="divide-y divide-zinc-800">
                {atletas.map((atleta) => {
                  const reg = presencas.find(
                    (p) => p.evento_id === eventoSelecionadoId && p.atleta_id === atleta.id
                  );

                  return (
                    <div
                      key={atleta.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">{atleta.nome_completo}</p>
                        <p className="text-xs text-zinc-400">
                          {atleta.posicao || 'Atleta'} • Status:{' '}
                          <span className="text-zinc-200 font-medium">
                            {reg ? reg.status : 'Pendente'}
                          </span>
                          {reg?.justificativa ? ` (${reg.justificativa})` : ''}
                        </p>
                      </div>

                      <div className="flex gap-1.5">
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'presente')}
                          className={`text-xs px-2.5 py-1 rounded border transition ${
                            reg?.status === 'presente'
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                          }`}
                        >
                          Presente
                        </button>
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'justificado')}
                          className={`text-xs px-2.5 py-1 rounded border transition ${
                            reg?.status === 'justificado'
                              ? 'bg-amber-600 border-amber-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                          }`}
                        >
                          Justificado
                        </button>
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'ausente')}
                          className={`text-xs px-2.5 py-1 rounded border transition ${
                            reg?.status === 'ausente'
                              ? 'bg-red-600 border-red-500 text-white'
                              : 'bg-zinc-800 border-zinc-700 text-zinc-300'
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
          </section>
        )}

        {/* ABA 3: PRONTUÁRIO DE FISIOTERAPIA */}
        {abaAtiva === 'fisio' && (
          <section className="space-y-4">
            {lesoes.length === 0 ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">
                Nenhuma lesão reportada pelos atletas até o momento.
              </div>
            ) : (
              lesoes.map((lesao) => {
                const atleta = atletas.find((a) => a.id === lesao.atleta_id);
                const emEdicao = lesaoEditandoId === lesao.id;

                return (
                  <div
                    key={lesao.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-white">
                          {atleta?.nome_completo || 'Atleta'} — {lesao.regiao_corpo}
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Data: {lesao.data_ocorrencia} • Tipo: {lesao.tipo_dor || 'Não informado'} •
                          Dor/Gravidade: <strong>{lesao.gravidade}/5</strong>
                        </p>
                      </div>
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full border capitalize ${
                          lesao.status === 'liberado'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : lesao.status === 'em_tratamento'
                            ? 'bg-red-500/20 text-red-300 border-red-500/40'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {lesao.status.replace('_', ' ')}
                      </span>
                    </div>

                    {lesao.descricao_atleta && (
                      <p className="text-xs text-zinc-300 bg-zinc-800/60 p-3 rounded-lg">
                        <strong>Relato do atleta:</strong> {lesao.descricao_atleta}
                      </p>
                    )}

                    {lesao.parecer_fisio && !emEdicao && (
                      <div className="text-xs text-sky-200 bg-sky-950/40 border border-sky-800/50 p-3 rounded-lg">
                        <strong>Parecer Fisioterapia:</strong> {lesao.parecer_fisio}
                        {lesao.previsao_retorno && (
                          <span className="block mt-1 text-sky-400">
                            Previsão de retorno: {lesao.previsao_retorno}
                          </span>
                        )}
                      </div>
                    )}

                    {!emEdicao ? (
                      <button
                        onClick={() => abrirEdicaoLesao(lesao)}
                        className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg transition"
                      >
                        🩺 Atualizar Parecer / Evolução
                      </button>
                    ) : (
                      <div className="pt-3 border-t border-zinc-800 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-zinc-400 mb-1">Status Clínico</label>
                            <select
                              value={statusLesao}
                              onChange={(e) => setStatusLesao(e.target.value as any)}
                              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-xs text-white"
                            >
                              <option value="aberta">Aberta (Aguardando avaliação)</option>
                              <option value="em_tratamento">Em Tratamento (Afastado)</option>
                              <option value="liberado">Liberado para Treino/Jogo</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-zinc-400 mb-1">Previsão de Retorno</label>
                            <input
                              type="date"
                              value={previsaoRetorno}
                              onChange={(e) => setPrevisaoRetorno(e.target.value)}
                              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-xs text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">Parecer / Conduta Fisioterapêutica</label>
                          <textarea
                            rows={3}
                            value={parecerTexto}
                            onChange={(e) => setParecerTexto(e.target.value)}
                            placeholder="Diagnóstico funcional, conduta, restrições de impacto..."
                            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2 text-xs text-white"
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => salvarParecerFisio(lesao)}
                            disabled={salvandoFisio}
                            className="bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-4 py-2 rounded-lg"
                          >
                            {salvandoFisio ? 'Salvando...' : 'Salvar Parecer'}
                          </button>
                          <button
                            onClick={() => setLesaoEditandoId(null)}
                            className="bg-zinc-800 hover:bg-zinc-700 text-xs px-4 py-2 rounded-lg"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}
      </div>
    </div>
  );
}