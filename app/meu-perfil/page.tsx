'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type RegistroPR = {
  id: string;
  atleta_id: string;
  exercicio: string;
  categoria: string;
  valor: number;
  unidade: string;
  data_registro: string;
  observacoes: string | null;
};

const EXERCICIOS_PADRAO = [
  { nome: 'Supino Reto', categoria: 'Força', unidade: 'kg', menorMelhor: false },
  { nome: 'Agachamento Livre', categoria: 'Força', unidade: 'kg', menorMelhor: false },
  { nome: 'Levantamento Terra', categoria: 'Força', unidade: 'kg', menorMelhor: false },
  { nome: 'Desenvolvimento Militar', categoria: 'Força', unidade: 'kg', menorMelhor: false },
  { nome: 'Barra Fixa (Peso Adicional)', categoria: 'Força', unidade: 'kg', menorMelhor: false },
  { nome: 'Power Clean / Arremesso', categoria: 'Potência / LPO', unidade: 'kg', menorMelhor: false },
  { nome: 'Bronco Test (1.2km)', categoria: 'Condicionamento', unidade: 'min', menorMelhor: true },
  { nome: 'Tiro 40 metros', categoria: 'Velocidade', unidade: 'seg', menorMelhor: true },
  { nome: 'Tiro 10 metros', categoria: 'Velocidade', unidade: 'seg', menorMelhor: true },
];

export default function MeuPerfilPRsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [nome, setNome] = useState('Atleta');
  const [posicao, setPosicao] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [registros, setRegistros] = useState<RegistroPR[]>([]);

  // Formulário de novo PR
  const [exercicioSelecionado, setExercicioSelecionado] = useState('Supino Reto');
  const [exercicioCustom, setExercicioCustom] = useState('');
  const [valor, setValor] = useState('');
  const [unidade, setUnidade] = useState('kg');
  const [categoria, setCategoria] = useState('Força');
  const [dataRegistro, setDataRegistro] = useState('');
  const [observacoes, setObservacoes] = useState('');

  useEffect(() => {
    setDataRegistro(new Date().toISOString().slice(0, 10));

    async function carregar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data: perfil } = await supabase
        .from('profiles')
        .select('nome_completo, posicao')
        .eq('id', user.id)
        .maybeSingle();

      if (perfil?.nome_completo) setNome(perfil.nome_completo);
      if (perfil?.posicao) setPosicao(perfil.posicao);

      await carregarPRs(user.id);
      setCarregando(false);
    }
    carregar();
  }, [router]);

  async function carregarPRs(uid: string) {
    const { data, error } = await supabase
      .from('atletas_prs')
      .select('*')
      .eq('atleta_id', uid)
      .order('data_registro', { ascending: false })
      .order('criado_em', { ascending: false });

    if (error) {
      setErro('Erro ao carregar PRs: ' + error.message);
    } else {
      setRegistros((data as RegistroPR[]) || []);
    }
  }

  function aoMudarExercicio(novoNome: string) {
    setExercicioSelecionado(novoNome);
    const padrao = EXERCICIOS_PADRAO.find((e) => e.nome === novoNome);
    if (padrao) {
      setUnidade(padrao.unidade);
      setCategoria(padrao.categoria);
    } else {
      setUnidade('kg');
      setCategoria('Força');
    }
  }

  async function salvarNovoPR(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !valor) return;

    const nomeFinal =
      exercicioSelecionado === 'Outro' ? exercicioCustom.trim() : exercicioSelecionado;
    if (!nomeFinal) {
      setErro('Informe o nome do exercício.');
      return;
    }

    setSalvando(true);
    setErro('');

    const { error } = await supabase.from('atletas_prs').insert({
      atleta_id: userId,
      exercicio: nomeFinal,
      categoria,
      valor: Number(valor.replace(',', '.')),
      unidade,
      data_registro: dataRegistro || new Date().toISOString().slice(0, 10),
      observacoes: observacoes.trim() || null,
    });

    if (error) {
      setErro('Erro ao registrar marca: ' + error.message);
    } else {
      setValor('');
      setObservacoes('');
      setExercicioCustom('');
      setAviso(`Nova marca de ${nomeFinal} salva no seu painel!`);
      setTimeout(() => setAviso(''), 3500);
      await carregarPRs(userId);
    }
    setSalvando(false);
  }

  async function excluirRegistro(id: string) {
    if (!userId || !confirm('Remover este registro do histórico?')) return;
    await supabase.from('atletas_prs').delete().eq('id', id);
    await carregarPRs(userId);
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando seus PRs...</div>;
  }

  // Agrupa os melhores recordes atuais por exercício
  const melhoresPorExercicio: Record<string, { atual: RegistroPR; anterior?: RegistroPR }> = {};

  registros.forEach((reg) => {
    const padrao = EXERCICIOS_PADRAO.find((e) => e.nome === reg.exercicio);
    const menorMelhor = padrao?.menorMelhor ?? (reg.unidade === 'min' || reg.unidade === 'seg');

    if (!melhoresPorExercicio[reg.exercicio]) {
      melhoresPorExercicio[reg.exercicio] = { atual: reg };
    } else {
      const atual = melhoresPorExercicio[reg.exercicio].atual;
      const superou = menorMelhor ? reg.valor < atual.valor : reg.valor > atual.valor;
      if (superou) {
        melhoresPorExercicio[reg.exercicio] = { atual: reg, anterior: atual };
      } else if (!melhoresPorExercicio[reg.exercicio].anterior) {
        melhoresPorExercicio[reg.exercicio].anterior = reg;
      }
    }
  });

  const listaMelhores = Object.values(melhoresPorExercicio);

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">
              🏋️ Meus Recordes Pessoais (PRs) & Testes Físicos
            </h1>
            <p className="text-xs text-zinc-400">
              {nome} {posicao ? `• ${posicao}` : ''} • Evolução de Força e Condicionamento
            </p>
          </div>
          <Link
            href="/"
            className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg transition"
          >
            ← Início
          </Link>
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

        {/* QUADRO DE RECORDES PESSOAIS (MELHORES MARCAS ATUAIS) */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
            🏆 Minhas Melhores Marcas Atuais
          </h2>

          {listaMelhores.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-400">
              Você ainda não anotou nenhum PR. Use o formulário abaixo para registrar seu Supino, Agachamento, Terra ou Bronco Test!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {listaMelhores.map(({ atual, anterior }) => {
                const diff = anterior ? Number((atual.valor - anterior.valor).toFixed(2)) : null;
                return (
                  <div
                    key={atual.exercicio}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        {atual.categoria}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {new Date(atual.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white pt-1">{atual.exercicio}</h3>

                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold text-amber-400">
                        {atual.valor} {atual.unidade}
                      </span>
                      {diff !== null && diff !== 0 && (
                        <span className="text-[11px] font-semibold text-emerald-400">
                          ({diff > 0 ? `+${diff}` : diff} {atual.unidade})
                        </span>
                      )}
                    </div>

                    {atual.observacoes && (
                      <p className="text-[11px] text-zinc-400 truncate">{atual.observacoes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* FORMULÁRIO PARA REGISTRAR NOVO PR */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white">+ Registrar Nova Marca / PR</h2>

          <form onSubmit={salvarNovoPR} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Exercício / Teste</label>
                <select
                  value={exercicioSelecionado}
                  onChange={(e) => aoMudarExercicio(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                >
                  {EXERCICIOS_PADRAO.map((ex) => (
                    <option key={ex.nome} value={ex.nome}>
                      {ex.nome} ({ex.unidade})
                    </option>
                  ))}
                  <option value="Outro">+ Outro Exercício...</option>
                </select>
              </div>

              {exercicioSelecionado === 'Outro' && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nome do Exercício</label>
                  <input
                    type="text"
                    required
                    value={exercicioCustom}
                    onChange={(e) => setExercicioCustom(e.target.value)}
                    placeholder="Ex: Leg Press 45°, Remada Curvada..."
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Carga / Tempo ({unidade})
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    placeholder={unidade === 'kg' ? 'Ex: 100' : 'Ex: 4.50'}
                    className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                  />
                  <select
                    value={unidade}
                    onChange={(e) => setUnidade(e.target.value)}
                    className="rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 text-xs text-white"
                  >
                    <option value="kg">kg</option>
                    <option value="reps">reps</option>
                    <option value="min">min</option>
                    <option value="seg">seg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Data da Marca</label>
                <input
                  type="date"
                  required
                  value={dataRegistro}
                  onChange={(e) => setDataRegistro(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Observações (ex: 1RM, 3 repetições, com cinto...)
              </label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: 1RM limpo, sem ajuda..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg text-xs transition"
            >
              {salvando ? 'Salvando PR...' : 'Salvar Recorde Pessoal'}
            </button>
          </form>
        </section>

        {/* HISTÓRICO COMPLETO DE EVOLUÇÃO */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            Histórico de Evolução ({registros.length} registros)
          </h2>

          {registros.length === 0 ? (
            <p className="text-xs text-zinc-400">Nenhum registro histórico ainda.</p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {registros.map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-white">{r.exercicio}</span>
                    <span className="text-zinc-400 ml-2">
                      ({new Date(r.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')})
                    </span>
                    {r.observacoes && (
                      <p className="text-[11px] text-zinc-400">{r.observacoes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-bold text-emerald-400 text-sm">
                      {r.valor} {r.unidade}
                    </span>
                    <button
                      onClick={() => excluirRegistro(r.id)}
                      title="Excluir registro"
                      className="text-zinc-500 hover:text-red-400 px-1.5"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}