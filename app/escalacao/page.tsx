'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type EventoJogo = {
  id: string;
  titulo: string;
  modalidade_jogo: 'XV' | 'Sevens' | null;
  competicao: string | null;
  local: string;
  data_hora: string;
};

type Aluno = {
  id: string;
  nome_completo: string;
  posicao: string | null;
  sexo: string | null;
  profile_id: string | null;
  data_nascimento?: string | null;
  cpf?: string | null;
  rg?: string | null;
  telefone_emergencia?: string | null;
};

type Disponibilidade = {
  aluno_id: string;
  status: 'disponivel' | 'duvida' | 'indisponivel';
  observacao: string | null;
};

type SlotCamisa = {
  numero: number;
  aluno_id: string;
  capitao: boolean;
};

const POSICOES_XV: Record<number, string> = {
  1: 'Pilar Esquerdo',
  2: 'Hooker',
  3: 'Pilar Direito',
  4: 'Segunda Linha',
  5: 'Segunda Linha',
  6: 'Asa Cego',
  7: 'Asa Aberto',
  8: 'Oitavo',
  9: 'Scrum-half',
  10: 'Abertura (Fly-half)',
  11: 'Ponta Esquerda',
  12: 'Primeiro Centro',
  13: 'Segundo Centro',
  14: 'Ponta Direita',
  15: 'Fullback',
  16: 'Reserva (Primeira Linha)',
  17: 'Reserva (Primeira Linha)',
  18: 'Reserva (Primeira Linha)',
  19: 'Reserva (Forward)',
  20: 'Reserva (Forward)',
  21: 'Reserva (Half)',
  22: 'Reserva (Back)',
  23: 'Reserva (Back)',
};

const POSICOES_SEVENS: Record<number, string> = {
  1: 'Pilar / Forward',
  2: 'Hooker / Forward',
  3: 'Pilar / Forward',
  4: 'Scrum-half',
  5: 'Abertura (Fly-half)',
  6: 'Centro / Ponta',
  7: 'Ponta / Sweeper',
  8: 'Reserva 1',
  9: 'Reserva 2',
  10: 'Reserva 3',
  11: 'Reserva 4',
  12: 'Reserva 5',
};

export default function EscalacaoPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [jogos, setJogos] = useState<EventoJogo[]>([]);
  const [jogoId, setJogoId] = useState('');
  const [modalidade, setModalidade] = useState<'XV' | 'Sevens'>('XV');
  const [modoListaViagem, setModoListaViagem] = useState(false);

  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [disponibilidades, setDisponibilidades] = useState<Disponibilidade[]>([]);
  const [profilesLesionados, setProfilesLesionados] = useState<Record<string, string>>({});
  const [slots, setSlots] = useState<SlotCamisa[]>([]);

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
        const [resJogos, resAlunos, resLesoes] = await Promise.all([
          supabase
            .from('eventos')
            .select('id, titulo, modalidade_jogo, competicao, local, data_hora')
            .eq('tipo', 'jogo')
            .order('data_hora', { ascending: true }),
          supabase
            .from('alunos_clube')
            .select(
              'id, nome_completo, posicao, sexo, profile_id, data_nascimento, cpf, rg, telefone_emergencia'
            )
            .eq('ativo', true)
            .order('nome_completo', { ascending: true }),
          supabase
            .from('lesoes')
            .select('atleta_id, regiao_corpo, status')
            .in('status', ['aberta', 'em_tratamento']),
        ]);

        if (resJogos.data && resJogos.data.length > 0) {
          setJogos(resJogos.data as EventoJogo[]);
          const primeiro = resJogos.data[0] as EventoJogo;
          setJogoId(primeiro.id);
          setModalidade(primeiro.modalidade_jogo === 'Sevens' ? 'Sevens' : 'XV');
        }

        if (resAlunos.data) {
          setAlunos(resAlunos.data);
        }

        if (resLesoes.data) {
          const mapaLesoes: Record<string, string> = {};
          resLesoes.data.forEach((l: any) => {
            mapaLesoes[l.atleta_id] = `${l.regiao_corpo} (${l.status.replace('_', ' ')})`;
          });
          setProfilesLesionados(mapaLesoes);
        }
      }

      setCarregando(false);
    }
    inicializar();
  }, [router]);

  useEffect(() => {
    if (jogoId) {
      const jogoAtual = jogos.find((j) => j.id === jogoId);
      const mod: 'XV' | 'Sevens' = jogoAtual?.modalidade_jogo === 'Sevens' ? 'Sevens' : 'XV';
      setModalidade(mod);
      carregarDadosDoJogo(jogoId, mod);
    }
  }, [jogoId]);

  async function carregarDadosDoJogo(evId: string, mod: 'XV' | 'Sevens') {
    const totalCamisas = mod === 'Sevens' ? 12 : 23;
    const [resDisp, resEsc] = await Promise.all([
      supabase
        .from('disponibilidade_jogos')
        .select('aluno_id, status, observacao')
        .eq('evento_id', evId),
      supabase
        .from('escalacoes_jogo')
        .select('numero_camisa, aluno_id, capitao')
        .eq('evento_id', evId),
    ]);

    setDisponibilidades((resDisp.data as Disponibilidade[]) || []);

    const iniciais: SlotCamisa[] = Array.from({ length: totalCamisas }, (_, i) => {
      const num = i + 1;
      const salvo = resEsc.data?.find((e: any) => e.numero_camisa === num);
      return {
        numero: num,
        aluno_id: salvo?.aluno_id || '',
        capitao: salvo?.capitao || false,
      };
    });
    setSlots(iniciais);
  }

  function alterarModalidade(novaMod: 'XV' | 'Sevens') {
    setModalidade(novaMod);
    const totalCamisas = novaMod === 'Sevens' ? 12 : 23;
    setSlots((prev) =>
      Array.from({ length: totalCamisas }, (_, i) => {
        const num = i + 1;
        const existente = prev.find((p) => p.numero === num);
        return existente || { numero: num, aluno_id: '', capitao: false };
      })
    );
  }

  function atualizarSlot(numero: number, aluno_id: string) {
    setSlots((prev) =>
      prev.map((s) => {
        if (aluno_id && s.aluno_id === aluno_id && s.numero !== numero) {
          return { ...s, aluno_id: '', capitao: false };
        }
        if (s.numero === numero) {
          return { ...s, aluno_id };
        }
        return s;
      })
    );
  }

  function alternarCapitao(numero: number) {
    setSlots((prev) =>
      prev.map((s) => ({
        ...s,
        capitao: s.numero === numero ? !s.capitao : false,
      }))
    );
  }

  async function salvarEscalacao() {
    if (!userId || !jogoId) return;
    setSalvando(true);
    setErro('');

    await supabase
      .from('eventos')
      .update({ modalidade_jogo: modalidade })
      .eq('id', jogoId);

    await supabase.from('escalacoes_jogo').delete().eq('evento_id', jogoId);

    const preenchidos = slots
      .filter((s) => s.aluno_id !== '')
      .map((s) => ({
        evento_id: jogoId,
        numero_camisa: s.numero,
        aluno_id: s.aluno_id,
        capitao: s.capitao,
        atualizado_por: userId,
        atualizado_em: new Date().toISOString(),
      }));

    if (preenchidos.length > 0) {
      const { error } = await supabase.from('escalacoes_jogo').insert(preenchidos);
      if (error) {
        setErro('Erro ao salvar escalação: ' + error.message);
        setSalvando(false);
        return;
      }
    }

    setSalvando(false);
    setAviso(`Escalação (${preenchidos.length}/${slots.length} atletas) salva com sucesso!`);
    setTimeout(() => setAviso(''), 3500);
  }

  function copiarEscalacaoWhatsApp() {
    const jogoAtual = jogos.find((j) => j.id === jogoId);
    if (!jogoAtual) return;

    const totalTitulares = modalidade === 'Sevens' ? 7 : 15;
    const mapaPos = modalidade === 'Sevens' ? POSICOES_SEVENS : POSICOES_XV;

    const linhasTitulares = slots
      .filter((s) => s.numero <= totalTitulares)
      .map((s) => {
        const at = alunos.find((a) => a.id === s.aluno_id);
        const nome = at ? `${at.nome_completo}${s.capitao ? ' (C)' : ''}` : '---';
        return `${String(s.numero).padStart(2, '0')}. ${nome} (${mapaPos[s.numero]})`;
      });

    const linhasReservas = slots
      .filter((s) => s.numero > totalTitulares)
      .map((s) => {
        const at = alunos.find((a) => a.id === s.aluno_id);
        const nome = at ? `${at.nome_completo}${s.capitao ? ' (C)' : ''}` : '---';
        return `${String(s.numero).padStart(2, '0')}. ${nome}`;
      });

    const texto = [
      `🏉 *CONVOCAÇÃO OFICIAL — JOACA RUGBY CLUBE*`,
      `*Jogo:* ${jogoAtual.titulo} (${modalidade})`,
      jogoAtual.competicao ? `*Competição:* ${jogoAtual.competicao}` : null,
      `*Data/Hora:* ${new Date(jogoAtual.data_hora).toLocaleString('pt-BR')}`,
      `*Local:* ${jogoAtual.local}`,
      ``,
      `*TITULARES:*`,
      ...linhasTitulares,
      ``,
      `*SUPLENTES / RESERVAS:*`,
      ...linhasReservas,
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(texto);
    setAviso('Escalação copiada para colar no WhatsApp!');
    setTimeout(() => setAviso(''), 3000);
  }

  async function atualizarDocumentoAtleta(
    alunoId: string,
    campo: 'data_nascimento' | 'cpf' | 'rg' | 'telefone_emergencia',
    valor: string
  ) {
    const limpo = valor.trim() || null;
    setAlunos((prev) =>
      prev.map((a) => (a.id === alunoId ? { ...a, [campo]: limpo } : a))
    );
    await supabase
      .from('alunos_clube')
      .update({ [campo]: limpo })
      .eq('id', alunoId);
  }

  function formatarDataBR(isoDate?: string | null) {
    if (!isoDate) return '';
    const partes = isoDate.slice(0, 10).split('-');
    if (partes.length !== 3) return isoDate;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  function exportarListaPassageirosCSV() {
    const jogoAtual = jogos.find((j) => j.id === jogoId);
    const convocados = slots
      .filter((s) => s.aluno_id !== '')
      .map((s) => {
        const at = alunos.find((a) => a.id === s.aluno_id);
        return [
          s.numero,
          at?.nome_completo || '',
          formatarDataBR(at?.data_nascimento),
          at?.cpf || '',
          at?.rg || '',
          at?.telefone_emergencia || '',
        ].join(';');
      });

    const csv = [
      'Camisa;Nome Completo;Data de Nascimento;CPF;RG;Telefone Emergencia',
      ...convocados,
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Lista_Passageiros_Joaca_${jogoAtual?.titulo || 'Viagem'}.csv`;
    a.click();
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando prancheta...</div>;
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-red-400">Área Exclusiva da Comissão Técnica</h1>
        <Link href="/" className="bg-zinc-800 px-4 py-2 rounded-lg text-sm">
          Voltar para Início
        </Link>
      </div>
    );
  }

  const disponiveis = alunos.filter((a) =>
    disponibilidades.some((d) => d.aluno_id === a.id && d.status === 'disponivel')
  );
  const emDuvida = alunos.filter((a) =>
    disponibilidades.some((d) => d.aluno_id === a.id && d.status === 'duvida')
  );
  const indisponiveis = alunos.filter((a) =>
    disponibilidades.some((d) => d.aluno_id === a.id && d.status === 'indisponivel')
  );
  const semResposta = alunos.filter(
    (a) => !disponibilidades.some((d) => d.aluno_id === a.id)
  );

  const totalTitulares = modalidade === 'Sevens' ? 7 : 15;
  const mapaPosicoes = modalidade === 'Sevens' ? POSICOES_SEVENS : POSICOES_XV;
  const totalEscalados = slots.filter((s) => s.aluno_id !== '').length;
  const jogoAtual = jogos.find((j) => j.id === jogoId);

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8 print:bg-white print:text-black print:p-0">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4 print:hidden">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">
              Dashboard de Jogos, Escalação & Lista de Viagem
            </h1>
            <p className="text-xs text-zinc-400">
              Disponibilidade do Elenco • Súmula XV (23) / Sevens (12) • Manifesto de Passageiros
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/calendario"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              📅 Cadastrar Jogos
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
          <p className="text-sm text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-3 print:hidden">
            {erro}
          </p>
        )}
        {aviso && (
          <p className="text-sm text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg p-3 print:hidden">
            {aviso}
          </p>
        )}

        {jogos.length === 0 ? (
          <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm text-zinc-300">
              Nenhum jogo cadastrado ainda no calendário do ano.
            </p>
            <Link
              href="/calendario"
              className="inline-block bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold px-4 py-2 rounded-lg"
            >
              + Cadastrar Primeiro Jogo no Calendário
            </Link>
          </section>
        ) : (
          <>
            {/* SELETOR DE JOGO E MODALIDADE */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 print:hidden">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs text-zinc-400 mb-1">Selecione o Jogo</label>
                  <select
                    value={jogoId}
                    onChange={(e) => setJogoId(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                  >
                    {jogos.map((j) => (
                      <option key={j.id} value={j.id}>
                        {new Date(j.data_hora).toLocaleDateString('pt-BR')} — {j.titulo} ({j.local})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Formato da Súmula</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => alterarModalidade('XV')}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold border transition ${
                        modalidade === 'XV'
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                      }`}
                    >
                      Rugby XV (23)
                    </button>
                    <button
                      type="button"
                      onClick={() => alterarModalidade('Sevens')}
                      className={`py-2.5 px-3 rounded-lg text-xs font-semibold border transition ${
                        modalidade === 'Sevens'
                          ? 'bg-amber-600 border-amber-500 font-bold'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                      }`}
                    >
                      Sevens (12)
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* DASHBOARD DE DISPONIBILIDADE DO ELENCO PARA ESTE JOGO */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">
                  Disponibilidade do Elenco para este Jogo
                </h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    ✓ Disponíveis: {disponiveis.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    ? Dúvida: {emDuvida.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                    ✕ Indisponíveis: {indisponiveis.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">
                    Sem resposta: {semResposta.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-zinc-800/50 border border-zinc-700/60 rounded-xl p-3 space-y-2">
                  <h3 className="font-bold text-emerald-400 uppercase">
                    ✓ Disponíveis ({disponiveis.length})
                  </h3>
                  {disponiveis.length === 0 ? (
                    <p className="text-zinc-400">Nenhum atleta confirmou disponibilidade.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {disponiveis.map((a) => {
                        const lesao = a.profile_id ? profilesLesionados[a.profile_id] : null;
                        return (
                          <li key={a.id} className="flex items-center justify-between">
                            <span>
                              {a.nome_completo}{' '}
                              <span className="text-zinc-400">({a.posicao || '-'})</span>
                            </span>
                            {lesao && (
                              <span
                                title={`Lesão ativa: ${lesao}`}
                                className="text-[10px] bg-red-600/30 text-red-300 px-1.5 py-0.5 rounded"
                              >
                                🩹 Fisio
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="bg-zinc-800/50 border border-zinc-700/60 rounded-xl p-3 space-y-2">
                  <h3 className="font-bold text-amber-400 uppercase">
                    ? Em Dúvida ({emDuvida.length})
                  </h3>
                  {emDuvida.length === 0 ? (
                    <p className="text-zinc-400">Nenhum atleta em dúvida.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {emDuvida.map((a) => {
                        const d = disponibilidades.find((x) => x.aluno_id === a.id);
                        return (
                          <li key={a.id}>
                            <span className="font-medium">{a.nome_completo}</span>
                            {d?.observacao && (
                              <span className="block text-[11px] text-zinc-400">
                                Obs: {d.observacao}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="bg-zinc-800/50 border border-zinc-700/60 rounded-xl p-3 space-y-2">
                  <h3 className="font-bold text-red-400 uppercase">
                    ✕ Indisponíveis ({indisponiveis.length})
                  </h3>
                  {indisponiveis.length === 0 ? (
                    <p className="text-zinc-400">Nenhuma baixa informada.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {indisponiveis.map((a) => {
                        const d = disponibilidades.find((x) => x.aluno_id === a.id);
                        return (
                          <li key={a.id}>
                            <span className="font-medium">{a.nome_completo}</span>
                            {d?.observacao && (
                              <span className="block text-[11px] text-zinc-400">
                                Motivo: {d.observacao}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </section>

            {/* PRANCHETA DE ESCALAÇÃO / LISTA DE PASSAGEIROS */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-5 print:bg-white print:text-black print:border-zinc-300">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 print:border-zinc-400 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white print:text-black">
                    {modoListaViagem
                      ? `Lista de Passageiros (ANTT/FESPORTE) — ${jogoAtual?.titulo}`
                      : `Súmula de Escalação — ${jogoAtual?.titulo} (${modalidade})`}
                  </h2>
                  <p className="text-xs text-zinc-400 print:text-zinc-700">
                    {jogoAtual && new Date(jogoAtual.data_hora).toLocaleString('pt-BR')} •{' '}
                    {jogoAtual?.local} • Convocados: <strong>{totalEscalados}/{slots.length}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  <button
                    onClick={() => setModoListaViagem(!modoListaViagem)}
                    className="text-xs bg-amber-600 hover:bg-amber-500 font-bold px-3 py-2 rounded-lg"
                  >
                    🚌 {modoListaViagem ? 'Voltar p/ Súmula' : 'Lista de Passageiros'}
                  </button>
                  <button
                    onClick={copiarEscalacaoWhatsApp}
                    className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg"
                  >
                    📋 Copiar WhatsApp
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg"
                  >
                    🖨️ Imprimir
                  </button>
                  <button
                    onClick={salvarEscalacao}
                    disabled={salvando}
                    className="text-xs bg-emerald-600 hover:bg-emerald-500 font-semibold px-4 py-2 rounded-lg"
                  >
                    {salvando ? 'Salvando...' : '✓ Salvar Escalação'}
                  </button>
                </div>
              </div>

              {modoListaViagem ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-zinc-300 print:text-zinc-700">
                      Relação nominal dos <strong>{totalEscalados} atletas convocados</strong> para embarque (ANTT / Prestação de Contas FESPORTE). Os dados preenchidos ficam salvos automaticamente no cadastro do atleta.
                    </p>
                    <button
                      onClick={exportarListaPassageirosCSV}
                      className="text-xs bg-emerald-600 hover:bg-emerald-500 font-semibold px-3 py-2 rounded-lg print:hidden"
                    >
                      📥 Baixar CSV Ônibus
                    </button>
                  </div>

                  {totalEscalados === 0 ? (
                    <p className="text-xs text-zinc-400 py-4 text-center">
                      Nenhum atleta escalado ainda. Volte para a súmula e selecione os convocados.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-700 print:border-zinc-400 text-zinc-300 print:text-black">
                            <th className="py-2 px-2">#</th>
                            <th className="py-2 px-2">Nome Completo</th>
                            <th className="py-2 px-2">Data Nasc.</th>
                            <th className="py-2 px-2">CPF</th>
                            <th className="py-2 px-2">RG</th>
                            <th className="py-2 px-2">Tel. Emergência</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800 print:divide-zinc-300">
                          {slots
                            .filter((s) => s.aluno_id !== '')
                            .map((s) => {
                              const at = alunos.find((a) => a.id === s.aluno_id);
                              if (!at) return null;
                              return (
                                <tr key={s.numero}>
                                  <td className="py-2 px-2 font-bold">{s.numero}</td>
                                  <td className="py-2 px-2 font-medium">{at.nome_completo}</td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="date"
                                      defaultValue={at.data_nascimento ? at.data_nascimento.slice(0, 10) : ''}
                                      onBlur={(e) =>
                                        atualizarDocumentoAtleta(
                                          at.id,
                                          'data_nascimento',
                                          e.target.value
                                        )
                                      }
                                      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs w-32 print:hidden"
                                    />
                                    <span className="hidden print:inline">
                                      {formatarDataBR(at.data_nascimento) || '—'}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="text"
                                      defaultValue={at.cpf || ''}
                                      onBlur={(e) =>
                                        atualizarDocumentoAtleta(at.id, 'cpf', e.target.value)
                                      }
                                      placeholder="000.000.000-00"
                                      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs w-32 print:hidden"
                                    />
                                    <span className="hidden print:inline">{at.cpf || '—'}</span>
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="text"
                                      defaultValue={at.rg || ''}
                                      onBlur={(e) =>
                                        atualizarDocumentoAtleta(at.id, 'rg', e.target.value)
                                      }
                                      placeholder="RG"
                                      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs w-28 print:hidden"
                                    />
                                    <span className="hidden print:inline">{at.rg || '—'}</span>
                                  </td>
                                  <td className="py-2 px-2">
                                    <input
                                      type="text"
                                      defaultValue={at.telefone_emergencia || ''}
                                      onBlur={(e) =>
                                        atualizarDocumentoAtleta(
                                          at.id,
                                          'telefone_emergencia',
                                          e.target.value
                                        )
                                      }
                                      placeholder="(48) 99999-9999"
                                      className="bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs w-36 print:hidden"
                                    />
                                    <span className="hidden print:inline">
                                      {at.telefone_emergencia || '—'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* TITULARES (1 a 15 no XV | 1 a 7 no Sevens) */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 print:text-black">
                      Titulares (1 a {totalTitulares})
                    </h3>
                    <div className="space-y-2">
                      {slots
                        .filter((s) => s.numero <= totalTitulares)
                        .map((slot) => {
                          const selecionado = alunos.find((a) => a.id === slot.aluno_id);
                          return (
                            <div
                              key={slot.numero}
                              className="flex items-center gap-2 bg-zinc-800/50 print:bg-zinc-100 border border-zinc-700/60 print:border-zinc-300 rounded-lg p-2"
                            >
                              <span className="w-7 text-center font-bold text-xs bg-emerald-600 print:bg-black text-white rounded py-1">
                                {slot.numero}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-zinc-400 print:text-zinc-600 truncate">
                                  {mapaPosicoes[slot.numero]}
                                </p>
                                <select
                                  value={slot.aluno_id}
                                  onChange={(e) => atualizarSlot(slot.numero, e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white print:hidden"
                                >
                                  <option value="">-- Selecionar atleta --</option>
                                  {alunos.map((a) => {
                                    const d = disponibilidades.find((x) => x.aluno_id === a.id);
                                    const tag =
                                      d?.status === 'disponivel'
                                        ? '✓'
                                        : d?.status === 'duvida'
                                        ? '?'
                                        : d?.status === 'indisponivel'
                                        ? '✕'
                                        : '';
                                    return (
                                      <option key={a.id} value={a.id}>
                                        {tag ? `[${tag}] ` : ''}
                                        {a.nome_completo} ({a.posicao || '-'})
                                      </option>
                                    );
                                  })}
                                </select>
                                <p className="hidden print:block text-xs font-semibold">
                                  {selecionado
                                    ? `${selecionado.nome_completo}${slot.capitao ? ' (C)' : ''}`
                                    : '______________________'}
                                </p>
                              </div>
                              <button
                                type="button"
                                title="Marcar como Capitão"
                                onClick={() => alternarCapitao(slot.numero)}
                                className={`text-[10px] font-bold px-2 py-1 rounded border print:hidden ${
                                  slot.capitao
                                    ? 'bg-amber-600 border-amber-500'
                                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                }`}
                              >
                                (C)
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* RESERVAS / SUPLENTES (16 a 23 no XV | 8 a 12 no Sevens) */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 print:text-black">
                      Suplentes / Banco ({totalTitulares + 1} a {slots.length})
                    </h3>
                    <div className="space-y-2">
                      {slots
                        .filter((s) => s.numero > totalTitulares)
                        .map((slot) => {
                          const selecionado = alunos.find((a) => a.id === slot.aluno_id);
                          return (
                            <div
                              key={slot.numero}
                              className="flex items-center gap-2 bg-zinc-800/50 print:bg-zinc-100 border border-zinc-700/60 print:border-zinc-300 rounded-lg p-2"
                            >
                              <span className="w-7 text-center font-bold text-xs bg-zinc-700 print:bg-zinc-800 text-white rounded py-1">
                                {slot.numero}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] text-zinc-400 print:text-zinc-600 truncate">
                                  {mapaPosicoes[slot.numero]}
                                </p>
                                <select
                                  value={slot.aluno_id}
                                  onChange={(e) => atualizarSlot(slot.numero, e.target.value)}
                                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white print:hidden"
                                >
                                  <option value="">-- Selecionar reserva --</option>
                                  {alunos.map((a) => {
                                    const d = disponibilidades.find((x) => x.aluno_id === a.id);
                                    const tag =
                                      d?.status === 'disponivel'
                                        ? '✓'
                                        : d?.status === 'duvida'
                                        ? '?'
                                        : d?.status === 'indisponivel'
                                        ? '✕'
                                        : '';
                                    return (
                                      <option key={a.id} value={a.id}>
                                        {tag ? `[${tag}] ` : ''}
                                        {a.nome_completo} ({a.posicao || '-'})
                                      </option>
                                    );
                                  })}
                                </select>
                                <p className="hidden print:block text-xs font-semibold">
                                  {selecionado
                                    ? `${selecionado.nome_completo}${slot.capitao ? ' (C)' : ''}`
                                    : '______________________'}
                                </p>
                              </div>
                              <button
                                type="button"
                                title="Marcar como Capitão"
                                onClick={() => alternarCapitao(slot.numero)}
                                className={`text-[10px] font-bold px-2 py-1 rounded border print:hidden ${
                                  slot.capitao
                                    ? 'bg-amber-600 border-amber-500'
                                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                }`}
                              >
                                (C)
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}