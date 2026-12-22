'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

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
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando prancheta...
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-red-700">
          Área Exclusiva da Comissão Técnica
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

          <div className="flex items-center gap-2">
            <Link
              href="/calendario"
              className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
            >
              📅 Cadastrar Jogos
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

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-4 print:max-w-none print:p-0">
        <div className="print:hidden">
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            Dashboard de Jogos, Escalação & Lista de Viagem
          </h1>
          <p className="text-xs text-slate-500">
            Disponibilidade do Elenco • Súmula XV (23) / Sevens (12) • Manifesto de Passageiros
          </p>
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

        {jogos.length === 0 ? (
          <section className="bg-white border border-slate-200/70 rounded-2xl p-6 text-center space-y-3 shadow-sm">
            <p className="text-sm text-slate-600 font-medium">
              Nenhum jogo cadastrado ainda no calendário do ano.
            </p>
            <Link
              href="/calendario"
              className="inline-block bg-[#061F33] hover:bg-[#0B3554] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
            >
              + Cadastrar Primeiro Jogo no Calendário
            </Link>
          </section>
        ) : (
          <>
            {/* SELETOR DE JOGO E MODALIDADE */}
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4 print:hidden">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Selecione o Jogo
                  </label>
                  <select
                    value={jogoId}
                    onChange={(e) => setJogoId(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] font-medium"
                  >
                    {jogos.map((j) => (
                      <option key={j.id} value={j.id}>
                        {new Date(j.data_hora).toLocaleDateString('pt-BR')} — {j.titulo} ({j.local})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Formato da Súmula
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => alterarModalidade('XV')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                        modalidade === 'XV'
                          ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      Rugby XV (23)
                    </button>
                    <button
                      type="button"
                      onClick={() => alterarModalidade('Sevens')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                        modalidade === 'Sevens'
                          ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A] shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      Sevens (12)
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* DASHBOARD DE DISPONIBILIDADE DO ELENCO PARA ESTE JOGO */}
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#0A253A]">
                  Disponibilidade do Elenco para este Jogo
                </h2>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    ✓ Disponíveis: {disponiveis.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                    ? Dúvida: {emDuvida.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 border border-red-200">
                    ✕ Indisponíveis: {indisponiveis.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Sem resposta: {semResposta.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2">
                  <h3 className="font-extrabold text-emerald-800 uppercase">
                    ✓ Disponíveis ({disponiveis.length})
                  </h3>
                  {disponiveis.length === 0 ? (
                    <p className="text-slate-500">Nenhum atleta confirmou disponibilidade.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {disponiveis.map((a) => {
                        const lesao = a.profile_id ? profilesLesionados[a.profile_id] : null;
                        return (
                          <li key={a.id} className="flex items-center justify-between">
                            <span className="font-medium text-[#0A253A]">
                              {a.nome_completo}{' '}
                              <span className="text-slate-500">({a.posicao || '-'})</span>
                            </span>
                            {lesao && (
                              <span
                                title={`Lesão ativa: ${lesao}`}
                                className="text-[10px] bg-red-100 text-red-800 border border-red-200 font-bold px-1.5 py-0.5 rounded"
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

                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2">
                  <h3 className="font-extrabold text-amber-800 uppercase">
                    ? Em Dúvida ({emDuvida.length})
                  </h3>
                  {emDuvida.length === 0 ? (
                    <p className="text-slate-500">Nenhum atleta em dúvida.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {emDuvida.map((a) => {
                        const d = disponibilidades.find((x) => x.aluno_id === a.id);
                        return (
                          <li key={a.id}>
                            <span className="font-bold text-[#0A253A]">{a.nome_completo}</span>
                            {d?.observacao && (
                              <span className="block text-[11px] text-slate-600">
                                Obs: {d.observacao}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="bg-red-50/70 border border-red-200 rounded-xl p-3 space-y-2">
                  <h3 className="font-extrabold text-red-800 uppercase">
                    ✕ Indisponíveis ({indisponiveis.length})
                  </h3>
                  {indisponiveis.length === 0 ? (
                    <p className="text-slate-500">Nenhuma baixa informada.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {indisponiveis.map((a) => {
                        const d = disponibilidades.find((x) => x.aluno_id === a.id);
                        return (
                          <li key={a.id}>
                            <span className="font-bold text-[#0A253A]">{a.nome_completo}</span>
                            {d?.observacao && (
                              <span className="block text-[11px] text-slate-600">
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
            <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-5 print:border-zinc-300 print:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 print:border-zinc-400 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0A253A] print:text-black">
                    {modoListaViagem
                      ? `Lista de Passageiros (ANTT/FESPORTE) — ${jogoAtual?.titulo}`
                      : `Súmula de Escalação — ${jogoAtual?.titulo} (${modalidade})`}
                  </h2>
                  <p className="text-xs text-slate-500 print:text-zinc-700">
                    {jogoAtual && new Date(jogoAtual.data_hora).toLocaleString('pt-BR')} •{' '}
                    {jogoAtual?.local} • Convocados:{' '}
                    <strong className="text-[#0A253A]">
                      {totalEscalados}/{slots.length}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  <button
                    onClick={() => setModoListaViagem(!modoListaViagem)}
                    className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-2 rounded-xl transition"
                  >
                    🚌 {modoListaViagem ? 'Voltar p/ Súmula' : 'Lista de Passageiros'}
                  </button>
                  <button
                    onClick={copiarEscalacaoWhatsApp}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-[#0A253A] font-bold border border-slate-200 px-3 py-2 rounded-xl transition"
                  >
                    📋 Copiar WhatsApp
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="text-xs bg-slate-100 hover:bg-slate-200 text-[#0A253A] font-bold border border-slate-200 px-3 py-2 rounded-xl transition"
                  >
                    🖨️ Imprimir
                  </button>
                  <button
                    onClick={salvarEscalacao}
                    disabled={salvando}
                    className="text-xs bg-[#061F33] hover:bg-[#0B3554] text-white font-bold px-4 py-2 rounded-xl transition"
                  >
                    {salvando ? 'Salvando...' : '✓ Salvar Escalação'}
                  </button>
                </div>
              </div>

              {modoListaViagem ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-600 print:text-zinc-700">
                      Relação nominal dos <strong>{totalEscalados} atletas convocados</strong> para embarque (ANTT / Prestação de Contas FESPORTE). Os dados preenchidos ficam salvos automaticamente no cadastro do atleta.
                    </p>
                    <button
                      onClick={exportarListaPassageirosCSV}
                      className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2 rounded-xl print:hidden"
                    >
                      📥 Baixar CSV Ônibus
                    </button>
                  </div>

                  {totalEscalados === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      Nenhum atleta escalado ainda. Volte para a súmula e selecione os convocados.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-300 print:border-zinc-400 text-[#0A253A] bg-slate-50">
                            <th className="py-2 px-2">#</th>
                            <th className="py-2 px-2">Nome Completo</th>
                            <th className="py-2 px-2">Data Nasc.</th>
                            <th className="py-2 px-2">CPF</th>
                            <th className="py-2 px-2">RG</th>
                            <th className="py-2 px-2">Tel. Emergência</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 print:divide-zinc-300">
                          {slots
                            .filter((s) => s.aluno_id !== '')
                            .map((s) => {
                              const at = alunos.find((a) => a.id === s.aluno_id);
                              if (!at) return null;
                              return (
                                <tr key={s.numero}>
                                  <td className="py-2 px-2 font-extrabold">{s.numero}</td>
                                  <td className="py-2 px-2 font-bold">{at.nome_completo}</td>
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
                                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-32 text-[#0A253A] print:hidden"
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
                                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-32 text-[#0A253A] print:hidden"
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
                                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-28 text-[#0A253A] print:hidden"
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
                                      className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs w-36 text-[#0A253A] print:hidden"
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
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 print:text-black">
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
                              className="flex items-center gap-2 bg-slate-50 print:bg-zinc-100 border border-slate-200 print:border-zinc-300 rounded-xl p-2"
                            >
                              <span className="w-7 text-center font-extrabold text-xs bg-[#061F33] print:bg-black text-white rounded-lg py-1">
                                {slot.numero}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] font-semibold text-slate-500 print:text-zinc-600 truncate">
                                  {mapaPosicoes[slot.numero]}
                                </p>
                                <select
                                  value={slot.aluno_id}
                                  onChange={(e) => atualizarSlot(slot.numero, e.target.value)}
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-[#0A253A] font-medium print:hidden"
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
                                className={`text-[10px] font-extrabold px-2 py-1 rounded-lg border print:hidden ${
                                  slot.capitao
                                    ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A]'
                                    : 'bg-white border-slate-300 text-slate-500'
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
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-700 print:text-black">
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
                              className="flex items-center gap-2 bg-slate-50 print:bg-zinc-100 border border-slate-200 print:border-zinc-300 rounded-xl p-2"
                            >
                              <span className="w-7 text-center font-extrabold text-xs bg-slate-600 print:bg-zinc-800 text-white rounded-lg py-1">
                                {slot.numero}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] font-semibold text-slate-500 print:text-zinc-600 truncate">
                                  {mapaPosicoes[slot.numero]}
                                </p>
                                <select
                                  value={slot.aluno_id}
                                  onChange={(e) => atualizarSlot(slot.numero, e.target.value)}
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-[#0A253A] font-medium print:hidden"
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
                                className={`text-[10px] font-extrabold px-2 py-1 rounded-lg border print:hidden ${
                                  slot.capitao
                                    ? 'bg-[#F59E0B] border-amber-500 text-[#0A253A]'
                                    : 'bg-white border-slate-300 text-slate-500'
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