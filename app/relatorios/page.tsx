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
  projeto_vinculado: string | null;
};

type Aluno = {
  id: string;
  nome_completo: string;
  posicao: string | null;
  sexo: string | null;
};

type EventoTreino = {
  id: string;
  titulo: string;
  local: string;
  data_hora: string;
  status_treino: string;
  motivo_alteracao: string | null;
  confirmado_em: string | null;
};

type Chamada = {
  evento_id: string;
  aluno_id: string;
  status: 'presente' | 'ausente' | 'justificado';
  origem: string;
};

export default function RelatoriosPage() {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState(false);
  const [carregando, setCarregando] = useState(true);

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaId, setTurmaId] = useState('');
  const [mesAno, setMesAno] = useState(''); // Formato YYYY-MM
  const [incluirNaoConfirmados, setIncluirNaoConfirmados] = useState(false);

  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [treinos, setTreinos] = useState<EventoTreino[]>([]);
  const [chamadas, setChamadas] = useState<Chamada[]>([]);
  const [dataGeracao, setDataGeracao] = useState('');
  const [codigoVerificacao, setCodigoVerificacao] = useState('');

  useEffect(() => {
    async function inicializar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }

      const { data: perfil } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const staff = ['treinador', 'fisioterapeuta', 'admin'].includes(perfil?.role || '');
      setAutorizado(staff);

      if (staff) {
        const hoje = new Date();
        const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
        setMesAno(mesAtual);

        const { data: listaTurmas } = await supabase
          .from('turmas')
          .select('*')
          .eq('ativa', true)
          .order('nome', { ascending: true });

        if (listaTurmas && listaTurmas.length > 0) {
          setTurmas(listaTurmas);
          setTurmaId(listaTurmas[0].id);
        }
      }
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  useEffect(() => {
    if (turmaId && mesAno) {
      carregarDadosRelatorio();
    }
  }, [turmaId, mesAno, incluirNaoConfirmados]);

  async function carregarDadosRelatorio() {
    const [anoStr, mesStr] = mesAno.split('-');
    const ano = Number(anoStr);
    const mes = Number(mesStr);

    const inicioMes = new Date(ano, mes - 1, 1, 0, 0, 0).toISOString();
    const fimMes = new Date(ano, mes, 0, 23, 59, 59).toISOString();

    const [resVinculos, resTreinos] = await Promise.all([
      supabase
        .from('turma_alunos')
        .select('alunos_clube(*)')
        .eq('turma_id', turmaId),
      supabase
        .from('eventos')
        .select('*')
        .eq('turma_id', turmaId)
        .gte('data_hora', inicioMes)
        .lte('data_hora', fimMes)
        .order('data_hora', { ascending: true }),
    ]);

    const listaAlunos: Aluno[] = (resVinculos.data || [])
      .map((v: any) => v.alunos_clube)
      .filter((a: any) => a && a.ativo)
      .sort((a: Aluno, b: Aluno) => a.nome_completo.localeCompare(b.nome_completo));

    let listaTreinos: EventoTreino[] = resTreinos.data || [];
    if (!incluirNaoConfirmados) {
      listaTreinos = listaTreinos.filter((t) => t.status_treino === 'confirmado');
    }

    setAlunos(listaAlunos);
    setTreinos(listaTreinos);

    if (listaTreinos.length > 0) {
      const idsTreinos = listaTreinos.map((t) => t.id);
      const { data: listaChamadas } = await supabase
        .from('chamadas_treino')
        .select('evento_id, aluno_id, status, origem')
        .in('evento_id', idsTreinos);
      setChamadas(listaChamadas || []);
    } else {
      setChamadas([]);
    }

    const agora = new Date();
    setDataGeracao(agora.toLocaleString('pt-BR'));
    setCodigoVerificacao(
      `JRC-${anoStr}${mesStr}-${turmaId.slice(0, 4).toUpperCase()}-${String(agora.getTime()).slice(-4)}`
    );
  }

  function siglaStatus(alunoId: string, eventoId: string) {
    const reg = chamadas.find((c) => c.aluno_id === alunoId && c.evento_id === eventoId);
    if (!reg) return '-';
    if (reg.status === 'presente') return 'P';
    if (reg.status === 'justificado') return 'J';
    return 'F';
  }

  function calcularResumoAluno(alunoId: string) {
    if (treinos.length === 0) return { presencas: 0, faltas: 0, percentual: 0 };
    let presencas = 0;
    let faltas = 0;

    treinos.forEach((t) => {
      const reg = chamadas.find((c) => c.aluno_id === alunoId && c.evento_id === t.id);
      if (reg?.status === 'presente') presencas += 1;
      else if (reg?.status === 'ausente') faltas += 1;
    });

    const percentual = Math.round((presencas / treinos.length) * 100);
    return { presencas, faltas, percentual };
  }

  function exportarCSV() {
    const turmaAtual = turmas.find((t) => t.id === turmaId);
    if (!turmaAtual) return;

    const cabecalhoDatas = treinos.map((t) =>
      new Date(t.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    );

    const linhas: string[][] = [
      ['JOACA RUGBY CLUBE - RELATÓRIO MENSAL DE FREQUÊNCIA'],
      [`Projeto: ${turmaAtual.projeto_vinculado || 'Clube'}`, `Turma: ${turmaAtual.nome}`, `Competência: ${mesAno}`],
      [`Gerado em: ${dataGeracao}`, `Código Verificação: ${codigoVerificacao}`],
      [],
      ['Atleta', 'Posição', ...cabecalhoDatas, 'Total Presenças', 'Total Treinos', '% Frequência'],
    ];

    alunos.forEach((aluno) => {
      const resumo = calcularResumoAluno(aluno.id);
      const celulasDias = treinos.map((t) => siglaStatus(aluno.id, t.id));
      linhas.push([
        aluno.nome_completo,
        aluno.posicao || '-',
        ...celulasDias,
        String(resumo.presencas),
        String(treinos.length),
        `${resumo.percentual}%`,
      ]);
    });

    const csvConteudo =
      '\uFEFF' + linhas.map((l) => l.map((c) => `"${c}"`).join(';')).join('\n');
    const blob = new Blob([csvConteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Frequencia_${turmaAtual.nome.replace(/\s+/g, '_')}_${mesAno}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function imprimirPDF() {
    window.print();
  }

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando relatórios...
      </div>
    );
  }

  if (!autorizado) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-red-700">Acesso Restrito</h1>
        <Link
          href="/"
          className="bg-[#061F33] text-white px-4 py-2 rounded-xl text-sm font-bold"
        >
          Voltar para Início
        </Link>
      </div>
    );
  }

  const turmaAtual = turmas.find((t) => t.id === turmaId);
  const mediaFrequenciaTurma =
    alunos.length > 0 && treinos.length > 0
      ? Math.round(
          alunos.reduce((acc, a) => acc + calcularResumoAluno(a.id).percentual, 0) / alunos.length
        )
      : 0;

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
              href="/turmas"
              className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
            >
              📋 Turmas & Chamada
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
            Relatório Mensal de Frequência
          </h1>
          <p className="text-xs text-slate-500">
            Prestação de Contas • FESPORTE / PIE & Controle Interno
          </p>
        </div>

        {/* Controles e Filtros (Oculto na impressão) */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4 print:hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Turma / Projeto
              </label>
              <select
                value={turmaId}
                onChange={(e) => setTurmaId(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] font-medium"
              >
                {turmas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome} {t.projeto_vinculado ? `(${t.projeto_vinculado})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Mês de Referência
              </label>
              <input
                type="month"
                value={mesAno}
                onChange={(e) => setMesAno(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A]"
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <div className="flex gap-2">
                <button
                  onClick={exportarCSV}
                  disabled={treinos.length === 0}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-[#0A253A] border border-slate-200 disabled:opacity-40 text-xs font-bold py-2.5 px-3 rounded-xl transition"
                >
                  📊 Baixar CSV (Excel)
                </button>
                <button
                  onClick={imprimirPDF}
                  disabled={treinos.length === 0}
                  className="flex-1 bg-[#061F33] hover:bg-[#0B3554] text-white disabled:opacity-40 text-xs font-bold py-2.5 px-3 rounded-xl transition"
                >
                  🖨️ Gerar PDF (gov.br)
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirNaoConfirmados}
              onChange={(e) => setIncluirNaoConfirmados(e.target.checked)}
              className="rounded border-slate-300 accent-emerald-600"
            />
            Incluir treinos ainda não confirmados (apenas para conferência prévia — relatórios oficiais usam somente listas confirmadas)
          </label>
        </section>

        {/* FOLHA DO RELATÓRIO (FORMATADA PARA TELA E PDF) */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-6 shadow-sm space-y-5 print:border-zinc-300 print:rounded-none print:shadow-none print:p-4">
          {/* Cabeçalho Institucional do Documento */}
          <div className="border-b border-slate-200 print:border-zinc-400 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0E6BA8] print:text-black">
                Joaca Rugby Clube • CNPJ 12.196.918/0001-37
              </p>
              <h2 className="text-lg font-extrabold text-[#0A253A] print:text-black">
                Lista Mensal de Frequência — {turmaAtual?.nome || ''}
              </h2>
              <p className="text-xs text-slate-600 print:text-zinc-700">
                Projeto: <strong className="text-[#0A253A]">{turmaAtual?.projeto_vinculado || 'Atividade Regular do Clube'}</strong> • Local: {turmaAtual?.local_padrao} • Competência: <strong className="text-[#0A253A]">{mesAno}</strong>
              </p>
            </div>

            <div className="text-left sm:text-right text-[11px] text-slate-500 print:text-zinc-700">
              <p>Gerado em: {dataGeracao}</p>
              <p>
                Cód. Verificação: <strong className="text-[#0A253A]">{codigoVerificacao}</strong>
              </p>
            </div>
          </div>

          {/* Indicadores Resumidos */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-slate-50 print:bg-zinc-100 border border-slate-200 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500 print:text-zinc-600">
                Atletas na Turma
              </p>
              <p className="text-lg font-extrabold text-[#0A253A]">{alunos.length}</p>
            </div>
            <div className="bg-slate-50 print:bg-zinc-100 border border-slate-200 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500 print:text-zinc-600">
                Treinos Confirmados
              </p>
              <p className="text-lg font-extrabold text-[#0A253A]">{treinos.length}</p>
            </div>
            <div className="bg-slate-50 print:bg-zinc-100 border border-slate-200 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] font-semibold text-slate-500 print:text-zinc-600">
                Frequência Média
              </p>
              <p className="text-lg font-extrabold text-emerald-700 print:text-black">
                {mediaFrequenciaTurma}%
              </p>
            </div>
          </div>

          {/* Grade Atletas x Datas */}
          {treinos.length === 0 ? (
            <p className="text-sm text-slate-500 print:text-zinc-600 text-center py-6">
              Nenhum treino confirmado encontrado para esta turma no mês selecionado.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 print:border-zinc-400 text-left bg-slate-50 text-[#0A253A]">
                    <th className="py-2 px-2 font-extrabold">Atleta</th>
                    <th className="py-2 px-2 font-extrabold">Posição</th>
                    {treinos.map((t) => (
                      <th key={t.id} className="py-2 px-1.5 text-center font-extrabold">
                        {new Date(t.data_hora).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </th>
                    ))}
                    <th className="py-2 px-2 text-center font-extrabold">Presenças</th>
                    <th className="py-2 px-2 text-right font-extrabold">% Freq.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 print:divide-zinc-300">
                  {alunos.map((aluno) => {
                    const resumo = calcularResumoAluno(aluno.id);
                    return (
                      <tr key={aluno.id}>
                        <td className="py-2 px-2 font-bold text-[#0A253A]">
                          {aluno.nome_completo}
                        </td>
                        <td className="py-2 px-2 text-slate-500 print:text-zinc-700">
                          {aluno.posicao || '-'}
                        </td>
                        {treinos.map((t) => {
                          const sigla = siglaStatus(aluno.id, t.id);
                          const cor =
                            sigla === 'P'
                              ? 'text-emerald-700 font-extrabold print:text-black'
                              : sigla === 'J'
                              ? 'text-amber-700 font-bold print:text-black'
                              : sigla === 'F'
                              ? 'text-red-600 font-bold print:text-black'
                              : 'text-slate-400';
                          return (
                            <td key={t.id} className={`py-2 px-1.5 text-center ${cor}`}>
                              {sigla}
                            </td>
                          );
                        })}
                        <td className="py-2 px-2 text-center font-medium">
                          {resumo.presencas}/{treinos.length}
                        </td>
                        <td className="py-2 px-2 text-right font-extrabold text-[#0A253A]">
                          {resumo.percentual}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Legenda e Detalhamento dos Treinos */}
          {treinos.length > 0 && (
            <div className="text-[11px] text-slate-600 print:text-zinc-700 space-y-2 pt-2 border-t border-slate-200 print:border-zinc-300">
              <p>
                <strong className="text-[#0A253A]">Legenda:</strong> P = Presente • J = Ausência Justificada • F = Falta • (-) = Sem registro
              </p>
              <div>
                <strong className="text-[#0A253A]">Treinos incluídos neste relatório:</strong>
                <ul className="list-disc list-inside mt-1 space-y-0.5">
                  {treinos.map((t) => (
                    <li key={t.id}>
                      {new Date(t.data_hora).toLocaleString('pt-BR')} — {t.titulo} ({t.local}) [{t.status_treino.toUpperCase()}]
                      {t.motivo_alteracao ? ` — Correção: ${t.motivo_alteracao}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Campos de Assinatura (Visível na impressão / PDF para gov.br) */}
          <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs">
            <div className="border-t border-slate-400 print:border-black pt-2">
              <p className="font-bold text-[#0A253A]">Professor / Técnico Responsável</p>
              <p className="text-[11px] text-slate-500 print:text-zinc-600">
                Assinatura Digital (gov.br)
              </p>
            </div>
            <div className="border-t border-slate-400 print:border-black pt-2">
              <p className="font-bold text-[#0A253A]">Coordenação Técnica • Joaca Rugby Clube</p>
              <p className="text-[11px] text-slate-500 print:text-zinc-600">
                Assinatura Digital (gov.br)
              </p>
            </div>
          </div>
        </section>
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