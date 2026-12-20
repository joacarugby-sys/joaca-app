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
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando relatórios...</div>;
  }

  if (!autorizado) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-red-400">Acesso Restrito</h1>
        <Link href="/" className="bg-zinc-800 px-4 py-2 rounded-lg text-sm">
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
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8 print:bg-white print:text-black print:p-0">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Cabeçalho de Navegação (Oculto na impressão) */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4 print:hidden">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Relatório Mensal de Frequência</h1>
            <p className="text-xs text-zinc-400">
              Prestação de Contas • FESPORTE / PIE & Controle Interno
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/turmas"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              📋 Turmas & Chamada
            </Link>
            <Link
              href="/"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
            >
              ← Início
            </Link>
          </div>
        </header>

        {/* Controles e Filtros (Oculto na impressão) */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 print:hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Turma / Projeto</label>
              <select
                value={turmaId}
                onChange={(e) => setTurmaId(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
              >
                {turmas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome} {t.projeto_vinculado ? `(${t.projeto_vinculado})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Mês de Referência</label>
              <input
                type="month"
                value={mesAno}
                onChange={(e) => setMesAno(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <div className="flex gap-2">
                <button
                  onClick={exportarCSV}
                  disabled={treinos.length === 0}
                  className="flex-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 disabled:opacity-40 text-xs font-semibold py-2.5 px-3 rounded-lg transition"
                >
                  📊 Baixar CSV (Excel)
                </button>
                <button
                  onClick={imprimirPDF}
                  disabled={treinos.length === 0}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold py-2.5 px-3 rounded-lg transition"
                >
                  🖨️ Gerar PDF (gov.br)
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirNaoConfirmados}
              onChange={(e) => setIncluirNaoConfirmados(e.target.checked)}
              className="rounded bg-zinc-800 border-zinc-700"
            />
            Incluir treinos ainda não confirmados (apenas para conferência prévia — relatórios oficiais usam somente listas confirmadas)
          </label>
        </section>

        {/* FOLHA DO RELATÓRIO (FORMATADA PARA TELA E PDF) */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5 print:bg-white print:border-zinc-300 print:rounded-none print:p-4">
          {/* Cabeçalho Institucional do Documento */}
          <div className="border-b border-zinc-800 print:border-zinc-400 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 print:text-black">
                Joaca Rugby Clube • CNPJ 12.196.918/0001-37
              </p>
              <h2 className="text-lg font-bold text-white print:text-black">
                Lista Mensal de Frequência — {turmaAtual?.nome || ''}
              </h2>
              <p className="text-xs text-zinc-400 print:text-zinc-700">
                Projeto: <strong>{turmaAtual?.projeto_vinculado || 'Atividade Regular do Clube'}</strong> • Local: {turmaAtual?.local_padrao} • Competência: <strong>{mesAno}</strong>
              </p>
            </div>

            <div className="text-left sm:text-right text-[11px] text-zinc-400 print:text-zinc-700">
              <p>Gerado em: {dataGeracao}</p>
              <p>Cód. Verificação: <strong>{codigoVerificacao}</strong></p>
            </div>
          </div>

          {/* Indicadores Resumidos */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-zinc-800/60 print:bg-zinc-100 border border-zinc-700/60 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] text-zinc-400 print:text-zinc-600">Atletas na Turma</p>
              <p className="text-lg font-bold">{alunos.length}</p>
            </div>
            <div className="bg-zinc-800/60 print:bg-zinc-100 border border-zinc-700/60 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] text-zinc-400 print:text-zinc-600">Treinos Confirmados</p>
              <p className="text-lg font-bold">{treinos.length}</p>
            </div>
            <div className="bg-zinc-800/60 print:bg-zinc-100 border border-zinc-700/60 print:border-zinc-300 rounded-xl p-3">
              <p className="text-[11px] text-zinc-400 print:text-zinc-600">Frequência Média</p>
              <p className="text-lg font-bold text-emerald-400 print:text-black">{mediaFrequenciaTurma}%</p>
            </div>
          </div>

          {/* Grade Atletas x Datas */}
          {treinos.length === 0 ? (
            <p className="text-sm text-zinc-400 print:text-zinc-600 text-center py-6">
              Nenhum treino confirmado encontrado para esta turma no mês selecionado.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-zinc-700 print:border-zinc-400 text-left">
                    <th className="py-2 px-2 font-semibold">Atleta</th>
                    <th className="py-2 px-2 font-semibold">Posição</th>
                    {treinos.map((t) => (
                      <th key={t.id} className="py-2 px-1.5 text-center font-semibold">
                        {new Date(t.data_hora).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </th>
                    ))}
                    <th className="py-2 px-2 text-center font-semibold">Presenças</th>
                    <th className="py-2 px-2 text-right font-semibold">% Freq.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 print:divide-zinc-300">
                  {alunos.map((aluno) => {
                    const resumo = calcularResumoAluno(aluno.id);
                    return (
                      <tr key={aluno.id}>
                        <td className="py-2 px-2 font-medium">{aluno.nome_completo}</td>
                        <td className="py-2 px-2 text-zinc-400 print:text-zinc-700">
                          {aluno.posicao || '-'}
                        </td>
                        {treinos.map((t) => {
                          const sigla = siglaStatus(aluno.id, t.id);
                          const cor =
                            sigla === 'P'
                              ? 'text-emerald-400 font-bold print:text-black'
                              : sigla === 'J'
                              ? 'text-amber-400 print:text-black'
                              : sigla === 'F'
                              ? 'text-red-400 print:text-black'
                              : 'text-zinc-500';
                          return (
                            <td key={t.id} className={`py-2 px-1.5 text-center ${cor}`}>
                              {sigla}
                            </td>
                          );
                        })}
                        <td className="py-2 px-2 text-center">
                          {resumo.presencas}/{treinos.length}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold">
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
            <div className="text-[11px] text-zinc-400 print:text-zinc-700 space-y-2 pt-2 border-t border-zinc-800 print:border-zinc-300">
              <p>
                <strong>Legenda:</strong> P = Presente • J = Ausência Justificada • F = Falta • (-) = Sem registro
              </p>
              <div>
                <strong>Treinos incluídos neste relatório:</strong>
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
            <div className="border-t border-zinc-600 print:border-black pt-2">
              <p className="font-semibold">Professor / Técnico Responsável</p>
              <p className="text-[11px] text-zinc-400 print:text-zinc-600">Assinatura Digital (gov.br)</p>
            </div>
            <div className="border-t border-zinc-600 print:border-black pt-2">
              <p className="font-semibold">Coordenação Técnica • Joaca Rugby Clube</p>
              <p className="text-[11px] text-zinc-400 print:text-zinc-600">Assinatura Digital (gov.br)</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}