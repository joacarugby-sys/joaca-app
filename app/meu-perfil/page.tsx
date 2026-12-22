'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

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
  const [alunoId, setAlunoId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Dados Pessoais & Viagem (Autoatendimento)
  const [nome, setNome] = useState('');
  const [posicao, setPosicao] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [telefoneEmergencia, setTelefoneEmergencia] = useState('');
  const [pesoKg, setPesoKg] = useState('');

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

      const [resPerfil, resAluno] = await Promise.all([
        supabase
          .from('profiles')
          .select('nome_completo, posicao')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('alunos_clube')
          .select(
            'id, nome_completo, posicao, data_nascimento, cpf, rg, telefone_emergencia, peso_kg'
          )
          .eq('profile_id', user.id)
          .maybeSingle(),
      ]);

      const p = resPerfil.data;
      const a = resAluno.data;

      if (a) {
        setAlunoId(a.id);
        setNome(a.nome_completo || p?.nome_completo || '');
        setPosicao(a.posicao || p?.posicao || '');
        setDataNascimento(a.data_nascimento ? a.data_nascimento.slice(0, 10) : '');
        setCpf(a.cpf || '');
        setRg(a.rg || '');
        setTelefoneEmergencia(a.telefone_emergencia || '');
        setPesoKg(a.peso_kg ? String(a.peso_kg) : '');
      } else if (p) {
        setNome(p.nome_completo || '');
        setPosicao(p.posicao || '');
      }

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

  async function salvarDadosPessoais(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;

    setSalvandoDados(true);
    setErro('');

    // Atualiza tabela profiles
    await supabase
      .from('profiles')
      .update({
        nome_completo: nome.trim(),
        posicao: posicao.trim() || null,
      })
      .eq('id', userId);

    // Atualiza (ou cria vínculo) em alunos_clube para aparecer na Lista de Passageiros
    const payloadAluno = {
      nome_completo: nome.trim(),
      posicao: posicao.trim() || null,
      data_nascimento: dataNascimento || null,
      cpf: cpf.trim() || null,
      rg: rg.trim() || null,
      telefone_emergencia: telefoneEmergencia.trim() || null,
      peso_kg: pesoKg ? Number(pesoKg.replace(',', '.')) : null,
    };

    if (alunoId) {
      const { error } = await supabase
        .from('alunos_clube')
        .update(payloadAluno)
        .eq('id', alunoId);

      if (error) {
        setErro('Erro ao salvar dados cadastrais: ' + error.message);
        setSalvandoDados(false);
        return;
      }
    } else {
      const { data: novoAluno, error } = await supabase
        .from('alunos_clube')
        .insert({
          ...payloadAluno,
          profile_id: userId,
          ativo: true,
        })
        .select('id')
        .single();

      if (error) {
        setErro('Erro ao vincular ficha cadastral: ' + error.message);
        setSalvandoDados(false);
        return;
      }
      if (novoAluno) setAlunoId(novoAluno.id);
    }

    setSalvandoDados(false);
    setAviso('Seus dados pessoais e documentos para viagem foram atualizados!');
    setTimeout(() => setAviso(''), 4000);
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
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando seu perfil...
      </div>
    );
  }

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
  const cadastroCompleto = Boolean(dataNascimento && cpf && rg && telefoneEmergencia);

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

          <Link
            href="/"
            className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-xl transition"
          >
            ← Início
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            🪪 Meu Perfil, Documentos & Recordes (PRs)
          </h1>
          <p className="text-xs text-slate-500">
            {nome} {posicao ? `• ${posicao}` : ''} • Ficha Cadastral e Evolução Física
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

        {/* SEÇÃO 1: AUTOATENDIMENTO DE DADOS PESSOAIS & VIAGEM (ANTT / EMERGÊNCIA) */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0A253A]">
                📋 Meus Dados Pessoais & Lista de Viagem (ANTT)
              </h2>
              <p className="text-xs text-slate-500">
                Mantenha seus documentos atualizados para embarque nos jogos fora e contato de emergência
              </p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                cadastroCompleto
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-amber-100 text-amber-800 border border-amber-300'
              }`}
            >
              {cadastroCompleto ? '✓ Ficha Completa' : '⚠ Faltam documentos'}
            </span>
          </div>

          <form onSubmit={salvarDadosPessoais} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nome Completo (igual ao documento)
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Data de Nascimento
                </label>
                <input
                  type="date"
                  value={dataNascimento}
                  onChange={(e) => setDataNascimento(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">CPF</label>
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  placeholder="000.000.000-00"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">RG</label>
                <input
                  type="text"
                  value={rg}
                  onChange={(e) => setRg(e.target.value)}
                  placeholder="Número do RG"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Telefone Emergência
                </label>
                <input
                  type="text"
                  value={telefoneEmergencia}
                  onChange={(e) => setTelefoneEmergencia(e.target.value)}
                  placeholder="(48) 99999-9999"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Posição / Peso (kg)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={posicao}
                    onChange={(e) => setPosicao(e.target.value)}
                    placeholder="Ex: Asa"
                    className="w-2/3 rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={pesoKg}
                    onChange={(e) => setPesoKg(e.target.value)}
                    placeholder="kg"
                    className="w-1/3 rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={salvandoDados}
              className="bg-[#061F33] hover:bg-[#0B3554] text-white font-bold px-4 py-2.5 rounded-xl text-xs transition"
            >
              {salvandoDados ? 'Salvando dados...' : '✓ Salvar Meus Dados Pessoais'}
            </button>
          </form>
        </section>

        {/* QUADRO DE RECORDES PESSOAIS (MELHORES MARCAS ATUAIS) */}
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            🏆 Minhas Melhores Marcas Atuais (PRs)
          </h2>

          {listaMelhores.length === 0 ? (
            <div className="bg-white border border-slate-200/70 rounded-2xl p-6 text-center text-xs text-slate-500 shadow-sm">
              Você ainda não anotou nenhum PR. Use o formulário abaixo para registrar seu Supino, Agachamento, Terra ou Bronco Test!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {listaMelhores.map(({ atual, anterior }) => {
                const diff = anterior ? Number((atual.valor - anterior.valor).toFixed(2)) : null;
                return (
                  <div
                    key={atual.exercicio}
                    className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {atual.categoria}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(atual.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-[#0A253A] pt-1">{atual.exercicio}</h3>

                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold text-[#D97706]">
                        {atual.valor} {atual.unidade}
                      </span>
                      {diff !== null && diff !== 0 && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          ({diff > 0 ? `+${diff}` : diff} {atual.unidade})
                        </span>
                      )}
                    </div>

                    {atual.observacoes && (
                      <p className="text-[11px] text-slate-500 truncate">{atual.observacoes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* FORMULÁRIO PARA REGISTRAR NOVO PR */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-[#0A253A]">+ Registrar Nova Marca / PR</h2>

          <form onSubmit={salvarNovoPR} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Exercício / Teste
                </label>
                <select
                  value={exercicioSelecionado}
                  onChange={(e) => aoMudarExercicio(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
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
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome do Exercício
                  </label>
                  <input
                    type="text"
                    required
                    value={exercicioCustom}
                    onChange={(e) => setExercicioCustom(e.target.value)}
                    placeholder="Ex: Leg Press 45°, Remada Curvada..."
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                    className="flex-1 rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                  />
                  <select
                    value={unidade}
                    onChange={(e) => setUnidade(e.target.value)}
                    className="rounded-xl bg-slate-50 border border-slate-300 px-2.5 text-xs text-[#0A253A]"
                  >
                    <option value="kg">kg</option>
                    <option value="reps">reps</option>
                    <option value="min">min</option>
                    <option value="seg">seg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Data da Marca
                </label>
                <input
                  type="date"
                  required
                  value={dataRegistro}
                  onChange={(e) => setDataRegistro(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Observações (ex: 1RM, 3 repetições, com cinto...)
              </label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: 1RM limpo, sem ajuda..."
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
              />
            </div>

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold py-2.5 rounded-xl text-xs transition"
            >
              {salvando ? 'Salvando PR...' : 'Salvar Recorde Pessoal'}
            </button>
          </form>
        </section>

        {/* HISTÓRICO COMPLETO DE EVOLUÇÃO */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-extrabold text-[#0A253A]">
            Histórico de Evolução ({registros.length} registros)
          </h2>

          {registros.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum registro histórico ainda.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {registros.map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-[#0A253A]">{r.exercicio}</span>
                    <span className="text-slate-400 ml-2">
                      ({new Date(r.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')})
                    </span>
                    {r.observacoes && (
                      <p className="text-[11px] text-slate-500">{r.observacoes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-[#0E6BA8] text-sm">
                      {r.valor} {r.unidade}
                    </span>
                    <button
                      onClick={() => excluirRegistro(r.id)}
                      title="Excluir registro"
                      className="text-slate-400 hover:text-red-600 px-1.5"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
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
            className="flex flex-col items-center justify-center gap-0.5 text-white"
          >
            <span className="text-base leading-none">🏋️</span>
            <span className="text-[10px] font-bold">PRs</span>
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