'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Lesao = {
  id: string;
  atleta_id: string;
  regiao_corpo: string;
  descricao: string | null;
  gravidade: string | null;
  status: 'aberta' | 'em_tratamento' | 'recuperada';
  rtp_status: 'afastado' | 'transicao_sem_contato' | 'liberado_restricao' | 'alta_clinica';
  previsao_retorno: string | null;
  protocolo_exercicios: string | null;
  mecanismo_lesao: string | null;
  data_ocorrencia: string;
};

type EvolucaoClinica = {
  id: string;
  lesao_id: string;
  profissional_id: string;
  data_atendimento: string;
  eva_dor: number | null;
  rtp_momento: string | null;
  conduta_clinica: string;
};

type PerfilAtleta = {
  id: string;
  nome_completo: string;
  posicao: string | null;
};

const RTP_CONFIG: Record<
  Lesao['rtp_status'],
  { label: string; badge: string; descricao: string }
> = {
  afastado: {
    label: '🔴 DM / Afastado',
    badge: 'bg-red-600/25 text-red-300 border-red-500/50',
    descricao: 'Vetado de treinos em campo e contato. Apenas fisioterapia.',
  },
  transicao_sem_contato: {
    label: '🟠 Transição (Sem Contato)',
    badge: 'bg-amber-600/25 text-amber-300 border-amber-500/50',
    descricao: 'Liberado para corrida e físico; proibido tackle, ruck e scrum.',
  },
  liberado_restricao: {
    label: '🟡 Liberado c/ Restrição',
    badge: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40',
    descricao: 'Treina parcialmente ou com controle de minutos/carga.',
  },
  alta_clinica: {
    label: '🟢 Alta Clínica (100% Apto)',
    badge: 'bg-emerald-600/25 text-emerald-300 border-emerald-500/50',
    descricao: 'Liberado integralmente para treinos e jogos.',
  },
};

export default function LesoesPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string>('atleta');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [lesoes, setLesoes] = useState<Lesao[]>([]);
  const [perfisMap, setPerfisMap] = useState<Record<string, PerfilAtleta>>({});
  const [atletas, setAtletas] = useState<PerfilAtleta[]>([]);
  const [evolucoesPorLesao, setEvolucoesPorLesao] = useState<
    Record<string, EvolucaoClinica[]>
  >({});
  const [filtroRtp, setFiltroRtp] = useState<string>('ativas');

  // Formulário de abertura de lesão/queixa
  const [mostrarFormNova, setMostrarFormNova] = useState(false);
  const [atletaSelecionadoId, setAtletaSelecionadoId] = useState('');
  const [regiaoCorpo, setRegiaoCorpo] = useState('Ombro');
  const [mecanismo, setMecanismo] = useState('contato_jogo');
  const [gravidade, setGravidade] = useState('moderada');
  const [rtpInicial, setRtpInicial] = useState<Lesao['rtp_status']>('afastado');
  const [descricao, setDescricao] = useState('');
  const [salvandoNova, setSalvandoNova] = useState(false);

  // Painel de gestão clínica aberto para uma lesão específica
  const [lesaoExpandidaId, setLesaoExpandidaId] = useState<string | null>(null);
  const [editRtp, setEditRtp] = useState<Lesao['rtp_status']>('afastado');
  const [editPrevisao, setEditPrevisao] = useState('');
  const [editProtocolo, setEditProtocolo] = useState('');

  // Formulário de nova evolução / sessão de fisioterapia
  const [evaDor, setEvaDor] = useState(4);
  const [condutaClinica, setCondutaClinica] = useState('');
  const [salvandoEvolucao, setSalvandoEvolucao] = useState(false);

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);

  useEffect(() => {
    async function inicializar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);
      setAtletaSelecionadoId(user.id);

      const { data: perfil } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const papel = perfil?.role || 'atleta';
      setRole(papel);

      const staff = ['treinador', 'fisioterapeuta', 'admin'].includes(papel);

      // Carrega perfis para exibir nomes sem ambiguidade de FK no Supabase
      const { data: listaPerfis } = await supabase
        .from('profiles')
        .select('id, nome_completo, posicao')
        .order('nome_completo', { ascending: true });

      if (listaPerfis) {
        setAtletas(listaPerfis);
        const mapa: Record<string, PerfilAtleta> = {};
        listaPerfis.forEach((p: PerfilAtleta) => {
          mapa[p.id] = p;
        });
        setPerfisMap(mapa);
        if (staff && listaPerfis.length > 0) {
          setAtletaSelecionadoId(listaPerfis[0].id);
        }
      }

      await carregarLesoesEEvolucoes(user.id, staff);
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  async function carregarLesoesEEvolucoes(uid: string, staff: boolean) {
    setErro('');
    let query = supabase
      .from('lesoes')
      .select('*')
      .order('data_ocorrencia', { ascending: false });

    if (!staff) {
      query = query.eq('atleta_id', uid);
    }

    const { data: listaLesoes, error } = await query;
    if (error) {
      setErro('Erro ao carregar registros médicos: ' + error.message);
      return;
    }

    const registros = (listaLesoes as Lesao[]) || [];
    setLesoes(registros);

    if (registros.length > 0) {
      const { data: listaEv } = await supabase
        .from('lesoes_evolucoes')
        .select('*')
        .in(
          'lesao_id',
          registros.map((r) => r.id)
        )
        .order('data_atendimento', { ascending: false })
        .order('criado_em', { ascending: false });

      if (listaEv) {
        const mapa: Record<string, EvolucaoClinica[]> = {};
        (listaEv as EvolucaoClinica[]).forEach((ev) => {
          if (!mapa[ev.lesao_id]) mapa[ev.lesao_id] = [];
          mapa[ev.lesao_id].push(ev);
        });
        setEvolucoesPorLesao(mapa);
      }
    } else {
      setEvolucoesPorLesao({});
    }
  }

  async function registrarNovaLesao(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSalvandoNova(true);
    setErro('');

    const alvoAtletaId = isStaff ? atletaSelecionadoId : userId;
    const statusGeral =
      rtpInicial === 'alta_clinica'
        ? 'recuperada'
        : isStaff
        ? 'em_tratamento'
        : 'aberta';

    const { error } = await supabase.from('lesoes').insert({
      atleta_id: alvoAtletaId,
      regiao_corpo: regiaoCorpo,
      mecanismo_lesao: mecanismo,
      gravidade,
      status: statusGeral,
      rtp_status: rtpInicial,
      descricao: descricao.trim() || null,
      data_ocorrencia: new Date().toISOString().slice(0, 10),
    });

    if (error) {
      setErro('Erro ao registrar lesão: ' + error.message);
    } else {
      setDescricao('');
      setMostrarFormNova(false);
      setAviso('Registro clínico salvo com sucesso!');
      setTimeout(() => setAviso(''), 3500);
      await carregarLesoesEEvolucoes(userId, isStaff);
    }
    setSalvandoNova(false);
  }

  function abrirGestaoClinica(lesao: Lesao) {
    if (lesaoExpandidaId === lesao.id) {
      setLesaoExpandidaId(null);
      return;
    }
    setLesaoExpandidaId(lesao.id);
    setEditRtp(lesao.rtp_status || 'afastado');
    setEditPrevisao(lesao.previsao_retorno || '');
    setEditProtocolo(lesao.protocolo_exercicios || '');
    setCondutaClinica('');
  }

  async function salvarAtualizacaoClinica(lesaoId: string) {
    if (!userId || !isStaff) return;
    setErro('');

    const novoStatusGeral =
      editRtp === 'alta_clinica' ? 'recuperada' : 'em_tratamento';

    const { error } = await supabase
      .from('lesoes')
      .update({
        rtp_status: editRtp,
        status: novoStatusGeral,
        previsao_retorno: editPrevisao || null,
        protocolo_exercicios: editProtocolo.trim() || null,
      })
      .eq('id', lesaoId);

    if (error) {
      setErro('Erro ao atualizar protocolo: ' + error.message);
      return;
    }

    setAviso('Status RTP e protocolo de reabilitação atualizados!');
    setTimeout(() => setAviso(''), 3500);
    await carregarLesoesEEvolucoes(userId, isStaff);
  }

  async function registrarEvolucaoSessao(e: React.FormEvent, lesaoId: string) {
    e.preventDefault();
    if (!userId || !isStaff || !condutaClinica.trim()) return;
    setSalvandoEvolucao(true);
    setErro('');

    const { error } = await supabase.from('lesoes_evolucoes').insert({
      lesao_id: lesaoId,
      profissional_id: userId,
      data_atendimento: new Date().toISOString().slice(0, 10),
      eva_dor: Number(evaDor),
      rtp_momento: RTP_CONFIG[editRtp].label,
      conduta_clinica: condutaClinica.trim(),
    });

    if (error) {
      setErro('Erro ao registrar evolução: ' + error.message);
    } else {
      setCondutaClinica('');
      setAviso('Atendimento clínico adicionado ao prontuário!');
      setTimeout(() => setAviso(''), 3500);
      await carregarLesoesEEvolucoes(userId, isStaff);
    }
    setSalvandoEvolucao(false);
  }

  if (carregando) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white p-6">
        Carregando departamento médico...
      </div>
    );
  }

  const lesoesFiltradas = lesoes.filter((l) => {
    if (filtroRtp === 'ativas') {
      return l.rtp_status !== 'alta_clinica' && l.status !== 'recuperada';
    }
    if (filtroRtp === 'altas') {
      return l.rtp_status === 'alta_clinica' || l.status === 'recuperada';
    }
    return true;
  });

  const qtdAfastados = lesoes.filter((l) => l.rtp_status === 'afastado').length;
  const qtdTransicao = lesoes.filter(
    (l) => l.rtp_status === 'transicao_sem_contato'
  ).length;
  const qtdRestricao = lesoes.filter(
    (l) => l.rtp_status === 'liberado_restricao'
  ).length;

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">
              🩺 Departamento Médico & Retorno ao Esporte (RTP)
            </h1>
            <p className="text-xs text-zinc-400">
              Fisioterapia Joaca Rugby • Prontuário de Reabilitação e Prontidão
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isStaff && (
              <Link
                href="/escalacao"
                className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg transition"
              >
                🏉 Ver na Escalação
              </Link>
            )}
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

        {/* PAINEL DE RESUMO DO ELENCO PARA O FISIOTERAPEUTA */}
        {isStaff && (
          <section className="grid grid-cols-3 gap-3">
            <div className="bg-zinc-900 border border-red-500/40 rounded-xl p-3 text-center">
              <p className="text-[11px] text-red-300 font-bold uppercase">
                🔴 DM / Afastados
              </p>
              <p className="text-2xl font-bold text-white mt-1">{qtdAfastados}</p>
            </div>
            <div className="bg-zinc-900 border border-amber-500/40 rounded-xl p-3 text-center">
              <p className="text-[11px] text-amber-300 font-bold uppercase">
                🟠 Sem Contato
              </p>
              <p className="text-2xl font-bold text-white mt-1">{qtdTransicao}</p>
            </div>
            <div className="bg-zinc-900 border border-yellow-500/40 rounded-xl p-3 text-center">
              <p className="text-[11px] text-yellow-200 font-bold uppercase">
                🟡 Com Restrição
              </p>
              <p className="text-2xl font-bold text-white mt-1">{qtdRestricao}</p>
            </div>
          </section>
        )}

        {/* BARRA DE AÇÕES E FILTROS */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setFiltroRtp('ativas')}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                filtroRtp === 'ativas'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              Em Acompanhamento
            </button>
            <button
              onClick={() => setFiltroRtp('altas')}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                filtroRtp === 'altas'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              Altas Clínicas
            </button>
            <button
              onClick={() => setFiltroRtp('todas')}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                filtroRtp === 'todas'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400'
              }`}
            >
              Histórico Geral
            </button>
          </div>

          <button
            onClick={() => setMostrarFormNova(!mostrarFormNova)}
            className="bg-amber-600 hover:bg-amber-500 text-xs font-bold px-4 py-2 rounded-lg transition"
          >
            {mostrarFormNova
              ? 'Fechar Formulário'
              : isStaff
              ? '+ Abrir Prontuário de Lesão'
              : '+ Reportar Dor / Lesão ao Fisio'}
          </button>
        </div>

        {/* FORMULÁRIO DE NOVA QUEIXA / PRONTUÁRIO */}
        {mostrarFormNova && (
          <form
            onSubmit={registrarNovaLesao}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-emerald-400">
              {isStaff ? 'Novo Registro Clínico de Atleta' : 'Reportar Queixa ou Lesão'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {isStaff && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Atleta</label>
                  <select
                    value={atletaSelecionadoId}
                    onChange={(e) => setAtletaSelecionadoId(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                  >
                    {atletas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nome_completo}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Região do Corpo</label>
                <select
                  value={regiaoCorpo}
                  onChange={(e) => setRegiaoCorpo(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                >
                  <option value="Ombro">Ombro / Clavícula</option>
                  <option value="Joelho">Joelho</option>
                  <option value="Tornozelo / Pé">Tornozelo / Pé</option>
                  <option value="Posterior de Coxa">Posterior de Coxa</option>
                  <option value="Quadríceps / Adutor">Quadríceps / Adutor</option>
                  <option value="Coluna / Lombar">Coluna / Lombar</option>
                  <option value="Cabeça / Concussão">Cabeça / Protocolo Concussão</option>
                  <option value="Punho / Mão">Punho / Mão</option>
                  <option value="Outra Região">Outra Região</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Mecanismo</label>
                <select
                  value={mecanismo}
                  onChange={(e) => setMecanismo(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                >
                  <option value="contato_jogo">Contato / Trauma em Jogo</option>
                  <option value="contato_treino">Contato / Trauma em Treino</option>
                  <option value="sobrecarga">Sobrecarga / Muscular sem contato</option>
                  <option value="outro">Fora de campo / Outro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Estágio Inicial (Semáforo RTP)
                </label>
                <select
                  value={rtpInicial}
                  onChange={(e) => setRtpInicial(e.target.value as Lesao['rtp_status'])}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                >
                  <option value="afastado">🔴 DM / Afastado</option>
                  <option value="transicao_sem_contato">🟠 Transição (Sem Contato)</option>
                  <option value="liberado_restricao">🟡 Liberado com Restrição</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Gravidade Estimada</label>
                <select
                  value={gravidade}
                  onChange={(e) => setGravidade(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                >
                  <option value="leve">Leve (Grau I)</option>
                  <option value="moderada">Moderada (Grau II)</option>
                  <option value="grave">Grave (Grau III / Cirúrgica)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Queixa / Avaliação Inicial
              </label>
              <textarea
                rows={2}
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descreva como ocorreu, limitação de movimento, edema ou diagnóstico..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={salvandoNova}
              className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg text-xs"
            >
              {salvandoNova ? 'Salvando...' : 'Salvar Prontuário'}
            </button>
          </form>
        )}

        {/* LISTA DE PRONTUÁRIOS / LESÕES */}
        <section className="space-y-4">
          {lesoesFiltradas.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">
              Nenhum registro clínico encontrado neste filtro.
            </div>
          ) : (
            lesoesFiltradas.map((lesao) => {
              const rtp = RTP_CONFIG[lesao.rtp_status || 'afastado'];
              const evolucoes = evolucoesPorLesao[lesao.id] || [];
              const expandida = lesaoExpandidaId === lesao.id;
              const nomeAtleta = perfisMap[lesao.atleta_id]?.nome_completo || 'Atleta';

              return (
                <div
                  key={lesao.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${rtp.badge}`}
                        >
                          {rtp.label}
                        </span>
                        <span className="text-xs text-zinc-400">
                          Data:{' '}
                          {new Date(
                            lesao.data_ocorrencia + 'T12:00:00'
                          ).toLocaleDateString('pt-BR')}
                        </span>
                        {lesao.previsao_retorno && (
                          <span className="text-xs bg-zinc-800 text-emerald-300 px-2.5 py-0.5 rounded-full">
                            📅 Previsão Alta:{' '}
                            {new Date(
                              lesao.previsao_retorno + 'T12:00:00'
                            ).toLocaleDateString('pt-BR')}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-white pt-1">
                        {isStaff ? `${nomeAtleta} — ` : ''}
                        {lesao.regiao_corpo}{' '}
                        <span className="text-xs font-normal text-zinc-400">
                          ({lesao.gravidade || 'avaliação'})
                        </span>
                      </h3>

                      <p className="text-xs text-zinc-300">{rtp.descricao}</p>
                      {lesao.descricao && (
                        <p className="text-xs text-zinc-400 pt-1">
                          <strong>Quadro inicial:</strong> {lesao.descricao}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => abrirGestaoClinica(lesao)}
                      className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg font-semibold transition"
                    >
                      {expandida
                        ? 'Fechar Prontuário'
                        : isStaff
                        ? '🩺 Gerenciar / Evoluir'
                        : `📋 Ver Protocolo & Evoluções (${evolucoes.length})`}
                    </button>
                  </div>

                  {/* PROTOCOLO DE EXERCÍCIOS VISÍVEL EM DESTAQUE PARA O ATLETA */}
                  {lesao.protocolo_exercicios && (
                    <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 text-xs space-y-1">
                      <p className="font-bold text-emerald-300 uppercase">
                        🏋️ Protocolo / Exercícios Prescritos pelo Fisioterapeuta:
                      </p>
                      <p className="text-zinc-200 whitespace-pre-line">
                        {lesao.protocolo_exercicios}
                      </p>
                    </div>
                  )}

                  {/* ÁREA EXPANDIDA: GESTÃO DO FISIO + LINHA DO TEMPO DE SESSÕES */}
                  {expandida && (
                    <div className="pt-4 border-t border-zinc-800 space-y-5">
                      {isStaff && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* BLOCO A: ATUALIZAR SEMÁFORO RTP E PROTOCOLO */}
                          <div className="bg-zinc-800/40 border border-zinc-700/60 rounded-xl p-4 space-y-3">
                            <h4 className="text-xs font-bold uppercase text-emerald-400">
                              1. Atualizar Prontidão (RTP) & Protocolo
                            </h4>

                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">
                                Estágio Atual
                              </label>
                              <select
                                value={editRtp}
                                onChange={(e) =>
                                  setEditRtp(e.target.value as Lesao['rtp_status'])
                                }
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-xs text-white"
                              >
                                <option value="afastado">🔴 DM / Afastado</option>
                                <option value="transicao_sem_contato">
                                  🟠 Transição (Sem Contato)
                                </option>
                                <option value="liberado_restricao">
                                  🟡 Liberado com Restrição
                                </option>
                                <option value="alta_clinica">
                                  🟢 Alta Clínica (100% Apto)
                                </option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">
                                Previsão de Retorno / Alta
                              </label>
                              <input
                                type="date"
                                value={editPrevisao}
                                onChange={(e) => setEditPrevisao(e.target.value)}
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-xs text-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">
                                Exercícios Prescritos (visível para o atleta)
                              </label>
                              <textarea
                                rows={3}
                                value={editProtocolo}
                                onChange={(e) => setEditProtocolo(e.target.value)}
                                placeholder="Ex: 3x15 isometria quadríceps + mobilidade tornozelo antes do treino..."
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-xs text-white"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => salvarAtualizacaoClinica(lesao.id)}
                              className="w-full bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold py-2 rounded-lg"
                            >
                              Salvar Alterações RTP
                            </button>
                          </div>

                          {/* BLOCO B: REGISTRAR NOVA SESSÃO DE FISIOTERAPIA */}
                          <form
                            onSubmit={(e) => registrarEvolucaoSessao(e, lesao.id)}
                            className="bg-zinc-800/40 border border-zinc-700/60 rounded-xl p-4 space-y-3"
                          >
                            <h4 className="text-xs font-bold uppercase text-amber-400">
                              2. Registrar Atendimento / Evolução
                            </h4>

                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">
                                Escala de Dor Atual — EVA (0 = sem dor, 10 = dor máxima)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={10}
                                required
                                value={evaDor}
                                onChange={(e) => setEvaDor(Number(e.target.value))}
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-xs text-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] text-zinc-400 mb-1">
                                Conduta Realizada & Evolução Funcional
                              </label>
                              <textarea
                                rows={4}
                                required
                                value={condutaClinica}
                                onChange={(e) => setCondutaClinica(e.target.value)}
                                placeholder="Ex: Liberação miofascial, eletroterapia, teste de apoio unipodal sem dor..."
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-xs text-white"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={salvandoEvolucao}
                              className="w-full bg-amber-600 hover:bg-amber-500 text-xs font-bold py-2 rounded-lg"
                            >
                              {salvandoEvolucao ? 'Registrando...' : '+ Adicionar Evolução'}
                            </button>
                          </form>
                        </div>
                      )}

                      {/* LINHA DO TEMPO DE EVOLUÇÕES CLÍNICAS */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase text-zinc-400">
                          Histórico de Atendimentos ({evolucoes.length})
                        </h4>
                        {evolucoes.length === 0 ? (
                          <p className="text-xs text-zinc-500">
                            Nenhuma sessão de evolução registrada ainda.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {evolucoes.map((ev) => {
                              const nomeFisio =
                                perfisMap[ev.profissional_id]?.nome_completo;
                              return (
                                <div
                                  key={ev.id}
                                  className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3 text-xs space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-emerald-300">
                                      📅{' '}
                                      {new Date(
                                        ev.data_atendimento + 'T12:00:00'
                                      ).toLocaleDateString('pt-BR')}
                                      {nomeFisio ? ` • Fisio: ${nomeFisio}` : ''}
                                    </span>
                                    {ev.eva_dor !== null && (
                                      <span className="px-2 py-0.5 rounded bg-zinc-800 text-amber-300 font-semibold">
                                        Dor EVA: {ev.eva_dor}/10
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-zinc-300">{ev.conduta_clinica}</p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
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