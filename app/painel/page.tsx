'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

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
  carga_interna: number | null;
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

type RegistroPsico = {
  id: string;
  atleta_id: string;
  data_registro: string;
  tipo_registro: string;
  nivel_estresse: number | null;
  qualidade_sono: number | null;
  motivacao: number | null;
  anotacoes_sigilosas: string;
};

type FotoPIE = {
  id: string;
  mes_referencia: string;
  titulo_atividade: string;
  data_atividade: string;
  local_atividade: string | null;
  foto_url: string;
  descricao_evidencia: string | null;
};

export default function PainelStaffPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [autorizado, setAutorizado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState<'elenco' | 'chamada' | 'psicologia' | 'dossie'>('elenco');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Dados consolidados
  const [atletas, setAtletas] = useState<PerfilAtleta[]>([]);
  const [treinos28d, setTreinos28d] = useState<TreinoExtra[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [eventoSelecionadoId, setEventoSelecionadoId] = useState<string>('');
  const [presencas, setPresencas] = useState<Presenca[]>([]);

  // Psicologia Esportiva
  const [registrosPsico, setRegistrosPsico] = useState<RegistroPsico[]>([]);
  const [psicoAtletaId, setPsicoAtletaId] = useState('');
  const [psicoTipo, setPsicoTipo] = useState('atendimento_individual');
  const [psicoEstresse, setPsicoEstresse] = useState(3);
  const [psicoSono, setPsicoSono] = useState(4);
  const [psicoMotivacao, setPsicoMotivacao] = useState(5);
  const [psicoAnotacoes, setPsicoAnotacoes] = useState('');
  const [salvandoPsico, setSalvandoPsico] = useState(false);

  // Dossiê Mensal & Fotos PIE
  const [mesRef, setMesRef] = useState('');
  const [fotosPie, setFotosPie] = useState<FotoPIE[]>([]);
  const [fotoTitulo, setFotoTitulo] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [fotoDesc, setFotoDesc] = useState('');
  const [salvandoFoto, setSalvandoFoto] = useState(false);
  const [resumoPie, setResumoPie] = useState({
    treinosRealizados: 0,
    presencasValidadas: 0,
    atendimentosFisio: 0,
    atendimentosPsico: 0,
  });

  useEffect(() => {
    const mesAtual = new Date().toISOString().slice(0, 7);
    setMesRef(mesAtual);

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
      await Promise.all([carregarTudo(), carregarPsicologia(), carregarDossiePIE(mesAtual)]);
      setCarregando(false);
    }
    verificarEInicializar();
  }, [router]);

  useEffect(() => {
    if (autorizado && mesRef) {
      carregarDossiePIE(mesRef);
    }
  }, [mesRef, autorizado]);

  async function carregarTudo() {
    setErro('');
    const vinteOitoDiasAtras = new Date();
    vinteOitoDiasAtras.setDate(vinteOitoDiasAtras.getDate() - 28);
    const dataCorte28 = vinteOitoDiasAtras.toISOString().split('T')[0];

    const [resProfiles, resTreinos, resEventos, resPresencas] = await Promise.all([
      supabase.from('profiles').select('*').order('nome_completo', { ascending: true }),
      supabase
        .from('treinos_extras')
        .select('*')
        .gte('data_treino', dataCorte28)
        .order('criado_em', { ascending: false }),
      supabase
        .from('eventos')
        .select('*')
        .neq('status_treino', 'cancelado')
        .order('data_hora', { ascending: false }),
      supabase.from('presencas').select('*'),
    ]);

    if (resProfiles.error) setErro(resProfiles.error.message);
    if (resProfiles.data) {
      setAtletas(resProfiles.data);
      if (resProfiles.data.length > 0 && !psicoAtletaId) {
        setPsicoAtletaId(resProfiles.data[0].id);
      }
    }
    if (resTreinos.data) setTreinos28d(resTreinos.data);
    if (resEventos.data) {
      setEventos(resEventos.data);
      if (resEventos.data.length > 0 && !eventoSelecionadoId) {
        setEventoSelecionadoId(resEventos.data[0].id);
      }
    }
    if (resPresencas.data) setPresencas(resPresencas.data);
  }

  async function carregarPsicologia() {
    const { data } = await supabase
      .from('psicologia_registros')
      .select('*')
      .order('data_registro', { ascending: false })
      .limit(20);

    setRegistrosPsico((data as RegistroPsico[]) || []);
  }

  async function carregarDossiePIE(mes: string) {
    const inicioMes = `${mes}-01`;
    const [ano, m] = mes.split('-').map(Number);
    const fimMes = new Date(ano, m, 0).toISOString().slice(0, 10);

    const [resFotos, resEventos, resFisio, resPsico] = await Promise.all([
      supabase
        .from('registros_fotograficos_pie')
        .select('*')
        .eq('mes_referencia', mes)
        .order('data_atividade', { ascending: false }),
      supabase
        .from('eventos')
        .select('id')
        .gte('data_hora', `${inicioMes}T00:00:00`)
        .lte('data_hora', `${fimMes}T23:59:59`)
        .neq('status_treino', 'cancelado'),
      supabase
        .from('lesoes_evolucoes')
        .select('id')
        .gte('data_atendimento', inicioMes)
        .lte('data_atendimento', fimMes),
      supabase
        .from('psicologia_registros')
        .select('id')
        .gte('data_registro', inicioMes)
        .lte('data_registro', fimMes),
    ]);

    setFotosPie((resFotos.data as FotoPIE[]) || []);

    let totalPresencas = 0;
    if (resEventos.data && resEventos.data.length > 0) {
      const { count } = await supabase
        .from('chamadas_treino')
        .select('*', { count: 'exact', head: true })
        .in(
          'evento_id',
          resEventos.data.map((e: any) => e.id)
        )
        .eq('status', 'presente')
        .eq('validado_professor', true);
      totalPresencas = count || 0;
    }

    setResumoPie({
      treinosRealizados: resEventos.data?.length || 0,
      presencasValidadas: totalPresencas,
      atendimentosFisio: resFisio.data?.length || 0,
      atendimentosPsico: resPsico.data?.length || 0,
    });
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

  async function salvarRegistroPsico(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !psicoAtletaId || !psicoAnotacoes.trim()) return;
    setSalvandoPsico(true);
    setErro('');

    const { error } = await supabase.from('psicologia_registros').insert({
      atleta_id: psicoAtletaId,
      profissional_id: userId,
      data_registro: new Date().toISOString().slice(0, 10),
      tipo_registro: psicoTipo,
      nivel_estresse: Number(psicoEstresse),
      qualidade_sono: Number(psicoSono),
      motivacao: Number(psicoMotivacao),
      anotacoes_sigilosas: psicoAnotacoes.trim(),
    });

    if (error) {
      setErro('Erro ao salvar registro de psicologia: ' + error.message);
    } else {
      setPsicoAnotacoes('');
      setAviso('Registro psicológico salvo com sigilo profissional.');
      setTimeout(() => setAviso(''), 3500);
      await Promise.all([carregarPsicologia(), carregarDossiePIE(mesRef)]);
    }
    setSalvandoPsico(false);
  }

  async function adicionarFotoPie(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !fotoTitulo.trim() || !fotoUrl.trim()) return;
    setSalvandoFoto(true);
    setErro('');

    const { error } = await supabase.from('registros_fotograficos_pie').insert({
      mes_referencia: mesRef,
      titulo_atividade: fotoTitulo.trim(),
      data_atividade: new Date().toISOString().slice(0, 10),
      foto_url: fotoUrl.trim(),
      descricao_evidencia: fotoDesc.trim() || null,
      registrado_por: userId,
    });

    if (error) {
      setErro('Erro ao registrar evidência fotográfica: ' + error.message);
    } else {
      setFotoTitulo('');
      setFotoUrl('');
      setFotoDesc('');
      setAviso('Evidência fotográfica vinculada ao dossiê PIE do mês!');
      setTimeout(() => setAviso(''), 3500);
      await carregarDossiePIE(mesRef);
    }
    setSalvandoFoto(false);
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
    if (status === 'lesionado') return 'bg-red-100 text-red-800 border-red-300';
    if (status === 'observacao') return 'bg-amber-100 text-amber-800 border-amber-300';
    return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  }

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando painel técnico...
      </div>
    );
  }

  if (!autorizado) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-red-700">
          Acesso Restrito à Comissão Técnica
        </h1>
        <p className="text-sm text-slate-600 max-w-md">
          Esta área é exclusiva para treinadores, fisioterapeutas e administradores do Joaca Rugby Clube.
        </p>
        <Link
          href="/"
          className="bg-[#061F33] hover:bg-[#0B3554] text-white px-4 py-2 rounded-xl text-sm font-bold"
        >
          Voltar para Início
        </Link>
      </div>
    );
  }

  const totalDisponiveis = atletas.filter((a) => a.status_saude === 'disponivel').length;
  const totalObservacao = atletas.filter((a) => a.status_saude === 'observacao').length;
  const totalLesionados = atletas.filter((a) => a.status_saude === 'lesionado').length;

  const seteDiasAtras = new Date();
  seteDiasAtras.setDate(seteDiasAtras.getDate() - 7);

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] pb-24 print:bg-white print:text-black print:pb-0">
      {/* CABEÇALHO SUPERIOR ESCURO DO CLUBE */}
      <header className="bg-[#061F33] text-white px-4 py-3.5 shadow-sm sticky top-0 z-30 print:hidden">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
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

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/lesoes"
              className="text-xs bg-white/10 hover:bg-white/20 text-white px-2.5 py-1.5 rounded-xl transition"
            >
              🩺 Fisio
            </Link>
            <Link
              href="/escalacao"
              className="text-xs bg-white/10 hover:bg-white/20 text-white px-2.5 py-1.5 rounded-xl transition"
            >
              🏉 Escalação
            </Link>
            <Link
              href="/"
              className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
            >
              ← Início
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-4 print:max-w-none print:p-0">
        <div className="print:hidden">
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            Comissão Técnica, Saúde & Gestão PIE
          </h1>
          <p className="text-xs text-slate-500">
            Controle de Carga (ACWR), Frequência, Psicologia e Dossiê FESPORTE
          </p>
        </div>

        {/* Resumo Rápido do Elenco */}
        <div className="grid grid-cols-3 gap-2.5 print:hidden">
          <div className="bg-white border border-slate-200/70 rounded-2xl p-3.5 shadow-sm text-center">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Disponíveis</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{totalDisponiveis}</p>
          </div>
          <div className="bg-white border border-slate-200/70 rounded-2xl p-3.5 shadow-sm text-center">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Em Observação</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{totalObservacao}</p>
          </div>
          <div className="bg-white border border-slate-200/70 rounded-2xl p-3.5 shadow-sm text-center">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Lesionados</p>
            <p className="text-2xl font-extrabold text-red-600 mt-1">{totalLesionados}</p>
          </div>
        </div>

        {erro && (
          <p className="text-xs text-red-700 bg-red-100 border border-red-300 rounded-xl p-3 font-medium print:hidden">
            {erro}
          </p>
        )}
        {aviso && (
          <p className="text-xs text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-xl p-3 font-medium print:hidden">
            {aviso}
          </p>
        )}

        {/* Navegação por Abas */}
        <div className="flex flex-wrap gap-2 pb-1 print:hidden">
          <button
            onClick={() => setAbaAtiva('elenco')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              abaAtiva === 'elenco'
                ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            📈 Elenco & Carga (ACWR)
          </button>
          <button
            onClick={() => setAbaAtiva('chamada')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              abaAtiva === 'chamada'
                ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            📋 Lista de Chamada
          </button>
          <button
            onClick={() => setAbaAtiva('psicologia')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              abaAtiva === 'psicologia'
                ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            🧠 Psicologia & Bem-Estar
          </button>
          <button
            onClick={() => setAbaAtiva('dossie')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
              abaAtiva === 'dossie'
                ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            📁 Dossiê & Fotos PIE
          </button>
        </div>

        {/* ABA 1: ELENCO, CARGA INTERNA (7d) & ÍNDICE ACWR (7d vs 28d) */}
        {abaAtiva === 'elenco' && (
          <section className="space-y-3">
            <p className="text-xs text-slate-600 bg-white border border-slate-200/70 rounded-xl p-3 shadow-sm">
              Monitoramento de carga aguda (7 dias) vs. média crônica (28 dias). Zona ideal ACWR:{' '}
              <strong className="text-[#0A253A]">0.80 a 1.30</strong> • Alerta de fadiga:{' '}
              <strong className="text-red-700">acima de 1.50</strong>.
            </p>

            {atletas.map((atleta) => {
              const todos28 = treinos28d.filter((t) => t.atleta_id === atleta.id);
              const ultimos7 = todos28.filter(
                (t) => new Date(t.data_treino + 'T12:00:00') >= seteDiasAtras
              );

              const carga7d = ultimos7.reduce(
                (acc, t) => acc + Number(t.carga_interna ?? t.duracao_minutos * t.pse),
                0
              );
              const minutos7d = ultimos7.reduce((acc, t) => acc + (t.duracao_minutos || 0), 0);
              const carga28d = todos28.reduce(
                (acc, t) => acc + Number(t.carga_interna ?? t.duracao_minutos * t.pse),
                0
              );
              const mediaSemanal28d = carga28d / 4;
              const acwr = mediaSemanal28d > 0 ? carga7d / mediaSemanal28d : 0;

              let acwrBadge = 'bg-slate-100 text-slate-600 border border-slate-200';
              let acwrLabel = 'Sem histórico';
              if (carga7d > 0 || mediaSemanal28d > 0) {
                if (acwr > 1.5) {
                  acwrBadge = 'bg-red-100 text-red-800 border border-red-300';
                  acwrLabel = `⚠️ ACWR ${acwr.toFixed(2)} (Sobrecarga)`;
                } else if (acwr >= 0.8 && acwr <= 1.3) {
                  acwrBadge = 'bg-emerald-100 text-emerald-800 border border-emerald-300';
                  acwrLabel = `✓ ACWR ${acwr.toFixed(2)} (Ideal)`;
                } else if (acwr > 1.3) {
                  acwrBadge = 'bg-amber-100 text-amber-800 border border-amber-300';
                  acwrLabel = `⚡ ACWR ${acwr.toFixed(2)} (Atenção)`;
                } else {
                  acwrBadge = 'bg-sky-100 text-sky-800 border border-sky-300';
                  acwrLabel = `↓ ACWR ${acwr.toFixed(2)} (Baixa)`;
                }
              }

              return (
                <div
                  key={atleta.id}
                  className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-[#0A253A]">{atleta.nome_completo}</h3>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border capitalize ${badgeSaude(
                          atleta.status_saude
                        )}`}
                      >
                        {atleta.status_saude}
                      </span>
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${acwrBadge}`}>
                        {acwrLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {atleta.posicao || 'Posição não informada'} • {atleta.email}
                    </p>
                    <p className="text-xs text-[#0E6BA8] mt-1.5">
                      7 dias: <strong>{ultimos7.length}</strong> treinos extras •{' '}
                      <strong>{minutos7d} min</strong> • Carga Aguda:{' '}
                      <strong>{carga7d} UA</strong> (Média 28d: {Math.round(mediaSemanal28d)} UA/sem)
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
                      className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold text-[#0A253A]"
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
          <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Selecione o Evento / Treino
                </label>
                <select
                  value={eventoSelecionadoId}
                  onChange={(e) => setEventoSelecionadoId(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] font-medium"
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
                className="bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-4 py-2.5 rounded-xl self-end transition"
              >
                📋 Copiar Lista (FESPORTE)
              </button>
            </div>

            {eventos.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum evento cadastrado ainda.</p>
            ) : (
              <div className="divide-y divide-slate-100">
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
                        <p className="text-sm font-bold text-[#0A253A]">{atleta.nome_completo}</p>
                        <p className="text-xs text-slate-500">
                          {atleta.posicao || 'Atleta'} • Status:{' '}
                          <span className="text-[#0A253A] font-bold">
                            {reg ? reg.status : 'Pendente'}
                          </span>
                          {reg?.justificativa ? ` (${reg.justificativa})` : ''}
                        </p>
                      </div>

                      <div className="flex gap-1.5">
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'presente')}
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                            reg?.status === 'presente'
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          Presente
                        </button>
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'justificado')}
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                            reg?.status === 'justificado'
                              ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A]'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          Justificado
                        </button>
                        <button
                          onClick={() => marcarPresencaStaff(atleta.id, 'ausente')}
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                            reg?.status === 'ausente'
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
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

        {/* ABA 3: PSICOLOGIA ESPORTIVA & BEM-ESTAR */}
        {abaAtiva === 'psicologia' && (
          <div className="space-y-4">
            <form
              onSubmit={salvarRegistroPsico}
              className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold text-[#0A253A]">
                  Novo Registro de Acompanhamento Psicológico
                </h2>
                <p className="text-xs text-slate-500">
                  Acesso restrito à equipe multidisciplinar (Psicologia / Comissão Técnica)
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Atleta
                  </label>
                  <select
                    value={psicoAtletaId}
                    onChange={(e) => setPsicoAtletaId(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  >
                    {atletas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome_completo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Modalidade de Sessão
                  </label>
                  <select
                    value={psicoTipo}
                    onChange={(e) => setPsicoTipo(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  >
                    <option value="atendimento_individual">Atendimento Individual</option>
                    <option value="dinamica_grupo">Dinâmica de Grupo / Coesão</option>
                    <option value="avaliacao_bem_estar">Triagem Bem-Estar / Pré-Competição</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Estresse (1 a 5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={psicoEstresse}
                    onChange={(e) => setPsicoEstresse(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Sono (1 a 5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={psicoSono}
                    onChange={(e) => setPsicoSono(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Motivação (1 a 5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={psicoMotivacao}
                    onChange={(e) => setPsicoMotivacao(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2 text-xs text-[#0A253A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Parecer / Evolução da Sessão
                </label>
                <textarea
                  rows={3}
                  required
                  value={psicoAnotacoes}
                  onChange={(e) => setPsicoAnotacoes(e.target.value)}
                  placeholder="Observações sobre foco competitivo, retorno pós-lesão, controle de ansiedade..."
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <button
                type="submit"
                disabled={salvandoPsico}
                className="w-full bg-[#061F33] hover:bg-[#0B3554] text-white font-bold py-2.5 rounded-xl text-xs"
              >
                {salvandoPsico ? 'Salvando...' : 'Salvar Registro Psicológico'}
              </button>
            </form>

            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-extrabold text-[#0A253A]">
                Últimos Atendimentos Registrados
              </h3>
              {registrosPsico.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum registro psicológico cadastrado.</p>
              ) : (
                <div className="space-y-2">
                  {registrosPsico.map((r) => {
                    const atleta = atletas.find((p) => p.id === r.atleta_id);
                    return (
                      <div
                        key={r.id}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-bold text-[#0E6BA8]">
                            {atleta?.nome_completo || 'Atleta'} • {r.data_registro}
                          </span>
                          <span className="text-slate-500 font-medium">
                            Estresse: {r.nivel_estresse}/5 • Sono: {r.qualidade_sono}/5 • Motivação:{' '}
                            {r.motivacao}/5
                          </span>
                        </div>
                        <p className="text-slate-700">{r.anotacoes_sigilosas}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ABA 4: DOSSIÊ MENSAL & REGISTRO FOTOGRÁFICO PIE/FESPORTE */}
        {abaAtiva === 'dossie' && (
          <div className="space-y-4">
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#0A253A]">
                    Relatório Técnico Consolidado — Prestação de Contas PIE
                  </h2>
                  <p className="text-xs text-slate-500">
                    Indicadores quantitativos e evidências fotográficas para o Relatório de Execução
                  </p>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <input
                    type="month"
                    value={mesRef}
                    onChange={(e) => setMesRef(e.target.value)}
                    className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs text-[#0A253A]"
                  />
                  <button
                    onClick={() => window.print()}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold text-xs px-3 py-2 rounded-xl"
                  >
                    🖨️ Imprimir Dossiê
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Sessões / Jogos</p>
                  <p className="text-2xl font-extrabold text-emerald-600 mt-1">
                    {resumoPie.treinosRealizados}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">
                    Presenças Validadas
                  </p>
                  <p className="text-2xl font-extrabold text-[#0A253A] mt-1">
                    {resumoPie.presencasValidadas}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">
                    Atend. Fisioterapia
                  </p>
                  <p className="text-2xl font-extrabold text-amber-600 mt-1">
                    {resumoPie.atendimentosFisio}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">
                    Atend. Psicologia
                  </p>
                  <p className="text-2xl font-extrabold text-[#0E6BA8] mt-1">
                    {resumoPie.atendimentosPsico}
                  </p>
                </div>
              </div>
            </section>

            {/* Formulário de Evidência Fotográfica */}
            <form
              onSubmit={adicionarFotoPie}
              className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-3 print:hidden"
            >
              <h3 className="text-sm font-extrabold text-[#0A253A]">
                + Anexar Evidência Fotográfica do Mês (Toca da Coruja / Jogos)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={fotoTitulo}
                  onChange={(e) => setFotoTitulo(e.target.value)}
                  placeholder="Título (Ex: Treino Tático XV - Toca da Coruja)"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
                <input
                  type="url"
                  required
                  value={fotoUrl}
                  onChange={(e) => setFotoUrl(e.target.value)}
                  placeholder="Link da foto (Google Drive, Instagram ou URL direta)"
                  className="rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>
              <input
                type="text"
                value={fotoDesc}
                onChange={(e) => setFotoDesc(e.target.value)}
                placeholder="Legenda comprobatória (Ex: Atletas com uniforme oficial do projeto)"
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
              />
              <button
                type="submit"
                disabled={salvandoFoto}
                className="bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
              >
                {salvandoFoto ? 'Salvando...' : 'Salvar Evidência no Dossiê'}
              </button>
            </form>

            {/* Galeria de Evidências do Mês */}
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-extrabold text-[#0A253A]">
                Evidências Fotográficas Registradas ({fotosPie.length})
              </h3>
              {fotosPie.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhuma foto vinculada a este mês de referência ainda.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {fotosPie.map((f) => (
                    <div
                      key={f.id}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs"
                    >
                      <p className="font-extrabold text-[#0A253A]">{f.titulo_atividade}</p>
                      <p className="text-slate-500">
                        📅 {f.data_atividade} • 📍 {f.local_atividade}
                      </p>
                      {f.descricao_evidencia && (
                        <p className="text-slate-700">{f.descricao_evidencia}</p>
                      )}
                      <a
                        href={f.foto_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-[#0E6BA8] font-bold underline break-all"
                      >
                        Abrir Arquivo / Evidência ↗
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA */}
      <nav className="fixed bottom-0 inset-x-0 bg-[#061F33] text-white border-t border-white/10 z-40 print:hidden">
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